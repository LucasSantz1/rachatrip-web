"use client";

import { Check, Copy, Share } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { shortNames } from "@/lib/format";
import type { Participant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { useRachaTrip } from "../provider";

export function useSheetState() {
  const { closeEditor } = useRachaTrip();
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string>();
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setTimeout(closeEditor, 260);
  };
  return { open, onOpenChange, error, setError, close: () => onOpenChange(false) };
}

/** Avatar de pessoa (o Avatar já desenha o cofrinho da caixinha). */
export function PersonMark({ person, size = "sm" }: { person: Participant; size?: "xs" | "sm" | "md" | "lg" }) {
  return <Avatar person={person} size={size} />;
}

/** Escolha de uma pessoa em fichas com avatar (radio). */
export function PersonChoice({
  label,
  people,
  value,
  onChange,
  disabled,
  name,
}: {
  label: string;
  people: Participant[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  name: string;
}) {
  const { trip } = useRachaTrip();
  const names = shortNames(trip.participants);
  return (
    <div role="radiogroup" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:flex-wrap sm:px-0">
      {people.map((person) => (
        <label
          key={person.id}
          className={cn(
            "pressable surface flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full pr-3.5 pl-1.5 text-subhead font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tint",
            value === person.id && "bg-tint-soft text-tint-text shadow-[0_0_0_2px_var(--tint)]",
            disabled && "pointer-events-none opacity-60",
          )}
        >
          <input
            type="radio"
            name={name}
            value={person.id}
            checked={value === person.id}
            onChange={() => onChange(person.id)}
            disabled={disabled}
            className="sr-only"
          />
          <PersonMark person={person} />
          {names.get(person.id)}
        </label>
      ))}
    </div>
  );
}

export async function copyText(text: string, message = "Copiado.") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    window.prompt("Copie o texto:", text);
  }
}

export function CopyButton({ text, label = "Copiar", message, className }: { text: string; label?: string; message?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className={className}
      onClick={async () => {
        await copyText(text, message);
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}
    >
      {done ? <Check /> : <Copy />}
      {done ? "Copiado" : label}
    </Button>
  );
}

export function ShareButton({ title, text, url, label = "Compartilhar" }: { title: string; text: string; url?: string; label?: string }) {
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  if (!canShare) return null;
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={() => navigator.share({ title, text, url }).catch(() => undefined)}
    >
      <Share />
      {label}
    </Button>
  );
}

/** Linha de lista agrupada simples. */
export function InfoRow({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-12 items-center justify-between gap-3 px-4 py-2", className)}>
      <span className="text-subhead text-label-2">{label}</span>
      <span className="min-w-0 text-right text-subhead font-semibold">{children}</span>
    </div>
  );
}

export const groupBodyClass =
  "surface overflow-hidden rounded-2xl [&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:right-0 [&>*+*]:before:left-4 [&>*+*]:before:h-px [&>*+*]:before:scale-y-50 [&>*+*]:before:bg-separator";
