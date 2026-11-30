import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MapPin, MessageCircle, PackageCheck } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";
import { INSTITUTIONAL_META } from "@/lib/institutional";
import { getStoreIdentification } from "@/lib/queries/store-identification";

export const revalidate = 300;

export const metadata: Metadata = {
  title: INSTITUTIONAL_META.contato.title,
  description: INSTITUTIONAL_META.contato.description,
  alternates: { canonical: "/contato" },
  openGraph: {
    title: INSTITUTIONAL_META.contato.title,
    description: INSTITUTIONAL_META.contato.description,
  },
};

export default async function ContatoPage() {
  const store = await getStoreIdentification();
  const hasAnyDirectChannel = Boolean(store.whatsappHref || store.contactEmail);

  return (
    <article className="mx-auto max-w-4xl px-5 py-10 md:px-8 md:py-16">
      <PageHeading eyebrow={store.storeName} title={INSTITUTIONAL_META.contato.title}>
        <p>
          Precisa de ajuda para escolher um aroma, tirar dúvidas sobre entrega ou falar sobre um
          pedido? Estamos à disposição pelos nossos canais oficiais.
        </p>
      </PageHeading>

      <div className="grid gap-5 sm:grid-cols-2">
        {/* Card WhatsApp */}
        <section className="flex flex-col justify-between gap-4 border border-areia bg-marfim-claro p-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-oliva-profundo">
              <MessageCircle size={19} strokeWidth={1.75} />
              <h2 className="font-serif text-xl text-cafe">WhatsApp</h2>
            </div>
            <p className="text-sm leading-relaxed text-cafe-suave">
              {store.whatsappHref
                ? "Atendimento direto para dúvidas sobre produtos, entregas e pedidos."
                : "Nosso atendimento via WhatsApp está sendo atualizado no momento."}
            </p>
          </div>

          {store.whatsappHref && store.formattedWhatsapp ? (
            <div>
              <a
                href={store.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
              >
                <MessageCircle size={16} />
                Conversar em {store.formattedWhatsapp}
              </a>
            </div>
          ) : (
            <p className="text-xs text-cafe-suave">
              {store.contactEmail
                ? "Enquanto isso, envie sua mensagem pelo nosso e-mail de atendimento ao lado."
                : "Consulte também nossas Perguntas Frequentes abaixo."}
            </p>
          )}
        </section>

        {/* Card E-mail */}
        <section className="flex flex-col justify-between gap-4 border border-areia bg-marfim-claro p-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-oliva-profundo">
              <Mail size={19} strokeWidth={1.75} />
              <h2 className="font-serif text-xl text-cafe">E-mail</h2>
            </div>
            <p className="text-sm leading-relaxed text-cafe-suave">
              {store.contactEmail
                ? "Ideal para solicitações detalhadas, trocas, parcerias ou questões de privacidade (LGPD)."
                : "Nosso endereço de e-mail de atendimento está sendo atualizado."}
            </p>
          </div>

          {store.contactEmail ? (
            <div>
              <a
                href={`mailto:${store.contactEmail}`}
                className="inline-flex min-h-11 items-center justify-center border border-areia bg-marfim px-5 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo"
              >
                {store.contactEmail}
              </a>
            </div>
          ) : (
            <p className="text-xs text-cafe-suave">
              {hasAnyDirectChannel
                ? "Você pode falar conosco diretamente pelo WhatsApp."
                : "Assim que atualizado nas configurações da loja, o canal aparecerá aqui."}
            </p>
          )}
        </section>
      </div>

      {/* Acompanhamento de pedidos + Origem */}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <section className="space-y-2 border border-areia bg-papel p-6">
          <div className="flex items-center gap-2 text-oliva-profundo">
            <PackageCheck size={19} strokeWidth={1.75} />
            <h2 className="font-serif text-lg text-cafe">Acompanhamento de pedidos e rastreio</h2>
          </div>
          <p className="text-sm leading-relaxed text-cafe-suave">
            Já realizou uma compra? Você pode consultar o status atualizado e o código de rastreio a
            qualquer momento acessando o <strong>link exclusivo enviado por e-mail</strong> na
            confirmação do seu pedido.
          </p>
        </section>

        <section className="space-y-2 border border-areia bg-papel p-6">
          <div className="flex items-center gap-2 text-oliva-profundo">
            <MapPin size={19} strokeWidth={1.75} />
            <h2 className="font-serif text-lg text-cafe">Origem e identificação</h2>
          </div>
          <div className="space-y-1 text-sm leading-relaxed text-cafe-suave">
            <p className="font-medium text-cafe">
              {store.ownerName ? `${store.storeName} · ${store.ownerName}` : store.storeName}
            </p>
            {store.formattedDocument && (
              <p>
                {store.documentType}: <span className="font-mono text-xs">{store.formattedDocument}</span>
              </p>
            )}
            {store.cityState ? (
              <p>Produção artesanal em {store.cityState}.</p>
            ) : (
              <p>Loja virtual brasileira de aromatizadores artesanais.</p>
            )}
          </div>
        </section>
      </div>

      <div className="mt-10 border-t border-areia pt-6 text-sm text-cafe-suave">
        Procurando respostas rápidas sobre formas de pagamento, frete ou trocas? Veja nossas{" "}
        <Link
          href="/faq"
          className="font-medium text-oliva-profundo underline underline-offset-4 hover:text-cafe"
        >
          Perguntas Frequentes
        </Link>
        .
      </div>
    </article>
  );
}
