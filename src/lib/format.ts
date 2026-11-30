const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Formata centavos (inteiro) em BRL. Ex.: 12990 → "R$ 129,90". */
export function formatBRL(cents: number): string {
  return brl.format((Number.isFinite(cents) ? cents : 0) / 100);
}

/** Mantém apenas dígitos (máx. 8) e aplica a máscara 00000-000. */
export function formatCEP(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export function isValidCEP(value: string): boolean {
  return /^\d{8}$/.test(value.replace(/\D/g, ""));
}

/** Normaliza texto livre em slug seguro: minúsculas, sem acentos, [a-z0-9-]. */
export function sanitizeSlug(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** "1 dia útil" / "3 dias úteis" */
export function formatBusinessDays(days: number): string {
  return `${days} ${days === 1 ? "dia útil" : "dias úteis"}`;
}

const MAX_PRICE_CENTS = 99_999_999; // R$ 999.999,99

/**
 * Converte string monetária em reais ("79,90", "1.299,90", "79", "R$ 79,90")
 * para inteiro em centavos (7990), usando apenas aritmética inteira (zero float).
 * Retorna `null` se o formato for inválido ou negativo.
 */
export function parseBRLToCents(input: string): number | null {
  const cleaned = input.replace(/R\$/gi, "").trim();
  if (!cleaned) {
    return null;
  }

  if (cleaned.includes("-") || /[^0-9.,]/.test(cleaned)) {
    return null;
  }

  let integerPart = "";
  let fractionPart = "";

  if (cleaned.includes(",")) {
    const parts = cleaned.split(",");
    if (parts.length !== 2) {
      return null;
    }
    const rawInt = parts[0].replace(/\./g, "");
    const rawFrac = parts[1];
    if (rawFrac.includes(".") || rawFrac.length > 2) {
      return null;
    }
    if (!rawInt && !rawFrac) {
      return null;
    }
    integerPart = rawInt || "0";
    fractionPart = rawFrac.padEnd(2, "0");
  } else if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    if (parts.length === 2 && parts[1].length <= 2) {
      if (!parts[0] && !parts[1]) {
        return null;
      }
      integerPart = parts[0] || "0";
      fractionPart = parts[1].padEnd(2, "0");
    } else {
      const validThousands =
        parts[0].length >= 1 &&
        parts[0].length <= 3 &&
        parts.slice(1).every((group) => group.length === 3);
      if (!validThousands) {
        return null;
      }
      integerPart = parts.join("");
      fractionPart = "00";
    }
  } else {
    integerPart = cleaned;
    fractionPart = "00";
  }

  if (!/^\d+$/.test(integerPart) || !/^\d{2}$/.test(fractionPart)) {
    return null;
  }

  // Remove zeros à esquerda preservando pelo menos um dígito para evitar estouro artificial de comprimento
  const normalizedInt = integerPart.replace(/^0+(?=\d)/, "");
  if (normalizedInt.length > 6) {
    return null;
  }

  const reais = Number.parseInt(normalizedInt, 10);
  const centavos = Number.parseInt(fractionPart, 10);
  if (!Number.isSafeInteger(reais) || !Number.isSafeInteger(centavos)) {
    return null;
  }

  const totalCents = reais * 100 + centavos;
  if (!Number.isSafeInteger(totalCents) || totalCents < 0 || totalCents > MAX_PRICE_CENTS) {
    return null;
  }

  return totalCents;
}

/**
 * Converte inteiro em centavos (7990) para valor de input em reais ("79,90"),
 * usando apenas divisão inteira e resto (zero erro de ponto flutuante).
 */
export function centsToInputValue(cents: number): string {
  if (!Number.isFinite(cents) || cents <= 0) {
    return "0,00";
  }
  const total = Math.trunc(cents);
  const reais = Math.floor(total / 100);
  const centavos = String(total % 100).padStart(2, "0");
  return `${reais},${centavos}`;
}
