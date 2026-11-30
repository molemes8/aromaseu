import type { Category, CategorySlug, Volume } from "@/types/catalog";

export const SITE_NAME = "Aroma Seu";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const QUIZ_URL = process.env.NEXT_PUBLIC_QUIZ_URL ?? "https://aroma-seu.vercel.app/";
export const SITE_DESCRIPTION =
  "Aromatizadores artesanais Aroma Seu: difusor de varetas, home spray, água de lençóis e aromatizador para carro.";

export const CATEGORIES: readonly Category[] = [
  {
    slug: "difusor-de-varetas",
    name: "Difusor de Varetas",
    volumes: ["250ml", "500ml"],
    volumesLabel: "250 ml · 500 ml",
  },
  {
    slug: "home-spray",
    name: "Home Spray",
    volumes: ["250ml", "500ml"],
    volumesLabel: "250 ml · 500 ml",
  },
  {
    slug: "agua-de-lencois",
    name: "Água de Lençóis",
    volumes: ["250ml", "500ml"],
    volumesLabel: "250 ml · 500 ml",
  },
  {
    slug: "aromatizador-para-carro",
    name: "Aromatizador para Carro",
    volumes: ["10ml"],
    volumesLabel: "10 ml",
  },
];

export const CATEGORY_SLUGS: readonly CategorySlug[] = CATEGORIES.map((c) => c.slug);
export const VOLUMES: readonly Volume[] = ["10ml", "250ml", "500ml"];

export function getCategory(slug?: string): Category | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

export const NAV_LINKS = [
  { label: "Loja", href: "/loja", external: false },
  { label: "Descubra sua fragrância", href: QUIZ_URL, external: true },
  { label: "Sobre", href: "/sobre", external: false },
  { label: "Contato", href: "/contato", external: false },
] as const;

export const FOOTER_LINKS = [
  { label: "Sobre", href: "/sobre" },
  { label: "Contato", href: "/contato" },
  { label: "FAQ", href: "/faq" },
  { label: "Entregas", href: "/entregas" },
  { label: "Trocas e Devoluções", href: "/trocas-e-devolucoes" },
  { label: "Privacidade", href: "/privacidade" },
  { label: "Termos de Compra", href: "/termos" },
] as const;
