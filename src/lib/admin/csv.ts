export type CsvPrimitive = string | number | boolean | null | undefined;

const UTF8_BOM = "\uFEFF";
const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const SAFE_NEGATIVE_NUMBER_RE = /^-\d+(?:[.,]\d+)?$/;

/**
 * Protege contra CSV Formula Injection em Excel / LibreOffice / Google Sheets.
 * Prefixa com apóstrofo valores textuais iniciados por =, +, -, @, \t ou \r,
 * preservando números negativos legítimos (ex.: "-10" ou "-15,90").
 */
export function sanitizeCsvFormula(value: string): string {
  if (!value) return "";

  const trimmedStart = value.trimStart();
  if (!trimmedStart) return value;

  const startsWithTrigger =
    FORMULA_TRIGGER_RE.test(value) || FORMULA_TRIGGER_RE.test(trimmedStart);

  if (!startsWithTrigger) {
    return value;
  }

  if (SAFE_NEGATIVE_NUMBER_RE.test(value.trim())) {
    return value;
  }

  return `'${value}`;
}

/**
 * Formata uma célula individual para CSV padrão Excel Brasil (separador `;`).
 */
export function escapeCsvCell(raw: CsvPrimitive): string {
  if (raw === null || raw === undefined) {
    return "";
  }

  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return "";
    return String(raw);
  }

  if (typeof raw === "boolean") {
    return raw ? "Sim" : "Não";
  }

  const normalizedNewlines = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const safeText = sanitizeCsvFormula(normalizedNewlines);

  const needsQuotes =
    safeText.includes(";") ||
    safeText.includes('"') ||
    safeText.includes("\n") ||
    safeText.startsWith(" ") ||
    safeText.endsWith(" ");

  if (!needsQuotes) {
    return safeText;
  }

  return `"${safeText.replace(/"/g, '""')}"`;
}

/**
 * Gera conteúdo CSV completo em UTF-8 com BOM (`\uFEFF`), delimitador `;` e quebra CRLF,
 * pronto para abrir diretamente no Excel em português sem quebrar acentos ou colunas.
 */
export function buildCsvDocument(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<CsvPrimitive>>,
): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(";");
  const bodyLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(";"));
  return UTF8_BOM + [headerLine, ...bodyLines].join("\r\n") + "\r\n";
}

/**
 * Formata número decimal (ex.: dimensões em cm) usando vírgula decimal padrão pt-BR.
 */
export function formatDecimalBR(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "";
  }
  return String(Number(value)).replace(".", ",");
}

/**
 * Retorna a data atual no fuso `America/Sao_Paulo` no formato `YYYY-MM-DD` para nome de arquivo.
 */
export function getTodayIsoDateBR(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback UTC
  }
  return new Date().toISOString().slice(0, 10);
}
