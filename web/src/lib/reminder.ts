// Lembrete do acerto pelo WhatsApp: "Oi Bruno, faltam R$ 38,61 para a Ana",
// já com o Pix copia e cola de quem recebe. Abre a conversa direto quando o
// celular de quem deve está cadastrado.
import { brl, firstName } from "./format.ts";
import { pixPayload } from "./pix.ts";
import type { Participant } from "./types.ts";

export function formatPhone(digits?: string) {
  if (!digits) return "";
  const match = /^(\d{2})(\d{4,5})(\d{4})$/.exec(digits);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : digits;
}

export function reminderText({ tripName, from, to, cents }: { tripName: string; from: Participant; to: Participant; cents: number }) {
  const lines = [`Oi ${firstName(from.name)}, faltam ${brl(cents)} para ${to.kind === "fund" ? "a caixinha" : firstName(to.name)} na viagem “${tripName}”.`];
  if (to.pixKey) {
    try {
      const payload = pixPayload({ key: to.pixKey, name: to.name, cents, description: tripName.slice(0, 40) });
      lines.push("", `Pix copia e cola de ${firstName(to.name)}:`, payload);
    } catch {
      lines.push("", `Chave Pix de ${firstName(to.name)}: ${to.pixKey}`);
    }
  }
  lines.push("", "Enviado pelo RachaTrip");
  return lines.join("\n");
}

/** wa.me com o número (55 + DDD + celular) ou, sem número, para escolher o contato. */
export function whatsappUrl(text: string, phone?: string) {
  const number = phone ? `55${phone}` : "";
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
