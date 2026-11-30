import type { Metadata } from "next";
import { InstitutionalPage } from "@/components/ui/InstitutionalPage";
import { buildPrivacidadeContent, INSTITUTIONAL_META } from "@/lib/institutional";
import { getStoreIdentification } from "@/lib/queries/store-identification";

export const revalidate = 300;

export const metadata: Metadata = {
  title: INSTITUTIONAL_META.privacidade.title,
  description: INSTITUTIONAL_META.privacidade.description,
  alternates: { canonical: "/privacidade" },
  openGraph: {
    title: INSTITUTIONAL_META.privacidade.title,
    description: INSTITUTIONAL_META.privacidade.description,
  },
};

export default async function PrivacidadePage() {
  const store = await getStoreIdentification();
  const content = buildPrivacidadeContent(store);

  return <InstitutionalPage eyebrow="LGPD · Proteção de Dados" content={content} />;
}
