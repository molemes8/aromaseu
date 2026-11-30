"use client";

import { useState } from "react";
import type { ProductImageRow, ProductVariantRow } from "@/types/database";
import {
  ProductInfoForm,
  type AdminCategoryOption,
  type ProductInfoInitialData,
} from "./ProductInfoForm";
import { ProductImagesManager } from "./ProductImagesManager";
import {
  ProductVariantsManager,
  type AdminFragranceOption,
} from "./ProductVariantsManager";

interface ProductEditorShellProps {
  product: ProductInfoInitialData;
  categories: AdminCategoryOption[];
  fragrances: AdminFragranceOption[];
  initialImages: ProductImageRow[];
  initialVariants: ProductVariantRow[];
  justCreated: boolean;
}

export function ProductEditorShell({
  product,
  categories,
  fragrances,
  initialImages,
  initialVariants,
  justCreated,
}: ProductEditorShellProps) {
  const [images, setImages] = useState<ProductImageRow[]>(initialImages);
  const [prevInitial, setPrevInitial] = useState(initialImages);
  if (initialImages !== prevInitial) {
    setPrevInitial(initialImages);
    setImages(initialImages);
  }

  return (
    <div className="space-y-8">
      <ProductInfoForm
        categories={categories}
        initialData={product}
        justCreated={justCreated}
      />

      <ProductImagesManager
        productId={product.id}
        productName={product.name}
        images={images}
        onImagesChange={setImages}
      />

      <ProductVariantsManager
        productId={product.id}
        productSlug={product.slug}
        fragrances={fragrances}
        images={images}
        initialVariants={initialVariants}
      />
    </div>
  );
}
