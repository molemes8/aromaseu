"use client";

import type { ReactNode } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { CookieConsentManager } from "@/components/privacy/CookieConsentManager";

interface StorefrontShellProps {
  header: ReactNode;
  footer: ReactNode;
  drawer: ReactNode;
  children: ReactNode;
}

/**
 * Oculta o cabeçalho, rodapé, sacola e consentimento de cookies públicos quando a rota ativa
 * pertence a `/admin`, sem usar `headers()` no RootLayout (preservando ISR/cache estático da vitrine).
 */
export function StorefrontShell({ header, footer, drawer, children }: StorefrontShellProps) {
  const segment = useSelectedLayoutSegment();

  if (segment === "admin") {
    return <>{children}</>;
  }

  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-marfim-claro focus:px-4 focus:py-2"
      >
        Ir para o conteúdo
      </a>
      {header}
      <main id="conteudo">{children}</main>
      {footer}
      {drawer}
      <CookieConsentManager />
    </>
  );
}
