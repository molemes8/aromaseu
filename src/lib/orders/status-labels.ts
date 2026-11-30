import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/types/database";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Aguardando pagamento",
  paid: "Pagamento confirmado",
  preparing: "Em preparo artesanal",
  shipped: "Enviado",
  delivered: "Entregue",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Aguardando confirmação",
  approved: "Aprovado",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
};

export function formatPaymentMethod(method: PaymentMethod | null): string {
  if (method === "pix") return "Pix";
  if (method === "credit_card") return "Cartão de crédito";
  return "Mercado Pago";
}

export function formatShortPaymentMethod(method: PaymentMethod | null): string {
  if (method === "pix") return "Pix";
  if (method === "credit_card") return "Cartão";
  return "Mercado Pago";
}

export function getOrderStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case "paid":
    case "preparing":
      return "border-oliva-profundo/40 bg-oliva-claro/25 text-oliva-profundo";
    case "shipped":
    case "delivered":
      return "border-oliva-profundo bg-oliva-profundo text-marfim-claro";
    case "cancelled":
    case "refunded":
      return "border-terracota/50 bg-terracota/10 text-terracota";
    case "pending_payment":
    default:
      return "border-areia bg-marfim text-cafe-suave";
  }
}

export function getPaymentStatusBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case "approved":
      return "border-oliva-profundo/40 bg-oliva-claro/25 text-oliva-profundo";
    case "rejected":
    case "cancelled":
    case "refunded":
      return "border-terracota/50 bg-terracota/10 text-terracota";
    case "pending":
    default:
      return "border-areia bg-marfim text-cafe-suave";
  }
}
