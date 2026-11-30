"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

interface MobileMenuProps {
  links: readonly { label: string; href: string; external: boolean }[];
}

export function MobileMenu({ links }: MobileMenuProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <div className="justify-self-start md:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="menu-mobile"
        aria-label={open ? "Fechar menu" : "Abrir menu"}
        className="-ml-2 flex h-11 w-11 items-center justify-center text-cafe transition-colors hover:text-oliva-profundo"
      >
        {open ? <X size={24} strokeWidth={1.5} /> : <Menu size={24} strokeWidth={1.5} />}
      </button>

      <nav
        id="menu-mobile"
        aria-label="Menu principal"
        hidden={!open}
        className="fixed inset-x-0 top-16 z-40 border-b border-areia bg-marfim-claro px-6 py-4"
      >
        <ul className="flex flex-col">
          {links.map((l) => (
            <li key={l.label} className="border-b border-areia/60 last:border-0">
              {l.external ? (
                <a href={l.href} onClick={close} className="block py-4 text-base text-cafe">
                  {l.label}
                </a>
              ) : (
                <Link href={l.href} onClick={close} className="block py-4 text-base text-cafe">
                  {l.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
