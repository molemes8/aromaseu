import type { Metadata } from "next";
import { InstitutionalPage } from "@/components/ui/InstitutionalPage";
import { buildEntregasContent, INSTITUTIONAL_META } from "@/lib/institutional";
import { getStoreIdentification } from "@/lib/queries/store-identification";

export const revalidate = 300;

export const metadata: Metadata = {
  title: INSTITUTIONAL_META.entregas.title,
  description: INSTITUTIONAL_META.entregas.description,
  alternates: { canonical: "/entregas" },
  openGraph: {
    title: INSTITUTIONAL_META.entregas.title,
    description: INSTITUTIONAL_META.entregas.description,
  },
};

export default async function EntregasPage() {
  const store = await getStoreIdentification();
  const content = buildEntregasContent(store);

  return <InstitutionalPage eyebrow="Logística e Cuidados" content={content} />;
}
