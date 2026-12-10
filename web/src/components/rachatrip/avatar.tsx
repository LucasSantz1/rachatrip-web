import { PiggyBank } from "lucide-react";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

// Monogramas em gradiente, como os contatos do iOS. A ordem das cores segue
// a versão original (verde, azul, laranja, roxo, rosa, azul-petróleo).
const gradients = [
  ["#3ad16a", "#0c9a58"],
  ["#5cb0ff", "#0a67f0"],
  ["#ffb43c", "#f2711c"],
  ["#c27bf5", "#8a3fd6"],
  ["#ff6b8b", "#de2a5c"],
  ["#4fd0ea", "#1592b4"],
] as const;

export const avatarColor = (color: number) => gradients[Math.abs(Number(color) || 0) % gradients.length];

const sizes = {
  xs: "size-6 text-[0.625rem]",
  sm: "size-8 text-caption1",
  md: "size-10 text-subhead",
  lg: "size-12 text-callout",
  xl: "size-16 text-title3",
} as const;

export function Avatar({
  person,
  size = "md",
  className,
  ring = false,
}: {
  person: { name: string; color: number; kind?: "person" | "fund" };
  size?: keyof typeof sizes;
  className?: string;
  ring?: boolean;
}) {
  const fund = person.kind === "fund";
  const [from, to] = fund ? ["#ffd76a", "#f5a623"] : avatarColor(person.color);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-grid shrink-0 place-items-center rounded-full font-semibold text-white select-none",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.35),inset_0_-1px_0_rgb(0_0_0/0.08)] [text-shadow:0_1px_1px_rgb(0_0_0/0.18)]",
        ring && "ring-2 ring-elevated",
        sizes[size],
        className,
      )}
      style={{ backgroundImage: `linear-gradient(160deg, ${from}, ${to})` }}
    >
      {fund ? <PiggyBank className="size-[55%]" strokeWidth={2.2} /> : initials(person.name)}
    </span>
  );
}

export function AvatarStack({
  people,
  max = 4,
  size = "sm",
  className,
}: {
  people: { id: string; name: string; color: number }[];
  max?: number;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className={cn("flex items-center", size === "xs" ? "-space-x-0.5" : "-space-x-2", className)} aria-hidden="true">
      {shown.map((person) => (
        <Avatar key={person.id} person={person} size={size} ring />
      ))}
      {rest > 0 && (
        <span className={cn("inline-grid place-items-center rounded-full bg-fill font-semibold text-label ring-2 ring-elevated", sizes[size])}>
          +{rest}
        </span>
      )}
    </span>
  );
}
