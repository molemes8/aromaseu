import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Painel Administrativo",
    template: "%s | Painel Aroma Seu",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-marfim text-cafe">{children}</div>;
}
