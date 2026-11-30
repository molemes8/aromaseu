interface ImagePlaceholderProps {
  /** Classe Tailwind de proporção fixa (evita CLS). Ex.: "aspect-[4/5]" */
  aspect?: string;
  tone?: "claro" | "papel" | "areia";
  label?: string;
  className?: string;
}

const TONES = {
  claro: "bg-marfim-claro",
  papel: "bg-papel",
  areia: "bg-areia/40",
} as const;

/** Placeholder botânico em SVG inline até a entrada das fotografias reais. */
export function ImagePlaceholder({
  aspect = "aspect-[4/5]",
  tone = "claro",
  label,
  className = "",
}: ImagePlaceholderProps) {
  return (
    <div
      role="img"
      aria-label={label ?? "Imagem ilustrativa — fotografia em breve"}
      className={`relative w-full overflow-hidden border border-areia/70 ${aspect} ${TONES[tone]} ${className}`}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <circle cx="50" cy="58" r="34" fill="#D8C9B5" opacity="0.35" />
        <g fill="none" stroke="#AEB49A" strokeWidth="0.8" strokeLinecap="round">
          <path d="M50 88 C50 66 50 48 50 28" />
          <path d="M50 70 C40 66 34 58 33 50 C42 52 48 60 50 70Z" />
          <path d="M50 58 C60 54 66 46 67 38 C58 40 52 48 50 58Z" />
          <path d="M50 44 C42 41 38 35 38 29 C45 31 49 36 50 44Z" />
        </g>
      </svg>
    </div>
  );
}
