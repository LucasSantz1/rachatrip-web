const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const shortDate = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" });
const dayHeading = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const monthDay = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" });

export const brl = (cents: number) => money.format(cents / 100);

/** "+R$ 10,00", "−R$ 10,00" ou "R$ 0,00". */
export const signed = (cents: number) =>
  cents === 0 ? brl(0) : `${cents > 0 ? "+" : "−"}${brl(Math.abs(cents))}`;

/** Valor para o campo de edição: 1234,50. */
export const decimalInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

const dateObject = (date: string) => new Date(`${date}T12:00:00Z`);

export const eventDate = (date: string) => shortDate.format(dateObject(date)).replace(".", "");

export function dayTitle(date: string) {
  const text = dayHeading.format(dateObject(date));
  return text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);
}

export function tripDates(item: { startDate?: string; endDate?: string }) {
  const { startDate, endDate } = item;
  if (!startDate && !endDate) return "";
  if (startDate && endDate && startDate.slice(0, 7) === endDate.slice(0, 7) && startDate !== endDate) {
    return `${Number(startDate.slice(-2))} a ${longDate.format(dateObject(endDate))}`;
  }
  if (startDate && endDate && startDate !== endDate) {
    return `${longDate.format(dateObject(startDate))} a ${longDate.format(dateObject(endDate))}`;
  }
  return longDate.format(dateObject((startDate || endDate)!));
}

/** "14 – 17 de nov." para cartões compactos. */
export function shortTripDates(item: { startDate?: string; endDate?: string }) {
  const { startDate, endDate } = item;
  if (!startDate && !endDate) return "";
  if (!startDate || !endDate || startDate === endDate) return monthDay.format(dateObject((startDate || endDate)!)).replace(".", "");
  const sameMonth = startDate.slice(0, 7) === endDate.slice(0, 7);
  const end = monthDay.format(dateObject(endDate)).replace(".", "");
  const start = sameMonth ? String(Number(startDate.slice(-2))) : monthDay.format(dateObject(startDate)).replace(".", "");
  return `${start} – ${end}`;
}

export function tripLengthInDays(item: { startDate?: string; endDate?: string }) {
  if (!item.startDate || !item.endDate) return 0;
  const days = Math.round((dateObject(item.endDate).getTime() - dateObject(item.startDate).getTime()) / 86_400_000) + 1;
  return days > 0 ? days : 0;
}

export function localToday() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export const plural = (count: number, one: string, many = one + "s") => `${count} ${count === 1 ? one : many}`;

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0] ?? "")
    .join("")
    .toLocaleUpperCase("pt-BR");
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * Nomes curtos para listas e diagramas: o primeiro nome, ou mais palavras
 * quando duas pessoas da viagem têm o mesmo primeiro nome.
 */
export function shortNames(people: readonly { id: string; name: string }[]) {
  const words = new Map(people.map((person) => [person.id, person.name.trim().split(/\s+/)]));
  const result = new Map<string, string>();
  for (const person of people) {
    const own = words.get(person.id)!;
    let size = 1;
    while (
      size < own.length &&
      people.some((other) => other.id !== person.id && words.get(other.id)!.slice(0, size).join(" ").toLocaleLowerCase("pt-BR") === own.slice(0, size).join(" ").toLocaleLowerCase("pt-BR"))
    ) {
      size++;
    }
    result.set(person.id, own.slice(0, size).join(" "));
  }
  return result;
}

/** Remove acentos e caixa para buscas. */
export const searchable = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
