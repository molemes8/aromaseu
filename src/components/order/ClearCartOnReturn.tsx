"use client";

import { useEffect, useRef } from "react";
import { useCart } from "@/components/cart/CartProvider";

const CLEARED_PREFIX = "aroma-seu:cleared-order:";

/**
 * Limpa a sacola uma única vez quando o cliente retorna do checkout para um pedido válido.
 */
export function ClearCartOnReturn({
  orderNumber,
  shouldClear,
}: {
  orderNumber: string;
  shouldClear: boolean;
}) {
  const { clear, hydrated } = useCart();
  const doneRef = useRef(false);

  useEffect(() => {
    if (!shouldClear || !hydrated || doneRef.current) return;
    doneRef.current = true;

    try {
      const key = `${CLEARED_PREFIX}${orderNumber}`;
      if (window.sessionStorage.getItem(key)) return;
      clear();
      window.sessionStorage.setItem(key, "1");
    } catch {
      clear();
    }
  }, [shouldClear, hydrated, orderNumber, clear]);

  return null;
}
