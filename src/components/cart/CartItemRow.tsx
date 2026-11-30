"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { isAllowedProductImage, shouldBypassOptimizer } from "@/lib/catalog-utils";
import { formatBRL } from "@/lib/format";
import type { CartItem } from "@/types/cart";
import { useCart } from "./CartProvider";

export function CartItemRow({ item, onNavigate }: { item: CartItem; onNavigate?: () => void }) {
  const { setQuantity, removeItem } = useCart();
  const href = `/produto/${item.productSlug}`;

  const itemImageUrl = isAllowedProductImage(item.imageUrl) ? item.imageUrl : null;

  return (
    <li className="flex gap-4 py-5">
      <Link href={href} onClick={onNavigate} className="block w-20 shrink-0">
        {itemImageUrl ? (
          <div className="relative aspect-[4/5] w-full overflow-hidden border border-areia/70 bg-marfim-claro">
            <Image
              src={itemImageUrl}
              alt={item.productName}
              fill
              sizes="80px"
              unoptimized={shouldBypassOptimizer(itemImageUrl)}
              className="object-cover"
            />
          </div>
        ) : (
          <ImagePlaceholder aspect="aspect-[4/5]" label={item.productName} />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link href={href} onClick={onNavigate} className="text-sm font-medium leading-snug text-cafe hover:text-oliva-profundo">
          {item.productName}
        </Link>
        <p className="mt-1 text-xs text-cafe-suave">
          {item.fragranceName ? `${item.fragranceName} · ` : ""}
          {item.volumeLabel}
        </p>
        <div className="mt-auto flex items-center justify-between pt-3">
          <div className="flex items-center border border-areia">
            <button
              type="button"
              aria-label={`Diminuir quantidade de ${item.productName}`}
              disabled={item.quantity <= 1}
              onClick={() => setQuantity(item.variantId, item.quantity - 1)}
              className="flex h-9 w-9 items-center justify-center text-cafe disabled:opacity-40"
            >
              <Minus size={14} />
            </button>
            <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">
              {item.quantity}
            </span>
            <button
              type="button"
              aria-label={`Aumentar quantidade de ${item.productName}`}
              disabled={item.quantity >= item.maxStock}
              onClick={() => setQuantity(item.variantId, item.quantity + 1)}
              className="flex h-9 w-9 items-center justify-center text-cafe disabled:opacity-40"
            >
              <Plus size={14} />
            </button>
          </div>
          <p className="text-sm font-medium text-cafe">{formatBRL(item.unitPriceCents * item.quantity)}</p>
        </div>
        {item.quantity >= item.maxStock && (
          <p className="mt-1 text-xs text-cafe-suave">Quantidade máxima disponível em estoque.</p>
        )}
        <button
          type="button"
          onClick={() => removeItem(item.variantId)}
          className="mt-2 inline-flex items-center gap-1 self-start text-xs text-cafe-suave underline underline-offset-4 hover:text-terracota"
        >
          <Trash2 size={12} /> Remover
        </button>
      </div>
    </li>
  );
}