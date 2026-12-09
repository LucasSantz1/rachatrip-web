import { ArrowLeftRight, LayoutGrid, ReceiptText, UsersRound, type LucideIcon } from "lucide-react";

export type SectionKey = "overview" | "expenses" | "people" | "settlement";

export interface Section {
  key: SectionKey;
  href: string;
  /** Nome completo, usado na barra lateral e no título da página. */
  label: string;
  /** Rótulo de uma palavra para a barra de abas do celular. */
  short: string;
  icon: LucideIcon;
}

export const sections: Section[] = [
  { key: "overview", href: "/", label: "Visão geral", short: "Resumo", icon: LayoutGrid },
  { key: "expenses", href: "/despesas/", label: "Despesas", short: "Despesas", icon: ReceiptText },
  { key: "people", href: "/pessoas/", label: "Participantes", short: "Pessoas", icon: UsersRound },
  { key: "settlement", href: "/acertos/", label: "Acerto de contas", short: "Acertos", icon: ArrowLeftRight },
];

export function sectionFor(pathname: string | null): Section {
  const path = (pathname ?? "/").replace(/\/+$/, "") || "/";
  return sections.find((section) => (section.href.replace(/\/+$/, "") || "/") === path) ?? sections[0];
}
