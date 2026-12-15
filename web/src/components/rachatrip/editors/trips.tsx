"use client";

import { Check, Cloud, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { shortTripDates } from "@/lib/format";
import { selectTrip } from "@/lib/trip-actions";
import { cn } from "@/lib/utils";
import { AccountCard } from "../account-card";
import { useRachaTrip } from "../provider";
import { TripCover } from "../trip-cover";

const roleLabel = { owner: "Sua", admin: "Administrador", participant: "Participante" } as const;

/** Lista de viagens no celular (a barra lateral cumpre esse papel no computador). */
export function TripsSheet() {
  const { state, trip, apply, openEditor, closeEditor, savedLocally } = useRachaTrip();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const change = (next: boolean) => {
    setOpen(next);
    if (!next) setTimeout(closeEditor, 260);
  };
  return (
    <Drawer open={open} onOpenChange={change}>
      <DrawerContent>
        <div className="px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          <DrawerTitle className="px-1 text-title2 font-bold">Minhas viagens</DrawerTitle>
          <DrawerDescription className="mb-4 px-1 text-footnote text-label-2">
            {savedLocally ? "Funciona sem internet. As viagens compartilhadas sincronizam sozinhas." : "Armazenamento local indisponível"}
          </DrawerDescription>
          <ul className="-m-1 grid max-h-[48dvh] gap-2 overflow-y-auto p-1">
            {state.trips.map((item) => {
              const active = item.id === trip.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      apply({ state: selectTrip(state, item.id) });
                      router.push("/app/");
                      change(false);
                    }}
                    className={cn("pressable surface flex w-full items-center gap-3 rounded-2xl p-2 pr-4 text-left", active && "shadow-[0_0_0_2px_var(--tint)]")}
                  >
                    <TripCover trip={item} detail={false} className="h-14 w-20 shrink-0 rounded-xl" sizes="80px" />
                    <span className="grid min-w-0 flex-1">
                      <strong className="truncate text-body font-semibold">{item.name}</strong>
                      <span className="flex min-w-0 items-center gap-1 text-footnote text-label-2">
                        {item.sync && <Cloud className="size-3.5 shrink-0" aria-label="Compartilhada" />}
                        <span className="truncate">
                          {item.demo
                            ? "Demonstração"
                            : [item.sync && roleLabel[item.sync.role], item.destination, shortTripDates(item)].filter(Boolean).join(" · ") || "Sem datas"}
                        </span>
                      </span>
                    </span>
                    {active && <Check className="size-5 text-tint-text" strokeWidth={2.6} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <Button variant="soft" className="mt-4 w-full" onClick={() => openEditor({ kind: "trip" })}>
            <Plus strokeWidth={2.5} />
            Nova viagem
          </Button>
          <AccountCard className="mt-3" onOpen={() => openEditor({ kind: "account" })} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
