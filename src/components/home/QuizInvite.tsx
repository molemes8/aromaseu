import { ButtonLink } from "@/components/ui/ButtonLink";
import { QUIZ_URL } from "@/lib/constants";

export function QuizInvite() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-6 md:px-8">
      <div className="border border-areia bg-papel px-6 py-12 text-center md:px-16 md:py-16">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-oliva-profundo">
          Quiz Aroma Seu
        </p>
        <h2 className="mx-auto max-w-xl font-serif text-3xl leading-tight text-cafe md:text-4xl">
          Descubra a sua fragrância ideal
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base text-cafe-suave">
          Responda ao nosso quiz e veja a recomendação pensada para você.
        </p>
        <div className="mt-8">
          <ButtonLink href={QUIZ_URL} external variant="outline">
            Fazer o quiz
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
