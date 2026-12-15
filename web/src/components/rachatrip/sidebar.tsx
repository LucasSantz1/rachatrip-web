"use client";

import { Check, Cloud, LockKeyhole, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { shortTripDates } from "@/lib/format";
import { selectTrip } from "@/lib/trip-actions";
import { cn } from "@/lib/utils";
import { useCloud } from "@/lib/cloud";
import { AccountCard } from "./account-card";
import { BrandMark, Wordmark } from "./brand";
import { useRachaTrip } from "./provider";
import { sections, type SectionKey } from "./sections";
import { TripCover } from "./trip-cover";

/** Barra lateral flutuante em Liquid Glass (macOS / iPadOS). */
export function Sidebar({ current }: { current: SectionKey }) {
  const { state, trip, apply, openEditor, savedLocally } = useRachaTrip();
  const cloud = useCloud();
  const router = useRouter();

  return (
    <aside
      aria-label="Menu do RachaTrip"
      className="glass glass-strong fixed top-3 bottom-3 left-3 z-40 hidden w-[17.25rem] flex-col rounded-[1.75rem] lg:flex print:hidden"
    >
      <Link href="/app/" className="pressable mx-3 mt-4 mb-5 flex items-center gap-2.5 self-start rounded-xl px-2 py-1" aria-label="RachaTrip, visão geral">
        <BrandMark />
        <Wordmark />
      </Link>

      <nav aria-label="Navegação da viagem" className="grid gap-0.5 px-3">
        {sections.map((section) => {
          const active = section.key === current;
          const Icon = section.icon;
          return (
            <Link
              key={section.key}
              href={section.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "pressable flex h-10 items-center gap-3 rounded-xl px-3 text-subhead font-medium text-label",
                active ? "bg-fill-3 font-semibold" : "hover:bg-fill-4",
              )}
            >
              <Icon className={cn("size-[1.15rem]", active ? "text-tint-text" : "text-label-2")} strokeWidth={2.1} />
              {section.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6 flex min-h-0 flex-1 flex-col px-3">
        <h2 className="px-3 pb-1.5 text-footnote font-semibold text-label-2">Minhas viagens</h2>
        <ul className="-mx-1 grid gap-0.5 overflow-y-auto px-1 pb-2 no-scrollbar">
          {state.trips.map((item) => {
            const active = item.id === trip.id;
            const dates = shortTripDates(item);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    apply({ state: selectTrip(state, item.id) });
                    router.push("/app/");
                  }}
                  className={cn(
                    "pressable flex w-full items-center gap-3 rounded-xl p-1.5 pr-2.5 text-left",
                    active ? "bg-fill-3" : "hover:bg-fill-4",
                  )}
                >
                  <TripCover trip={item} detail={false} className="size-10 shrink-0 rounded-[0.7rem] shadow-[0_0_0_0.5px_rgb(0_0_0/0.1)]" sizes="40px" />
                  <span className="grid min-w-0 flex-1">
                    <strong className="truncate text-subhead font-semibold">{item.name}</strong>
                    <span className="flex min-w-0 items-center gap-1 text-caption1 text-label-2">
                      {item.sync && <Cloud className="size-3 shrink-0" aria-label="Compartilhada" />}
                      <span className="truncate">{item.demo ? "Demonstração" : dates || `${item.participants.length} pessoas`}</span>
                    </span>
                  </span>
                  {active && <Check className="size-4 text-tint-text" strokeWidth={2.6} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => openEditor({ kind: "trip" })}
          className="pressable flex h-11 w-full items-center gap-3 rounded-xl px-1.5 text-subhead font-semibold text-tint-text hover:bg-fill-4"
        >
          <span className="grid size-10 place-items-center rounded-[0.7rem] bg-tint-soft">
            <Plus className="size-5" strokeWidth={2.4} />
          </span>
          Nova viagem
        </button>
      </div>

      {cloud.enabled && savedLocally ? (
        <AccountCard className="mx-3 mb-3 w-auto bg-transparent p-2 shadow-none hover:bg-fill-4" onOpen={() => openEditor({ kind: "account" })} />
      ) : (
        <p
          className={cn(
            "mx-3 mb-3 flex items-center gap-2 rounded-xl px-3 py-2.5 text-caption1",
            savedLocally ? "text-label-2" : "bg-debit-soft text-debit",
          )}
        >
          {savedLocally ? <LockKeyhole className="size-3.5" /> : <TriangleAlert className="size-3.5" />}
          {savedLocally ? "Dados salvos neste navegador" : "Armazenamento local indisponível"}
        </p>
      )}
    </aside>
  );
}
