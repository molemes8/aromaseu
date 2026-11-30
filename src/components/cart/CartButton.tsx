"use client";

import { ShoppingBag } from "lucide-react";
import { useCart } from "./CartProvider";

export function CartButton() {
  const { totalUnits, hydrated, openCart } = useCart();
  const count = hydrated ? totalUnits : 0;

  return (
    <div className="justify-self-end">
      <button
        type="button"
        onClick={openCart}
        aria-label={`Abrir sacola, ${count} ${count === 1 ? "item" : "itens"}`}
        className="relative -mr-2 flex h-11 w-11 items-center justify-center text-cafe transition-colors hover:text-oliva-profundo"
      >
        <ShoppingBag size={24} strokeWidth={1.5} />
        {count > 0 && (
          <span className="absolute right-0 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-oliva-profundo px-1 text-[10px] font-semibold leading-none text-marfim-claro">
            {count}
          </span>
        )}
      </button>
    </div>
  );
}