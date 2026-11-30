"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Sparkles,
  TicketPercent,
  Truck,
  X,
} from "lucide-react";
import { logoutAdminAction } from "@/app/admin/login/actions";
import type { AdminRole } from "@/types/database";

interface AdminShellProps {
  adminEmail: string;
  adminRole: AdminRole;
  children: ReactNode;
}

const NAV_ITEMS = [
  { label: "Visão Geral", href: "/admin", icon: LayoutDashboard, exact: true },
  { label: "Pedidos", href: "/admin/pedidos", icon: ShoppingBag, exact: false },
  { label: "Produtos", href: "/admin/produtos", icon: Package, exact: false },
  { label: "Fragrâncias", href: "/admin/fragrancias", icon: Sparkles, exact: false },
  { label: "Categorias", href: "/admin/categorias", icon: FolderTree, exact: false },
  { label: "Cupons", href: "/admin/cupons", icon: TicketPercent, exact: false },
  { label: "Fretes", href: "/admin/fretes", icon: Truck, exact: false },
  { label: "Configurações", href: "/admin/configuracoes", icon: Settings, exact: false },
] as const;

const MOBILE_BOTTOM_ITEMS = [
  { label: "Início", href: "/admin", icon: LayoutDashboard, exact: true },
  { label: "Pedidos", href: "/admin/pedidos", icon: ShoppingBag, exact: false },
  { label: "Produtos", href: "/admin/produtos", icon: Package, exact: false },
  { label: "Aromas", href: "/admin/fragrancias", icon: Sparkles, exact: false },
] as const;

function isRouteActive(pathname: string, href: string, exact: boolean): boolean {
  if (exact) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminShell({ adminEmail, adminRole, children }: AdminShellProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeDrawer = () => setDrawerOpen(false);

  return (
    <div className="min-h-dvh bg-marfim text-cafe">
      {/* Topbar fixa */}
      <header className="sticky top-0 z-30 border-b border-areia bg-marfim-claro/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 lg:px-8">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menu do painel"
              className="-ml-2 flex h-10 w-10 items-center justify-center text-cafe transition-colors hover:text-oliva-profundo lg:hidden"
            >
              <Menu size={22} strokeWidth={1.75} />
            </button>

            <Link
              href="/admin"
              className="font-serif text-lg tracking-wide text-cafe sm:text-xl"
            >
              Aroma Seu <span className="font-sans text-sm font-normal text-oliva-profundo">· Painel</span>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1 border border-areia bg-marfim px-3 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo sm:text-sm"
            >
              <span>Ver loja</span>
              <ArrowUpRight size={14} />
            </a>

            <form action={logoutAdminAction}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium text-cafe-suave transition-colors hover:text-terracota sm:text-sm"
              >
                <LogOut size={15} />
                <span>Sair</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Drawer mobile (< 1024px) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            onClick={closeDrawer}
            aria-hidden="true"
            className="fixed inset-0 bg-cafe/45"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navegação do painel"
            className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-areia bg-marfim-claro"
          >
            <div className="flex h-14 items-center justify-between border-b border-areia px-4">
              <span className="font-serif text-lg text-cafe">Menu do Painel</span>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Fechar menu"
                className="flex h-10 w-10 items-center justify-center text-cafe hover:text-oliva-profundo"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3" aria-label="Menu administrativo">
              <ul className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(pathname, item.href, item.exact);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={closeDrawer}
                        className={`flex min-h-11 items-center gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                          active
                            ? "bg-oliva-profundo text-marfim-claro"
                            : "text-cafe hover:bg-marfim"
                        }`}
                      >
                        <Icon size={18} strokeWidth={1.75} />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="border-t border-areia p-4 text-xs text-cafe-suave">
              <p className="truncate font-medium text-cafe">{adminEmail}</p>
              <p className="mt-0.5 uppercase tracking-wider text-oliva-profundo">
                Perfil: {adminRole === "owner" ? "Proprietária" : "Admin"}
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Corpo: Sidebar fixa desktop + área principal */}
      <div className="mx-auto flex max-w-7xl">
        <aside className="hidden lg:sticky lg:top-14 lg:flex lg:h-[calc(100dvh-3.5rem)] lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-areia lg:bg-marfim-claro/60">
          <nav className="flex-1 overflow-y-auto p-4" aria-label="Menu lateral">
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.href, item.exact);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`flex min-h-10 items-center gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? "bg-oliva-profundo text-marfim-claro"
                          : "text-cafe hover:bg-marfim-claro hover:text-oliva-profundo"
                      }`}
                    >
                      <Icon size={18} strokeWidth={1.75} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="border-t border-areia p-4 text-xs text-cafe-suave">
            <p className="truncate font-medium text-cafe" title={adminEmail}>
              {adminEmail}
            </p>
            <p className="mt-0.5 uppercase tracking-wider text-oliva-profundo">
              {adminRole === "owner" ? "Proprietária" : "Admin"}
            </p>
          </div>
        </aside>

        <main
          id="conteudo-admin"
          className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-12"
        >
          {children}
        </main>
      </div>

      {/* Barra de navegação inferior rápida no celular (< 1024px) */}
      <nav
        aria-label="Atalhos rápidos"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-areia bg-marfim-claro/95 backdrop-blur lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {MOBILE_BOTTOM_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href, item.exact);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                    active ? "text-oliva-profundo" : "text-cafe-suave hover:text-cafe"
                  }`}
                >
                  <Icon size={19} strokeWidth={active ? 2.1 : 1.7} />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-cafe-suave transition-colors hover:text-cafe"
            >
              <Menu size={19} strokeWidth={1.7} />
              <span>Mais</span>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
