"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** Consulta de mídia segura para o HTML estático (false no servidor). */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useWideSheet = () => useMediaQuery("(min-width: 768px)");

/** Verdadeiro quando a página já rolou além de `offset` pixels. */
export function useScrolled(offset = 48) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > offset);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [offset]);
  return scrolled;
}
