import type { Metadata } from "next";
import { InstitutionalPage } from "@/components/ui/InstitutionalPage";
import { buildTrocasContent, INSTITUTIONAL_META } from "@/lib/institutional";
import { getStoreIdentification } from "@/lib/queries/store-identification";

export const revalidate = 300;

export const metadata: Metadata = {
  title: INSTITUTIONAL_META["trocas-e-devolucoes"].title,
  description: INSTITUTIONAL_META["trocas-e-devolucoes"].description,
  alternates: { canonical: "/trocas-e-devolucoes" },
  openGraph: {
    title: INSTITUTIONAL_META["trocas-e-devolucoes"].title,
    description: INSTITUTIONAL_META["trocas-e-devolucoes"].description,
  },
};

export default async function TrocasEDevolucoesPage() {
  const store = await getStoreIdentification();
  const content = buildTrocasContent(store);

  return <InstitutionalPage eyebrow="Código de Defesa do Consumidor" content={content} />;
}
