import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";
import { QUIZ_URL } from "@/lib/constants";
import { buildFaqItems, INSTITUTIONAL_META } from "@/lib/institutional";
import { getStoreIdentification } from "@/lib/queries/store-identification";

export const revalidate = 300;

export const metadata: Metadata = {
  title: INSTITUTIONAL_META.faq.title,
  description: INSTITUTIONAL_META.faq.description,
  alternates: { canonical: "/faq" },
  openGraph: {
    title: INSTITUTIONAL_META.faq.title,
    description: INSTITUTIONAL_META.faq.description,
  },
};

export default async function FaqPage() {
  const store = await getStoreIdentification();
  const items = buildFaqItems(store);

  return (
    <article className="mx-auto max-w-3xl px-5 py-10 md:px-8 md:py-16">
      <PageHeading eyebrow="Dúvidas Comuns" title={INSTITUTIONAL_META.faq.title}>
        <p>
          Reunimos as principais informações sobre compra rápida, pagamento seguro, cálculo de
          entrega e escolha de aromas na {store.storeName}.
        </p>
      </PageHeading>

      {/* Acordeões HTML nativos (<details>/<summary>) — zero JavaScript extra */}
      <div className="divide-y divide-areia border-y border-areia">
        {items.map((item, index) => (
          <details key={item.question} open={index === 0} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-serif text-lg text-cafe transition-colors hover:text-oliva-profundo sm:text-xl [&::-webkit-details-marker]:hidden">
              <span>{item.question}</span>
              <Plus
                size={18}
                strokeWidth={1.75}
                className="shrink-0 text-oliva-profundo transition-transform duration-200 group-open:rotate-45"
              />
            </summary>

            <div className="mt-3 space-y-2.5 pr-6 text-sm leading-relaxed text-cafe-suave sm:text-base">
              {item.answer.map((paragraph, pIdx) => (
                <p key={`${item.question}-${pIdx}`}>{paragraph}</p>
              ))}
            </div>
          </details>
        ))}
      </div>

      <div className="mt-10 flex flex-col gap-4 border border-areia bg-papel p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="font-serif text-lg text-cafe">Ainda ficou com alguma dúvida?</h2>
          <p className="text-sm text-cafe-suave">
            Fale com nosso atendimento ou faça o quiz para descobrir sua fragrância ideal.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link
            href="/contato"
            className="inline-flex min-h-10 items-center justify-center bg-oliva-profundo px-4 text-xs font-medium text-marfim-claro transition-colors hover:bg-cafe sm:text-sm"
          >
            Falar conosco
          </Link>
          <a
            href={QUIZ_URL}
            className="inline-flex min-h-10 items-center justify-center border border-areia bg-marfim-claro px-4 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo sm:text-sm"
          >
            Fazer o quiz
          </a>
        </div>
      </div>
    </article>
  );
}
