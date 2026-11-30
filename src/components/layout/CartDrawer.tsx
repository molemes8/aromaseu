"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { CartItemRow } from "@/components/cart/CartItemRow";
import { useCart } from "@/components/cart/CartProvider";
import { formatBRL } from "@/lib/format";

/** Drawer da sacola. Estado vem do CartProvider; o botão de abertura é o CartButton (no Header). */
export function CartDrawer() {
  const { items, hydrated, isOpen, closeCart, subtotalCents } = useCart();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeCart();
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, closeCart]);

  const empty = !hydrated || items.length === 0;

  return (
    <div>
      <div
        onClick={closeCart}
        aria-hidden="true"
        className={`fixed inset-0 z-50 bg-cafe/40 transition-opacity ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Sacola de compras"
        hidden={!isOpen}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-areia bg-marfim-claro"
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-areia px-6">
          <h2 className="font-serif text-xl text-cafe">Sua sacola</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={closeCart}
            aria-label="Fechar sacola"
            className="-mr-2 flex h-11 w-11 items-center justify-center text-cafe transition-colors hover:text-oliva-profundo"
          >
            <X size={24} strokeWidth={1.5} />
          </button>
        </div>

        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center text-sm text-cafe-suave">
            <p>Sua sacola está vazia.</p>
            <Link
              href="/loja"
              onClick={closeCart}
              className="text-oliva-profundo underline underline-offset-4 hover:text-cafe"
            >
              Conhecer a loja
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-areia overflow-y-auto px-6">
              {items.map((item) => (
                <CartItemRow key={item.variantId} item={item} onNavigate={closeCart} />
              ))}
            </ul>
            <div className="shrink-0 border-t border-areia px-6 py-5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-cafe-suave">Subtotal</span>
                <span className="text-lg font-medium text-cafe">{formatBRL(subtotalCents)}</span>
              </div>
              <p className="mt-2 text-xs text-cafe-suave">
                Frete e eventuais descontos são calculados no checkout.
              </p>
              <Link
                href="/checkout"
                onClick={closeCart}
                className="mt-4 inline-flex min-h-12 w-full items-center justify-center border border-oliva-profundo bg-oliva-profundo px-7 text-sm font-medium tracking-wide text-marfim-claro transition-colors hover:bg-cafe"
              >
                Ir para o checkout
              </Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}