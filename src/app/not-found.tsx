import Link from "next/link";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { QUIZ_URL } from "@/lib/constants";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-2xl px-5 py-16 md:px-8 md:py-24">
      <div className="border border-areia bg-papel px-6 py-12 text-center md:px-12 md:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-oliva-profundo">
          Página não encontrada · 404
        </p>

        <h1 className="mt-3 font-serif text-3xl text-cafe md:text-4xl">
          Este caminho não existe ou mudou de endereço
        </h1>

        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-cafe-suave sm:text-base">
          Que tal voltar para a nossa vitrine de aromatizadores artesanais ou descobrir qual
          fragrância combina mais com o seu ambiente?
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <ButtonLink href="/loja">Explorar a loja</ButtonLink>
          <ButtonLink href="/" variant="outline">
            Página inicial
          </ButtonLink>
        </div>

        <div className="mt-6 pt-4 border-t border-areia/70">
          <a
            href={QUIZ_URL}
            className="text-sm font-medium text-oliva-profundo underline underline-offset-4 transition-colors hover:text-cafe"
          >
            Descubra sua fragrância ideal no quiz →
          </a>
        </div>
      </div>
    </section>
  );
}
