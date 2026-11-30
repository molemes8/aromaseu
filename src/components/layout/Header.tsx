import { BrandLogo } from "@/components/ui/BrandLogo";
import { NAV_LINKS } from "@/lib/constants";
import { CartButton } from "@/components/cart/CartButton";
import { MobileMenu } from "./MobileMenu";
import Link from "next/link";

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-areia bg-marfim">
      <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center px-5 md:flex md:justify-between md:px-8">
        <MobileMenu links={NAV_LINKS} />
        <BrandLogo priority className="justify-self-center" />
        <nav aria-label="Principal" className="hidden md:block">
          <ul className="flex items-center gap-9 text-sm text-cafe">
            {NAV_LINKS.map((l) => (
              <li key={l.label}>
                {l.external ? (
                  <a href={l.href} className="transition-colors hover:text-oliva-profundo">
                    {l.label}
                  </a>
                ) : (
                  <Link href={l.href} className="transition-colors hover:text-oliva-profundo">
                    {l.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <CartButton />
      </div>
    </header>
  );
}
