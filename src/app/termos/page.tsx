import type { Metadata } from "next";
import { InstitutionalPage } from "@/components/ui/InstitutionalPage";
import { buildTermosContent, INSTITUTIONAL_META } from "@/lib/institutional";
import { getStoreIdentification } from "@/lib/queries/store-identification";

export const revalidate = 300;

export const metadata: Metadata = {
  title: INSTITUTIONAL_META.termos.title,
  description: INSTITUTIONAL_META.termos.description,
  alternates: { canonical: "/termos" },
  openGraph: {
    title: INSTITUTIONAL_META.termos.title,
    description: INSTITUTIONAL_META.termos.description,
  },
};

export default async function TermosPage() {
  const store = await getStoreIdentification();
  const content = buildTermosContent(store);

  return <InstitutionalPage eyebrow="Condições Gerais" content={content} />;
}
