export type CategorySlug =
  | "difusor-de-varetas"
  | "home-spray"
  | "agua-de-lencois"
  | "aromatizador-para-carro";

export type Volume = "10ml" | "250ml" | "500ml";

export interface Category {
  slug: CategorySlug;
  name: string;
  volumes: readonly Volume[];
  /** Texto exibido, ex.: "250 ml · 500 ml" */
  volumesLabel: string;
}

/** Parâmetros que o quiz externo (e a navegação interna) podem enviar para /loja */
export interface ShopSearchParams {
  fragrancia?: string;
  categoria?: string;
  volume?: string;
  origem?: string;
}

/** Contrato mínimo de produto — será expandido com dados do Supabase (Fases 2/3). */
export interface ProductPlaceholder {
  slug: string;
  name: string;
  category: CategorySlug;
  volumes: readonly Volume[];
}
