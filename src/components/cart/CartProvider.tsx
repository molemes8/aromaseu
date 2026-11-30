"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CartItem } from "@/types/cart";

export const CART_STORAGE_KEY = "aroma-seu:cart:v1";

interface CartContextValue {
  items: CartItem[];
  /** false até a leitura do localStorage após o mount (evita mismatch de hydration). */
  hydrated: boolean;
  totalUnits: number;
  subtotalCents: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: CartItem) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  removeItem: (variantId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}
function isInt(v: unknown, min: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min;
}

function parseItem(raw: unknown): CartItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    !isNonEmptyString(r.variantId) ||
    !isNonEmptyString(r.productId) ||
    !isNonEmptyString(r.productSlug) ||
    !isNonEmptyString(r.productName) ||
    !isNonEmptyString(r.volumeLabel) ||
    !isInt(r.unitPriceCents, 0) ||
    !isInt(r.maxStock, 1) ||
    !isInt(r.quantity, 1)
  ) {
    return null;
  }
  return {
    variantId: r.variantId,
    productId: r.productId,
    productSlug: r.productSlug,
    productName: r.productName,
    fragranceName: typeof r.fragranceName === "string" ? r.fragranceName : null,
    volumeLabel: r.volumeLabel,
    unitPriceCents: r.unitPriceCents,
    quantity: Math.min(r.quantity, r.maxStock),
    maxStock: r.maxStock,
    imageUrl: typeof r.imageUrl === "string" ? r.imageUrl : null,
    productionDays: isInt(r.productionDays, 0) ? r.productionDays : 0,
  };
}

function readStorage(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const items: CartItem[] = [];
    for (const entry of parsed) {
      const item = parseItem(entry);
      if (item && !seen.has(item.variantId)) {
        seen.add(item.variantId);
        items.push(item);
      }
    }
    return items;
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const skipNextWrite = useRef(true);

  useEffect(() => {
    setItems(readStorage());
    setHydrated(true);

    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_STORAGE_KEY) {
        skipNextWrite.current = true;
        setItems(readStorage());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (skipNextWrite.current) {
      skipNextWrite.current = false;
      return;
    }
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // storage cheio/bloqueado: o carrinho segue funcionando em memória
    }
  }, [items, hydrated]);

  const addItem = useCallback((incoming: CartItem) => {
    if (incoming.maxStock < 1) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.variantId === incoming.variantId);
      if (!existing) {
        return [...prev, { ...incoming, quantity: Math.min(Math.max(1, incoming.quantity), incoming.maxStock) }];
      }
      // Mantém dados frescos (preço/estoque) e soma a quantidade respeitando o estoque.
      return prev.map((i) =>
        i.variantId === incoming.variantId
          ? { ...incoming, quantity: Math.min(i.quantity + incoming.quantity, incoming.maxStock) }
          : i,
      );
    });
  }, []);

  const setQuantity = useCallback((variantId: string, quantity: number) => {
    setItems((prev) =>
      prev.map((i) =>
        i.variantId === variantId
          ? { ...i, quantity: Math.min(Math.max(1, Math.floor(quantity)), i.maxStock) }
          : i,
      ),
    );
  }, []);

  const removeItem = useCallback((variantId: string) => {
    setItems((prev) => prev.filter((i) => i.variantId !== variantId));
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      hydrated,
      totalUnits: items.reduce((s, i) => s + i.quantity, 0),
      subtotalCents: items.reduce((s, i) => s + i.quantity * i.unitPriceCents, 0),
      isOpen,
      openCart,
      closeCart,
      addItem,
      setQuantity,
      removeItem,
      clear,
    }),
    [items, hydrated, isOpen, openCart, closeCart, addItem, setQuantity, removeItem, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart deve ser usado dentro de <CartProvider>.");
  return ctx;
}