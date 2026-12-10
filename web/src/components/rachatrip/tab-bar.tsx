"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useRachaTrip } from "./provider";
import { sections, type SectionKey } from "./sections";

/**
 * Barra de abas flutuante do iOS 26: cápsula de vidro com as quatro seções
 * e, separado dela, o botão de ação principal tingido com a cor da marca.
 */
export function TabBar({ current }: { current: SectionKey }) {
  const { openEditor } = useRachaTrip();
  const index = sections.findIndex((section) => section.key === current);
  const addPerson = current === "people";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 lg:hidden print:hidden">
      <div className="scroll-edge-bottom absolute inset-x-0 bottom-0 h-28 -z-10" />
      <div className="mx-auto flex max-w-xl items-end gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <nav
          aria-label="Navegação da viagem"
          className="glass pointer-events-auto relative grid h-[3.875rem] flex-1 grid-cols-4 rounded-full p-1"
        >
          <span
            aria-hidden="true"
            className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-full bg-fill-3 transition-transform duration-500 [transition-timing-function:var(--spring)]"
            style={{ transform: `translateX(${index * 100}%)` }}
          />
          {sections.map((section) => {
            const active = section.key === current;
            const Icon = section.icon;
            return (
              <Link
                key={section.key}
                href={section.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "pressable relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] leading-[0.8125rem] font-semibold",
                  active ? "text-tint-text" : "text-label",
                )}
              >
                <Icon className="size-[1.375rem]" strokeWidth={active ? 2.3 : 1.9} aria-hidden="true" />
                {section.short}
              </Link>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={() => openEditor(addPerson ? { kind: "person" } : { kind: "expense" })}
          aria-label={addPerson ? "Adicionar participante" : "Nova despesa"}
          className="glass-tinted pressable pointer-events-auto grid size-[3.875rem] shrink-0 place-items-center rounded-full"
        >
          <Plus className="size-7" strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
