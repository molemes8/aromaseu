import { Hand, QrCode, Truck, PackageCheck } from "lucide-react";

const ITEMS = [
  { Icon: Hand, title: "Produção artesanal", text: "Cada produto é feito à mão." },
  { Icon: QrCode, title: "Pix e cartão", text: "Pague com Pix ou cartão." },
  { Icon: Truck, title: "Entrega por CEP", text: "Calcule o frete informando o seu CEP." },
  { Icon: PackageCheck, title: "Envio seguro", text: "Embalagem pensada para proteger o seu pedido." },
] as const;

export function PurchaseInfo() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-16 md:px-8" aria-labelledby="titulo-compra">
      <h2 id="titulo-compra" className="sr-only">
        Informações de compra e entrega
      </h2>
      <ul className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-4">
        {ITEMS.map(({ Icon, title, text }) => (
          <li key={title} className="flex gap-4 md:flex-col">
            <Icon size={28} strokeWidth={1.5} className="shrink-0 text-oliva" aria-hidden="true" />
            <div>
              <h3 className="text-base font-medium text-cafe">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-cafe-suave">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
