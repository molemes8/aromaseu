import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { InstitutionalPage } from "@/components/ui/InstitutionalPage";
import { QUIZ_URL } from "@/lib/constants";
import { buildSobreContent, INSTITUTIONAL_META } from "@/lib/institutional";
import { getStoreIdentification } from "@/lib/queries/store-identification";

export const revalidate = 300;

export const metadata: Metadata = {
  title: INSTITUTIONAL_META.sobre.title,
  description: INSTITUTIONAL_META.sobre.description,
  alternates: { canonical: "/sobre" },
  openGraph: {
    title: INSTITUTIONAL_META.sobre.title,
    description: INSTITUTIONAL_META.sobre.description,
  },
};

export default async function SobrePage() {
  const store = await getStoreIdentification();
  const content = buildSobreContent(store);

  return (
    <InstitutionalPage
      content={content}
      footerSlot={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ButtonLink href="/loja">Conhecer os produtos</ButtonLink>
          <a
            href={QUIZ_URL}
            className="inline-flex min-h-11 items-center justify-center border border-areia bg-marfim-claro px-6 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo"
          >
            Descobrir minha fragrância no quiz
          </a>
        </div>
      }
    />
  );
}
