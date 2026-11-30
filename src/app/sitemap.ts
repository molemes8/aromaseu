import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/constants";
import { getCatalogProducts } from "@/lib/queries/catalog";

export const revalidate = 3600;

function getCleanBaseUrl(): string {
  try {
    return new URL(SITE_URL).origin;
  } catch {
    return "http://localhost:3000";
  }
}

const STATIC_ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/loja", changeFrequency: "daily", priority: 0.9 },
  { path: "/sobre", changeFrequency: "monthly", priority: 0.6 },
  { path: "/contato", changeFrequency: "monthly", priority: 0.6 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.5 },
  { path: "/entregas", changeFrequency: "monthly", priority: 0.5 },
  { path: "/trocas-e-devolucoes", changeFrequency: "yearly", priority: 0.4 },
  { path: "/privacidade", changeFrequency: "yearly", priority: 0.4 },
  { path: "/termos", changeFrequency: "yearly", priority: 0.4 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getCleanBaseUrl();
  const now = new Date();

  const entries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  try {
    const products = await getCatalogProducts();
    for (const product of products) {
      entries.push({
        url: `${baseUrl}/produto/${encodeURIComponent(product.slug)}`,
        lastModified: product.updated_at ? new Date(product.updated_at) : now,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  } catch {
    // Fallback seguro caso o banco ainda não esteja acessível no momento do build
  }

  return entries;
}
