"use client";

import Image from "next/image";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { shouldBypassOptimizer } from "@/lib/catalog-utils";

export interface GalleryImage {
  url: string;
  alt: string;
}

export function ProductGallery({
  images,
  activeUrl,
  productName,
  onSelect,
}: {
  images: GalleryImage[];
  activeUrl: string | null;
  productName: string;
  onSelect: (url: string) => void;
}) {
  const active = images.find((i) => i.url === activeUrl) ?? null;

  return (
    <div>
      {active ? (
        <div className="relative aspect-[4/5] w-full overflow-hidden border border-areia/70 bg-marfim-claro">
          <Image
            key={active.url}
            src={active.url}
            alt={active.alt}
            fill
            priority
            sizes="(min-width: 768px) 50vw, 100vw"
            unoptimized={shouldBypassOptimizer(active.url)}
            className="object-cover"
          />
        </div>
      ) : (
        <ImagePlaceholder aspect="aspect-[4/5]" label={`${productName} — fotografia em breve`} />
      )}
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto">
          {images.map((img, i) => (
            <li key={img.url} className="w-16 shrink-0">
              <button
                type="button"
                onClick={() => onSelect(img.url)}
                aria-label={`Ver foto ${i + 1} de ${images.length}`}
                aria-current={img.url === active?.url}
                className={`relative block aspect-[4/5] w-full overflow-hidden border bg-marfim-claro ${
                  img.url === active?.url ? "border-oliva-profundo" : "border-areia/70"
                }`}
              >
                <Image
                  src={img.url}
                  alt=""
                  fill
                  sizes="64px"
                  unoptimized={shouldBypassOptimizer(img.url)}
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}