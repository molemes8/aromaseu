import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductConfigurator } from "@/components/product/ProductConfigurator";
import { sanitizeSlug } from "@/lib/format";
import { getProductBySlug } from "@/lib/queries/catalog";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Produto não encontrado", robots: { index: false } };

  const description = product.description?.trim()
    ? product.description.trim().replace(/\s+/g, " ").slice(0, 160)
    : `${product.name} — ${product.category.name} artesanal Aroma Seu.`;

  return {
    title: product.name,
    description,
    alternates: { canonical: `/produto/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      images: product.primaryImage ? [{ url: product.primaryImage.url }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description,
      images: product.primaryImage ? [product.primaryImage.url] : undefined,
    },
  };
}

export default async function ProdutoPage({ params, searchParams }: Props) {
  const [{ slug }, raw] = await Promise.all([params, searchParams]);
  const product = await getProductBySlug(slug);
  if (!product || !product.is_active) notFound();

  const f = raw.fragrancia;
  const initialFragranceSlug = sanitizeSlug(Array.isArray(f) ? f[0] : f) || null;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-8 md:py-14">
      <Link href="/loja" className="text-sm text-oliva-profundo underline underline-offset-4">
        ← Voltar à loja
      </Link>
      <ProductConfigurator product={product} initialFragranceSlug={initialFragranceSlug} />
    </div>
  );
}