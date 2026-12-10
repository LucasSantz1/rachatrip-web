// Despesas em outras moedas: o valor original fica guardado e a conta da
// viagem usa o valor convertido em reais pela cotação informada.

export interface CurrencyInfo {
  code: string;
  label: string;
  symbol: string;
  /** Casas decimais da unidade menor (2 para dólar; 0 para peso chileno). */
  digits: number;
}

export const currencies: CurrencyInfo[] = [
  { code: "BRL", label: "Real", symbol: "R$", digits: 2 },
  { code: "USD", label: "Dólar americano", symbol: "US$", digits: 2 },
  { code: "EUR", label: "Euro", symbol: "€", digits: 2 },
  { code: "GBP", label: "Libra", symbol: "£", digits: 2 },
  { code: "ARS", label: "Peso argentino", symbol: "AR$", digits: 2 },
  { code: "CLP", label: "Peso chileno", symbol: "CLP$", digits: 0 },
  { code: "UYU", label: "Peso uruguaio", symbol: "UY$", digits: 2 },
  { code: "PYG", label: "Guarani", symbol: "₲", digits: 0 },
  { code: "MXN", label: "Peso mexicano", symbol: "MX$", digits: 2 },
  { code: "CAD", label: "Dólar canadense", symbol: "CA$", digits: 2 },
  { code: "JPY", label: "Iene", symbol: "¥", digits: 0 },
];

export const currencyInfo = (code = "BRL") => currencies.find((item) => item.code === code) ?? currencies[0];

/** Lê um valor digitado na moeda ("1.234,56" ou "1234.56") e devolve unidades menores. */
export function parseForeignAmount(value: string, code: string): number | null {
  const { digits } = currencyInfo(code);
  let input = value.trim().replace(/^[^\d]+/, "");
  if (!input) return null;
  if (input.includes(",")) {
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d+$/.test(input)) return null;
    input = input.replaceAll(".", "").replace(",", ".");
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(input)) {
    input = input.replaceAll(".", "");
  }
  const match = /^(\d+)(?:\.(\d+))?$/.exec(input);
  if (!match) return null;
  const fraction = match[2] ?? "";
  if (fraction.length > digits) return null;
  const minor = Number(match[1]) * 10 ** digits + Number(fraction.padEnd(digits, "0") || "0");
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** Cotação como texto decimal positivo, até 8 casas ("5,4321" ou "5.4321"). */
export function normalizeRate(value: string): string | null {
  const input = value.trim().replace(",", ".");
  if (!/^\d{1,9}(?:\.\d{1,8})?$/.test(input)) return null;
  if (Number(input) <= 0) return null;
  return input.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

/** Converte unidades menores da moeda em centavos de real, arredondando. */
export function convertToCents(originalMinor: number, code: string, rate: string): number {
  const normalized = normalizeRate(rate);
  if (!normalized) throw new RangeError("Cotação inválida.");
  const [whole, fraction = ""] = normalized.split(".");
  const scaledRate = BigInt(whole + fraction.padEnd(8, "0"));
  const { digits } = currencyInfo(code);
  const numerator = BigInt(originalMinor) * scaledRate * 100n;
  const denominator = 10n ** BigInt(digits) * 100_000_000n;
  return Number((numerator * 2n + denominator) / (denominator * 2n));
}

export function formatForeign(minor: number, code: string) {
  const { digits } = currencyInfo(code);
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: code, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    minor / 10 ** digits,
  );
}

/**
 * Busca a cotação do dia (reais por 1 unidade) no Frankfurter, serviço
 * gratuito com as taxas de referência do Banco Central Europeu. Sem
 * internet ou sem a moeda, devolve null e o app pede a cotação à mão.
 */
export async function fetchRate(code: string, signal?: AbortSignal): Promise<string | null> {
  if (code === "BRL") return "1";
  try {
    const response = await fetch(`https://api.frankfurter.dev/v1/latest?base=${code}&symbols=BRL`, { signal });
    if (!response.ok) return null;
    const data = (await response.json()) as { rates?: { BRL?: number } };
    const value = data.rates?.BRL;
    return typeof value === "number" && value > 0 ? normalizeRate(value.toFixed(6)) : null;
  } catch {
    return null;
  }
}
