import Image from "next/image";
import { ButtonLink } from "@/components/ui/ButtonLink";

export function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-16 pt-8 md:grid-cols-2 md:gap-14 md:px-8 md:pt-14">
      <div className="md:order-2">
        {/* TODO: substituir pela fotografia principal oficial da marca (manter aspect-[4/3] para CLS = 0). */}
        <div className="relative aspect-[4/3] w-full overflow-hidden border border-areia/70 bg-papel">
          <Image
            src="/demo/hero-aroma-seu.jpg"
            alt="Aromatizadores artesanais Aroma Seu"
            fill
            priority
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      </div>
      <div className="md:order-1">
        <p className="mb-4 text-xs font-medium uppercase tracking-[0.18em] text-oliva-profundo">
          Aromatizadores artesanais
        </p>
        <h1 className="font-serif text-4xl leading-[1.1] text-cafe md:text-6xl">
          Aromas que acolhem o seu lar
        </h1>
        <p className="mt-5 max-w-md text-base leading-relaxed text-cafe-suave md:text-lg">
          Feitos à mão, com carinho, para deixar cada ambiente com a sua cara.
        </p>
        <div className="mt-8">
          <ButtonLink href="/loja">Conhecer produtos</ButtonLink>
        </div>
      </div>
    </section>
  );
}
