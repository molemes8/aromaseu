export interface CartItem {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  fragranceName: string | null;
  volumeLabel: string;
  unitPriceCents: number;
  quantity: number;
  maxStock: number;
  imageUrl: string | null;
  productionDays: number;
}