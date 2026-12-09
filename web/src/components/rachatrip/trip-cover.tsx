"use client";

import Image from "next/image";
import type { Trip } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TripArt } from "./trip-art";

/** Foto da demonstração ou cartão-postal ilustrado da viagem. */
export function TripCover({
  trip,
  className,
  detail = true,
  priority = false,
  eager = priority,
  sizes = "100vw",
}: {
  trip: Pick<Trip, "id" | "name" | "destination" | "demo">;
  className?: string;
  detail?: boolean;
  /** Pré-carrega a imagem (capa principal). */
  priority?: boolean;
  /** Carrega sem esperar a rolagem. */
  eager?: boolean;
  sizes?: string;
}) {
  if (trip.demo) {
    return (
      <span className={cn("relative block overflow-hidden", className)}>
        <Image
          src="/assets/floripa.webp"
          alt=""
          fill
          preload={priority}
          loading={eager ? "eager" : "lazy"}
          sizes={sizes}
          className="object-cover object-[center_55%]"
        />
      </span>
    );
  }
  return (
    <span className={cn("relative block overflow-hidden", className)}>
      <TripArt trip={trip} detail={detail} />
    </span>
  );
}
