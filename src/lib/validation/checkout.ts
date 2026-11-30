import { formatCEP, isValidCEP } from "@/lib/format";
import type { ShippingAddress } from "@/types/database";

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** Máscara 000.000.000-00 */
export function formatCPF(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Máscara 00.000.000/0000-00 */
export function formatCNPJ(value: string): string {
  const d = onlyDigits(value).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/**
 * Validação real de CNPJ (14 dígitos, bloqueio de sequências repetidas e 2 dígitos verificadores).
 */
export function isValidCNPJ(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let sum1 = 0;
  for (let i = 0; i < 12; i++) {
    sum1 += Number(digits[i]) * weights1[i];
  }
  const rem1 = sum1 % 11;
  const check1 = rem1 < 2 ? 0 : 11 - rem1;
  if (check1 !== Number(digits[12])) return false;

  let sum2 = 0;
  for (let i = 0; i < 13; i++) {
    sum2 += Number(digits[i]) * weights2[i];
  }
  const rem2 = sum2 % 11;
  const check2 = rem2 < 2 ? 0 : 11 - rem2;
  return check2 === Number(digits[13]);
}

/** Máscara (00) 00000-0000 ou (00) 0000-0000 */
export function formatPhoneBR(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 2) return d.length > 0 ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/**
 * Validação real de CPF (11 dígitos, bloqueio de sequências repetidas e 2 dígitos verificadores).
 */
export function isValidCPF(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(digits[10]);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length <= 254 && EMAIL_RE.test(trimmed);
}

export function isValidPhoneBR(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 10 && digits.length !== 11) return false;
  const ddd = Number(digits.slice(0, 2));
  if (ddd < 11 || ddd > 99) return false;
  if (digits.length === 11 && digits[2] !== "9") return false;
  return true;
}

export function isValidUUID(value: string | null | undefined): boolean {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

export const BRAZILIAN_STATES = new Set([
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
]);

export interface CheckoutCustomerInput {
  name: string;
  email: string;
  phone: string;
  cpf: string;
}

export interface CheckoutAddressInput {
  cep: string;
  street?: string;
  number?: string;
  complement?: string | null;
  neighborhood?: string;
  city?: string;
  state?: string;
  reference?: string | null;
}

export interface ValidatedCheckoutFields {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerCpf: string;
  shippingAddress: ShippingAddress;
  notes: string | null;
}

export function validateCheckoutCustomerAndAddress(params: {
  customer: Partial<CheckoutCustomerInput> | null | undefined;
  address: Partial<CheckoutAddressInput> | null | undefined;
  notes?: unknown;
  requiresAddress: boolean;
}): { ok: true; data: ValidatedCheckoutFields } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const customer = params.customer ?? {};
  const address = params.address ?? {};

  const customerName = typeof customer.name === "string" ? customer.name.trim().replace(/\s+/g, " ") : "";
  if (customerName.length < 5 || customerName.split(" ").length < 2) {
    errors.name = "Informe seu nome completo (nome e sobrenome).";
  } else if (customerName.length > 140) {
    errors.name = "Nome muito longo.";
  }

  const customerEmail = typeof customer.email === "string" ? customer.email.trim().toLowerCase() : "";
  if (!isValidEmail(customerEmail)) {
    errors.email = "Informe um e-mail válido.";
  }

  const rawPhone = typeof customer.phone === "string" ? customer.phone : "";
  if (!isValidPhoneBR(rawPhone)) {
    errors.phone = "Informe um WhatsApp ou telefone válido com DDD.";
  }

  const rawCpf = typeof customer.cpf === "string" ? customer.cpf : "";
  if (!isValidCPF(rawCpf)) {
    errors.cpf = "Informe um CPF válido.";
  }

  const rawCep = typeof address.cep === "string" ? address.cep : "";
  if (!isValidCEP(rawCep)) {
    errors.cep = "Informe um CEP válido com 8 dígitos.";
  }

  const street = typeof address.street === "string" ? address.street.trim().slice(0, 160) : "";
  const number = typeof address.number === "string" ? address.number.trim().slice(0, 30) : "";
  const complement =
    typeof address.complement === "string" && address.complement.trim().length > 0
      ? address.complement.trim().slice(0, 100)
      : null;
  const neighborhood =
    typeof address.neighborhood === "string" ? address.neighborhood.trim().slice(0, 100) : "";
  const city = typeof address.city === "string" ? address.city.trim().slice(0, 100) : "";
  const state = typeof address.state === "string" ? address.state.trim().toUpperCase().slice(0, 2) : "";
  const reference =
    typeof address.reference === "string" && address.reference.trim().length > 0
      ? address.reference.trim().slice(0, 160)
      : null;

  if (params.requiresAddress) {
    if (street.length < 2) errors.street = "Informe o logradouro (rua/avenida).";
    if (number.length < 1) errors.number = "Informe o número (ou S/N).";
    if (neighborhood.length < 2) errors.neighborhood = "Informe o bairro.";
    if (city.length < 2) errors.city = "Informe a cidade.";
    if (!BRAZILIAN_STATES.has(state)) errors.state = "Informe uma UF válida (ex.: SP).";
  }

  const notes =
    typeof params.notes === "string" && params.notes.trim().length > 0
      ? params.notes.trim().slice(0, 500)
      : null;

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      customerName,
      customerEmail,
      customerPhone: onlyDigits(rawPhone),
      customerCpf: onlyDigits(rawCpf),
      shippingAddress: {
        cep: formatCEP(rawCep),
        street: params.requiresAddress ? street : "",
        number: params.requiresAddress ? number : "",
        complement,
        neighborhood: params.requiresAddress ? neighborhood : "",
        city: params.requiresAddress ? city : "",
        state: params.requiresAddress ? state : "",
        reference,
      },
      notes,
    },
  };
}
