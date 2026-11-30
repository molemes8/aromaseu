"use client";

import Link from "next/link";

export default function GlobalRouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="mx-auto max-w-2xl px-5 py-16 md:px-8 md:py-24">
      <div className="border border-areia bg-papel px-6 py-12 text-center md:px-12 md:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracota">
          Instabilidade momentânea
        </p>

        <h1 className="mt-3 font-serif text-3xl text-cafe md:text-4xl">
          Não conseguimos carregar esta página agora
        </h1>

        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-cafe-suave sm:text-base">
          Ocorreu um imprevisto temporário. Você pode tentar carregar novamente ou retornar à página
          inicial da loja.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-11 items-center justify-center bg-oliva-profundo px-6 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
          >
            Tentar novamente
          </button>

          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center border border-areia bg-marfim-claro px-6 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </section>
  );
}
