import { NextResponse } from "next/server";
import { revalidateCatalogPaths } from "@/lib/admin/revalidate";
import {
  extractProductImageStoragePath,
  PRODUCT_IMAGES_BUCKET,
  removeProductImagesFromStorage,
} from "@/lib/admin/storage";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

function detectMimeFromMagicBytes(bytes: Uint8Array): string | null {
  // WebP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  return null;
}

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof AdminAuthError) {
    return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
  }
  return NextResponse.json({ ok: false, error: fallback }, { status: 500 });
}

export async function POST(request: Request) {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    const formData = await request.formData();
    const productId = String(formData.get("productId") ?? "").trim();
    const altTextRaw = String(formData.get("altText") ?? "").trim();
    const fileEntry = formData.get("file");

    if (!UUID_REGEX.test(productId)) {
      return NextResponse.json(
        { ok: false, error: "Identificador do produto inválido." },
        { status: 400 },
      );
    }

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Nenhum arquivo de imagem enviado." },
        { status: 400 },
      );
    }

    if (fileEntry.size <= 0 || fileEntry.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { ok: false, error: "O arquivo deve ter no máximo 5 MB." },
        { status: 400 },
      );
    }

    const buffer = new Uint8Array(await fileEntry.arrayBuffer());
    const detectedMime = detectMimeFromMagicBytes(buffer);
    const ext = detectedMime ? ALLOWED_TYPES[detectedMime] : undefined;

    if (!detectedMime || !ext) {
      return NextResponse.json(
        { ok: false, error: "Formato não permitido. Envie WebP, JPEG ou PNG." },
        { status: 400 },
      );
    }

    // Confirma que o produto existe e obtém seu nome/slug para alt_text e revalidação
    const { data: product, error: productError } = await db
      .from("products")
      .select("id, name, slug")
      .eq("id", productId)
      .maybeSingle();

    if (productError || !product) {
      return NextResponse.json(
        { ok: false, error: "Produto não encontrado." },
        { status: 404 },
      );
    }

    const storagePath = `products/${product.id}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await db.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .upload(storagePath, buffer, {
        contentType: detectedMime,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { ok: false, error: "Não foi possível salvar a imagem no Storage." },
        { status: 500 },
      );
    }

    const {
      data: { publicUrl },
    } = db.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(storagePath);

    // Define ordem e verifica se é a primeira foto principal do produto
    const { data: existingImages } = await db
      .from("product_images")
      .select("id, display_order, is_primary")
      .eq("product_id", product.id)
      .order("display_order", { ascending: true });

    const list = existingImages ?? [];
    const hasPrimary = list.some((img) => img.is_primary);
    const nextOrder =
      list.length > 0 ? Math.max(...list.map((img) => img.display_order)) + 1 : 0;

    const { data: insertedImage, error: insertError } = await db
      .from("product_images")
      .insert({
        product_id: product.id,
        url: publicUrl,
        alt_text: altTextRaw || product.name,
        display_order: nextOrder,
        is_primary: !hasPrimary,
      })
      .select("*")
      .single();

    if (insertError || !insertedImage) {
      await db.storage.from(PRODUCT_IMAGES_BUCKET).remove([storagePath]);
      return NextResponse.json(
        { ok: false, error: "Não foi possível registrar a foto no produto." },
        { status: 500 },
      );
    }

    revalidateCatalogPaths(product.slug);

    return NextResponse.json({
      ok: true,
      image: insertedImage,
    });
  } catch (err) {
    return errorResponse(err, "Erro inesperado no upload da imagem.");
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    const body = (await request.json().catch(() => null)) as {
      imageId?: string;
      url?: string;
    } | null;

    const imageId = body?.imageId?.trim();
    const rawUrl = body?.url?.trim();

    if (imageId) {
      if (!UUID_REGEX.test(imageId)) {
        return NextResponse.json(
          { ok: false, error: "Identificador de imagem inválido." },
          { status: 400 },
        );
      }

      const { data: image, error: fetchError } = await db
        .from("product_images")
        .select("id, product_id, url, is_primary")
        .eq("id", imageId)
        .maybeSingle();

      if (fetchError || !image) {
        return NextResponse.json(
          { ok: false, error: "Imagem não encontrada." },
          { status: 404 },
        );
      }

      const { data: product } = await db
        .from("products")
        .select("slug")
        .eq("id", image.product_id)
        .maybeSingle();

      // Desvincula variações que apontavam para essa URL antes de remover
      await db
        .from("product_variants")
        .update({ image_url: null })
        .eq("product_id", image.product_id)
        .eq("image_url", image.url);

      const { error: deleteError } = await db
        .from("product_images")
        .delete()
        .eq("id", image.id);

      if (deleteError) {
        return NextResponse.json(
          { ok: false, error: "Não foi possível excluir o registro da imagem." },
          { status: 500 },
        );
      }

      // Remove o arquivo físico do bucket product-images
      await removeProductImagesFromStorage(db, [image.url]);

      // Se a foto excluída era a principal, promove a próxima foto (se houver)
      if (image.is_primary) {
        const { data: nextPrimary } = await db
          .from("product_images")
          .select("id")
          .eq("product_id", image.product_id)
          .order("display_order", { ascending: true })
          .limit(1)
          .maybeSingle();

        if (nextPrimary) {
          await db
            .from("product_images")
            .update({ is_primary: true })
            .eq("id", nextPrimary.id);
        }
      }

      revalidateCatalogPaths(product?.slug);
      return NextResponse.json({ ok: true });
    }

    if (rawUrl) {
      const storagePath = extractProductImageStoragePath(rawUrl);
      if (!storagePath) {
        return NextResponse.json(
          { ok: false, error: "Caminho de imagem inválido." },
          { status: 400 },
        );
      }

      await removeProductImagesFromStorage(db, [storagePath]);
      revalidateCatalogPaths();
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { ok: false, error: "Informe imageId ou url para excluir a imagem." },
      { status: 400 },
    );
  } catch (err) {
    return errorResponse(err, "Erro inesperado ao excluir a imagem.");
  }
}
