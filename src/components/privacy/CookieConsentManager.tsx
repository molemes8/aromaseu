"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { X } from "lucide-react";
import { OPEN_COOKIE_PREFERENCES_EVENT } from "./CookiePreferencesButton";

const CONSENT_STORAGE_KEY = "aroma-seu:consent:v1";

// Validação estrita dos IDs públicos para impedir qualquer injeção em scripts inline
const GA_ID_RE = /^G-[A-Z0-9]{4,24}$/i;
const META_PIXEL_ID_RE = /^\d{6,24}$/;

const rawGaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
const rawMetaPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";

const GA_MEASUREMENT_ID = GA_ID_RE.test(rawGaId) ? rawGaId : "";
const META_PIXEL_ID = META_PIXEL_ID_RE.test(rawMetaPixelId) ? rawMetaPixelId : "";
const HAS_TRACKING_CONFIGURED = Boolean(GA_MEASUREMENT_ID || META_PIXEL_ID);

export interface CookieConsentState {
  essential: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

function readStoredConsent(): CookieConsentState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof parsed.analytics === "boolean" &&
      typeof parsed.marketing === "boolean"
    ) {
      return {
        essential: true,
        analytics: parsed.analytics,
        marketing: parsed.marketing,
        updatedAt:
          typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      };
    }
  } catch {
    // localStorage indisponível ou corrompido
  }
  return null;
}

function persistConsent(next: CookieConsentState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignora falha de escrita em modo privado restrito
  }
}

export function CookieConsentManager() {
  const [hydrated, setHydrated] = useState(false);
  const [consent, setConsent] = useState<CookieConsentState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draftAnalytics, setDraftAnalytics] = useState(false);
  const [draftMarketing, setDraftMarketing] = useState(false);

  useEffect(() => {
    if (!HAS_TRACKING_CONFIGURED) return;

    const stored = readStoredConsent();
    setConsent(stored);
    if (stored) {
      setDraftAnalytics(stored.analytics);
      setDraftMarketing(stored.marketing);
    }
    setHydrated(true);

    const handleOpenPreferences = () => {
      const current = readStoredConsent();
      setDraftAnalytics(current?.analytics ?? false);
      setDraftMarketing(current?.marketing ?? false);
      setModalOpen(true);
    };

    window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, handleOpenPreferences);
    return () => {
      window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, handleOpenPreferences);
    };
  }, []);

  // Regra de ouro: zero HTML, zero estado ativo e zero scripts quando nenhum rastreador está configurado
  if (!HAS_TRACKING_CONFIGURED) {
    return null;
  }

  function applyChoice(analytics: boolean, marketing: boolean) {
    const next: CookieConsentState = {
      essential: true,
      analytics,
      marketing,
      updatedAt: new Date().toISOString(),
    };
    persistConsent(next);
    setConsent(next);
    setDraftAnalytics(analytics);
    setDraftMarketing(marketing);
    setModalOpen(false);
  }

  const showBanner = hydrated && consent === null && !modalOpen;
  const shouldLoadAnalytics = hydrated && Boolean(consent?.analytics && GA_MEASUREMENT_ID);
  const shouldLoadMarketing = hydrated && Boolean(consent?.marketing && META_PIXEL_ID);

  return (
    <>
      {/* Google Analytics 4 — carregado estritamente após aceite de Análise */}
      {shouldLoadAnalytics && (
        <>
          <Script
            id="aroma-seu-ga4-loader"
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`}
            strategy="afterInteractive"
          />
          <Script id="aroma-seu-ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${GA_MEASUREMENT_ID}', { anonymize_ip: true });
            `}
          </Script>
        </>
      )}

      {/* Meta Pixel — carregado estritamente após aceite de Publicidade */}
      {shouldLoadMarketing && (
        <Script id="aroma-seu-meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${META_PIXEL_ID}');
            fbq('track', 'PageView');
          `}
        </Script>
      )}

      {/* Barra inferior discreta enquanto não há escolha registrada */}
      {showBanner && (
        <aside
          aria-label="Aviso sobre cookies e privacidade"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-areia bg-marfim-claro/98 px-5 py-4 shadow-sm backdrop-blur md:px-8"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <p className="max-w-2xl text-xs leading-relaxed text-cafe sm:text-sm">
              Utilizamos cookies essenciais para o funcionamento da sacola e do checkout e, com a
              sua permissão, cookies opcionais de análise e divulgação. Saiba mais em nossa{" "}
              <Link
                href="/privacidade"
                className="font-medium text-oliva-profundo underline underline-offset-4 hover:text-cafe"
              >
                Política de Privacidade
              </Link>
              .
            </p>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDraftAnalytics(false);
                  setDraftMarketing(false);
                  setModalOpen(true);
                }}
                className="inline-flex min-h-10 items-center justify-center border border-areia bg-marfim px-3.5 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo sm:text-sm"
              >
                Personalizar
              </button>

              <button
                type="button"
                onClick={() => applyChoice(false, false)}
                className="inline-flex min-h-10 items-center justify-center border border-areia bg-marfim-claro px-3.5 text-xs font-medium text-cafe transition-colors hover:border-cafe sm:text-sm"
              >
                Apenas essenciais
              </button>

              <button
                type="button"
                onClick={() => applyChoice(true, true)}
                className="inline-flex min-h-10 items-center justify-center bg-oliva-profundo px-4 text-xs font-medium text-marfim-claro transition-colors hover:bg-cafe sm:text-sm"
              >
                Aceitar todos
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Modal leve de personalização de cookies */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <div
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 bg-cafe/45"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cookie-modal-title"
            className="relative z-10 w-full max-w-lg border border-areia bg-marfim-claro p-6 text-cafe shadow-lg"
          >
            <div className="flex items-start justify-between gap-3 border-b border-areia pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
                  Privacidade · LGPD
                </p>
                <h2 id="cookie-modal-title" className="mt-1 font-serif text-xl text-cafe">
                  Preferências de cookies
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar preferências"
                className="flex h-9 w-9 items-center justify-center text-cafe-suave hover:text-cafe"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4 border border-areia bg-papel p-3.5">
                <div>
                  <p className="font-medium text-cafe">Essenciais (sempre ativos)</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-cafe-suave">
                    Necessários para manter sua sacola de compras, calcular entregas e concluir o
                    pagamento com segurança.
                  </p>
                </div>
                <span className="shrink-0 border border-oliva-profundo/30 bg-marfim px-2 py-0.5 text-[11px] font-medium text-oliva-profundo">
                  Obrigatório
                </span>
              </div>

              {GA_MEASUREMENT_ID && (
                <label className="flex cursor-pointer items-start justify-between gap-4 border border-areia bg-marfim p-3.5">
                  <div>
                    <span className="block font-medium text-cafe">Análise de navegação</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-cafe-suave">
                      Ajuda a compreender quais páginas e fragrâncias despertam mais interesse para
                      melhorarmos a experiência da loja (Google Analytics).
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftAnalytics}
                    onChange={(e) => setDraftAnalytics(e.target.checked)}
                    className="mt-1 h-5 w-5 shrink-0 accent-oliva-profundo"
                  />
                </label>
              )}

              {META_PIXEL_ID && (
                <label className="flex cursor-pointer items-start justify-between gap-4 border border-areia bg-marfim p-3.5">
                  <div>
                    <span className="block font-medium text-cafe">Divulgação e campanhas</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-cafe-suave">
                      Permite medir resultados de campanhas no Instagram e apresentar novidades
                      relevantes (Meta Pixel).
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftMarketing}
                    onChange={(e) => setDraftMarketing(e.target.checked)}
                    className="mt-1 h-5 w-5 shrink-0 accent-oliva-profundo"
                  />
                </label>
              )}

              <p className="pt-1 text-xs text-cafe-suave">
                Você pode alterar ou revogar sua escolha a qualquer momento pelo rodapé do site.
                Consulte nossa{" "}
                <Link
                  href="/privacidade"
                  onClick={() => setModalOpen(false)}
                  className="text-oliva-profundo underline underline-offset-2"
                >
                  Política de Privacidade
                </Link>
                .
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-areia pt-4">
              <button
                type="button"
                onClick={() => applyChoice(false, false)}
                className="min-h-10 border border-areia bg-marfim px-3.5 text-xs font-medium text-cafe hover:border-cafe sm:text-sm"
              >
                Apenas essenciais
              </button>
              <button
                type="button"
                onClick={() => applyChoice(draftAnalytics, draftMarketing)}
                className="min-h-10 bg-oliva-profundo px-5 text-xs font-medium text-marfim-claro transition-colors hover:bg-cafe sm:text-sm"
              >
                Salvar preferências
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
