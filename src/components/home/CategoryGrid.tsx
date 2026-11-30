import Image from "next/image";
import Link from "next/link";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { CATEGORIES, getCategory } from "@/lib/constants";
import { getActiveCategories } from "@/lib/queries/catalog";

const DEMO_CATEGORY_IMAGES: Record<string, string> = {
  "difusor-de-varetas": "/demo/difusor-varetas.jpg",
  "home-spray": "/demo/home-spray.jpg",
  "agua-de-lencois": "/demo/agua-lencois.jpg",
  "aromatizador-para-carro": "/demo/aromatizador-carro.jpg",
};

export async function CategoryGrid() {
  const dbCategories = await getActiveCategories();
  // Fallback limpo: sem Supabase configurado/sem dados, usa as constantes estáticas.
  const items =
    dbCategories.length > 0
      ? dbCategories.map((c) => ({
          slug: c.slug,
          name: c.name,
          volumesLabel: getCategory(c.slug)?.volumesLabel ?? null,
        }))
      : CATEGORIES.map((c) => ({ slug: c.slug, name: c.name, volumesLabel: c.volumesLabel }));

  return (
    <section className="mx-auto max-w-6xl px-5 py-16 md:px-8" aria-labelledby="titulo-categorias">
      <h2 id="titulo-categorias" className="font-serif text-3xl text-cafe md:text-4xl">
        Nossas linhas
      </h2>
      <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
        {items.map((c) => {
          const demoImage = DEMO_CATEGORY_IMAGES[c.slug] ?? null;

          return (
            <li key={c.slug}>
              <Link href={`/loja?categoria=${c.slug}`} className="group block">
                {demoImage ? (
                  <div className="relative aspect-[4/5] w-full overflow-hidden border border-areia/70 bg-marfim-claro">
                    <Image
                      src={demoImage}
                      alt={c.name}
                      fill
                      sizes="(min-width: 768px) 25vw, 50vw"
                      className="object-cover transition-opacity group-hover:opacity-90"
                    />
                  </div>
                ) : (
                  <ImagePlaceholder
                    aspect="aspect-[4/5]"
                    label={`${c.name} — fotografia em breve`}
                    className="transition-opacity group-hover:opacity-80"
                  />
                )}
                <h3 className="mt-3 text-base font-medium leading-snug text-cafe">{c.name}</h3>
                {c.volumesLabel && <p className="mt-1 text-sm text-cafe-suave">{c.volumesLabel}</p>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
