export interface CompressImageOptions {
  maxWidth?: number;
  quality?: number;
}

const DEFAULT_MAX_DIMENSION = 1200;
const DEFAULT_QUALITY = 0.82;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB (limite do bucket product-images)

interface DecodedImage {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, targetWidth: number, targetHeight: number) => void;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback para HTMLImageElement caso createImageBitmap falhe em algum formato específico
    }
  }

  return new Promise<DecodedImage>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = "async";

    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Não foi possível ler este arquivo de imagem."));
    };

    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodeCanvas(
  decoded: DecodedImage,
  maxDimension: number,
  quality: number,
): Promise<{ blob: Blob; mime: string; ext: string }> {
  const largestSide = Math.max(decoded.width, decoded.height);
  const scale = largestSide > maxDimension ? maxDimension / largestSide : 1;
  const targetWidth = Math.max(1, Math.round(decoded.width * scale));
  const targetHeight = Math.max(1, Math.round(decoded.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Seu navegador não permitiu preparar a imagem para envio.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  decoded.draw(ctx, targetWidth, targetHeight);

  const webpBlob = await canvasToBlob(canvas, "image/webp", quality);
  if (webpBlob && webpBlob.type === "image/webp") {
    return { blob: webpBlob, mime: "image/webp", ext: "webp" };
  }

  // Fallback para JPEG caso o navegador não suporte exportação WebP no canvas
  ctx.fillStyle = "#FAF7F1";
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  const jpegBlob = await canvasToBlob(canvas, "image/jpeg", quality);
  if (jpegBlob) {
    return { blob: jpegBlob, mime: "image/jpeg", ext: "jpg" };
  }

  throw new Error("Falha ao comprimir a imagem no navegador.");
}

/**
 * Comprime e redimensiona uma imagem no navegador para WebP (ou JPEG como fallback),
 * mantendo proporção até `maxWidth` (padrão 1200px, sem ampliar menores) e abaixo de 5 MB.
 */
export async function compressImageToWebP(
  file: File,
  options?: CompressImageOptions,
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido (JPG, PNG ou WebP).");
  }

  const maxDimension = options?.maxWidth ?? DEFAULT_MAX_DIMENSION;
  const quality = options?.quality ?? DEFAULT_QUALITY;

  const decoded = await decodeImageFile(file);
  try {
    let encoded = await encodeCanvas(decoded, maxDimension, quality);

    if (encoded.blob.size > MAX_UPLOAD_BYTES) {
      encoded = await encodeCanvas(
        decoded,
        Math.min(maxDimension, 1000),
        Math.min(quality, 0.68),
      );
    }

    if (encoded.blob.size > MAX_UPLOAD_BYTES) {
      throw new Error("A imagem continuou maior que 5 MB após compressão. Tente outra foto.");
    }

    const baseName =
      file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "foto-produto";

    return new File([encoded.blob], `${baseName}.${encoded.ext}`, {
      type: encoded.mime,
      lastModified: Date.now(),
    });
  } finally {
    decoded.cleanup();
  }
}
