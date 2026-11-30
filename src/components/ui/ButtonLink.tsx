import Link from "next/link";
import type { ReactNode } from "react";

interface ButtonLinkProps {
  href: string;
  children: ReactNode;
  variant?: "primary" | "outline";
  external?: boolean;
  className?: string;
}

const VARIANTS = {
  primary:
    "bg-oliva-profundo text-marfim-claro hover:bg-cafe border border-oliva-profundo",
  outline:
    "border border-oliva-profundo text-oliva-profundo hover:bg-oliva-profundo hover:text-marfim-claro",
} as const;

export function ButtonLink({
  href,
  children,
  variant = "primary",
  external = false,
  className = "",
}: ButtonLinkProps) {
  const classes = `inline-flex min-h-12 items-center justify-center px-7 text-sm font-medium tracking-wide transition-colors ${VARIANTS[variant]} ${className}`;
  if (external) {
    return (
      <a href={href} className={classes} rel="noopener">
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}
