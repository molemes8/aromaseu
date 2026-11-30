import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/constants";

function getCleanBaseUrl(): string {
  try {
    return new URL(SITE_URL).origin;
  } catch {
    return "http://localhost:3000";
  }
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getCleanBaseUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/loja",
          "/produto/",
          "/sobre",
          "/contato",
          "/faq",
          "/entregas",
          "/trocas-e-devolucoes",
          "/privacidade",
          "/termos",
        ],
        disallow: ["/admin", "/admin/", "/checkout", "/pedido/", "/api/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
