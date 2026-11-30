"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

interface Option {
  value: string;
  label: string;
}

interface ShopFiltersProps {
  categories: Option[];
  fragrances: Option[];
  volumes: Option[];
}

const KEYS = ["categoria", "fragrancia", "volume"] as const;
type Key = (typeof KEYS)[number];

const normalizeVolume = (v: string) => v.trim().toLowerCase().replace(/\s+/g, "");

function isSameFilterValue(key: Key, a: string | null, b: string): boolean {
  if (!a) return false;
  return key === "volume" ? normalizeVolume(a) === normalizeVolume(b) : a === b;
}

export function ShopFilters({ categories, fragrances, volumes }: ShopFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const current: Record<Key, string | null> = {
    categoria: searchParams.get("categoria"),
    fragrancia: searchParams.get("fragrancia"),
    volume: searchParams.get("volume"),
  };
  const activeCount = KEYS.filter((k) => current[k]).length;

  function navigate(params: URLSearchParams) {
    const qs = params.toString();
    startTransition(() => router.push(qs ? `/loja?${qs}` : "/loja", { scroll: false }));
  }

  function toggle(key: Key, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (isSameFilterValue(key, params.get(key), value)) params.delete(key);
    else params.set(key, value);
    // O aviso do quiz só faz sentido enquanto o filtro de fragrância original está ativo.
    if (key === "fragrancia") params.delete("origem");
    navigate(params);
  }

  const groups: Array<{ key: Key; title: string; options: Option[] }> = [
    { key: "categoria", title: "Categoria", options: categories },
    { key: "fragrancia", title: "Fragrância", options: fragrances },
    { key: "volume", title: "Tamanho", options: volumes },
  ];

  return (
    <section
      aria-label="Filtros da loja"
      aria-busy={pending}
      className={`mb-8 border-y border-areia py-4 transition-opacity ${pending ? "opacity-60" : ""}`}
    >
      <div className="space-y-3">
        {groups
          .filter((g) => g.options.length > 0)
          .map((g) => (
            <div key={g.key} className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-xs uppercase tracking-[0.14em] text-cafe-suave">
                {g.title}
              </span>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible">
                {g.options.map((o) => {
                  const selected = isSameFilterValue(g.key, current[g.key], o.value);
                  return (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggle(g.key, o.value)}
                      className={`min-h-9 shrink-0 whitespace-nowrap border px-4 text-sm transition-colors ${
                        selected
                          ? "border-oliva-profundo bg-oliva-profundo text-marfim-claro"
                          : "border-areia text-cafe hover:border-oliva-profundo"
                      }`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-sm text-cafe-suave">
        <span aria-live="polite">
          {activeCount === 0
            ? "Nenhum filtro ativo"
            : `${activeCount} ${activeCount === 1 ? "filtro ativo" : "filtros ativos"}`}
        </span>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={() => navigate(new URLSearchParams())}
            className="text-oliva-profundo underline underline-offset-4 hover:text-cafe"
          >
            Limpar filtros
          </button>
        )}
      </div>
    </section>
  );
}