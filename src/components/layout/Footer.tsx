import Link from "next/link";
import { CookiePreferencesButton } from "@/components/privacy/CookiePreferencesButton";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { FOOTER_LINKS } from "@/lib/constants";
import { getStoreIdentification } from "@/lib/queries/store-identification";

export async function Footer() {
  const store = await getStoreIdentification();

  const hasTrackingConfigured = Boolean(
    process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ||
      process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim(),
  );

  const hasContactChannel = Boolean(store.contactEmail || store.whatsappHref);

  return (
    <footer className="mt-24 border-t border-areia bg-papel">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.2fr_1fr_1fr] md:px-8">
        <div>
          <BrandLogo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-cafe-suave">
            Aromatizadores artesanais pensados para transformar a atmosfera da sua casa e rotina.
          </p>
        </div>

        <nav aria-label="Institucional">
          <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
            Institucional
          </h2>
          <ul className="space-y-2.5 text-sm text-cafe">
            {FOOTER_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-oliva-profundo">
                  {l.label}
                </Link>
              </li>
            ))}
            {hasTrackingConfigured && (
              <li className="pt-1">
                <CookiePreferencesButton />
              </li>
            )}
          </ul>
        </nav>

        <div>
          <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
            Atendimento e identificação
          </h2>
          <ul className="space-y-2 text-sm text-cafe-suave">
            <li className="font-medium text-cafe">
              {store.ownerName ? `${store.storeName} · ${store.ownerName}` : store.storeName}
            </li>

            {store.formattedDocument && (
              <li>
                {store.documentType}: <span className="font-mono text-xs">{store.formattedDocument}</span>
              </li>
            )}

            {store.cityState && <li>{store.cityState}</li>}

            {store.contactEmail && (
              <li>
                <a
                  href={`mailto:${store.contactEmail}`}
                  className="text-cafe underline decoration-areia underline-offset-4 transition-colors hover:text-oliva-profundo"
                >
                  {store.contactEmail}
                </a>
              </li>
            )}

            {store.whatsappHref && store.formattedWhatsapp && (
              <li>
                <a
                  href={store.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cafe underline decoration-areia underline-offset-4 transition-colors hover:text-oliva-profundo"
                >
                  WhatsApp: {store.formattedWhatsapp}
                </a>
              </li>
            )}

            {!hasContactChannel && (
              <li>
                <Link
                  href="/contato"
                  className="text-cafe underline decoration-areia underline-offset-4 transition-colors hover:text-oliva-profundo"
                >
                  Fale conosco
                </Link>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="border-t border-areia">
        <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-5 py-5 text-xs text-cafe-suave sm:flex-row sm:items-center sm:justify-between md:px-8">
          <p>
            © {new Date().getFullYear()} {store.storeName}. Todos os direitos reservados.
          </p>
          <p>Pagamento processado com segurança via Mercado Pago.</p>
        </div>
      </div>
    </footer>
  );
}
