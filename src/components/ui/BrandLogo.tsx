import Image from "next/image";
import Link from "next/link";
import { SITE_NAME } from "@/lib/constants";

// TODO: substituir pela logo oficial fornecida pela marca, sem redesenhar ou alterar proporções.
const LOGO_SRC = "/logo-aroma-seu.jpg";
const LOGO_INTRINSIC_WIDTH = 160;
const LOGO_INTRINSIC_HEIGHT = 44;

interface BrandLogoProps {
  className?: string;
  priority?: boolean;
}

export function BrandLogo({ className = "", priority = false }: BrandLogoProps) {
  return (
    <Link
      href="/"
      aria-label={`${SITE_NAME} — página inicial`}
      className={`inline-flex h-9 shrink-0 items-center ${className}`}
    >
      <Image
        src={LOGO_SRC}
        alt={SITE_NAME}
        width={LOGO_INTRINSIC_WIDTH}
        height={LOGO_INTRINSIC_HEIGHT}
        sizes="160px"
        priority={priority}
        className="h-8 w-auto max-w-[168px] object-contain sm:h-9"
      />
    </Link>
  );
}
