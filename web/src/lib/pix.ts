// Pix "copia e cola" estático (BR Code), montado no próprio aparelho, sem
// integrar com banco. Segue o padrão EMV QRCPS do Banco Central: campos no
// formato ID + tamanho + valor e CRC16-CCITT no final.

export type PixKeyType = "cpf" | "cnpj" | "phone" | "email" | "random";

const field = (id: string, value: string) => {
  const length = new TextEncoder().encode(value).length;
  if (length > 99) throw new RangeError(`Campo ${id} longo demais.`);
  return id + String(length).padStart(2, "0") + value;
};

/** CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF), em 4 dígitos hexadecimais. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(payload)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function validCpf(digits: string) {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const check = (length: number) => {
    let sum = 0;
    for (let index = 0; index < length; index++) sum += Number(digits[index]) * (length + 1 - index);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
}

/** Reconhece o tipo da chave e devolve no formato que o Pix espera. */
export function normalizePixKey(raw: string): { type: PixKeyType; key: string } | null {
  const input = raw.trim();
  if (!input) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)) return { type: "email", key: input.toLowerCase() };
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input)) {
    return { type: "random", key: input.toLowerCase() };
  }
  const digits = input.replace(/\D/g, "");
  if (input.startsWith("+")) return digits.length >= 12 && digits.length <= 13 ? { type: "phone", key: `+${digits}` } : null;
  if (digits.length === 14) return { type: "cnpj", key: digits };
  if (digits.length === 11 && validCpf(digits)) return { type: "cpf", key: digits };
  if (digits.length === 10 || digits.length === 11) return { type: "phone", key: `+55${digits}` };
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return { type: "phone", key: `+${digits}` };
  return null;
}

export const pixKeyLabel: Record<PixKeyType, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  phone: "Celular",
  email: "E-mail",
  random: "Chave aleatória",
};

/** Texto em maiúsculas, sem acentos e só com caracteres aceitos pelo padrão. */
function plain(text: string, max: number) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^A-Za-z0-9 .,-]/g, "")
    .trim()
    .toUpperCase()
    .slice(0, max)
    .trim();
}

export function pixPayload({
  key,
  name,
  city = "BRASIL",
  cents,
  txid = "***",
  description,
}: {
  key: string;
  name: string;
  city?: string;
  cents?: number;
  txid?: string;
  description?: string;
}): string {
  const normalized = normalizePixKey(key);
  if (!normalized) throw new RangeError("Chave Pix inválida.");
  const account =
    field("00", "br.gov.bcb.pix") +
    field("01", normalized.key) +
    (description ? field("02", plain(description, 40)) : "");
  const body =
    field("00", "01") +
    field("26", account) +
    field("52", "0000") +
    field("53", "986") +
    (cents ? field("54", (cents / 100).toFixed(2)) : "") +
    field("58", "BR") +
    field("59", plain(name, 25) || "RECEBEDOR") +
    field("60", plain(city, 15) || "BRASIL") +
    field("62", field("05", txid)) +
    "6304";
  return body + crc16(body);
}
