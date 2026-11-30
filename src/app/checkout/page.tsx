import type { Metadata } from "next";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { PageHeading } from "@/components/ui/PageHeading";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Finalize seu pedido na Aroma Seu com pagamento seguro via Pix ou cartão.",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8 md:py-14">
      <PageHeading eyebrow="Checkout" title="Finalizar pedido">
        <p>Compra rápida sem cadastro obrigatório. Escolha sua entrega e siga para o pagamento.</p>
      </PageHeading>
      <CheckoutForm />
    </div>
  );
}
