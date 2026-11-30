import { ButtonLink } from "@/components/ui/ButtonLink";
import { QUIZ_URL } from "@/lib/constants";

export function ShopEmptyState({
  title,
  message,
  filtered,
}: {
  title: string;
  message: string;
  filtered: boolean;
}) {
  return (
    <div className="border border-areia bg-papel px-6 py-14 text-center md:py-20">
      <p className="font-serif text-2xl text-cafe md:text-3xl">{title}</p>
      <p className="mx-auto mt-3 max-w-md text-base text-cafe-suave">{message}</p>
      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        {filtered && <ButtonLink href="/loja">Explorar todo o catálogo</ButtonLink>}
        <ButtonLink href={QUIZ_URL} external variant="outline">
          Fazer o quiz
        </ButtonLink>
      </div>
    </div>
  );
}