import { BedDouble, CarFront, ShoppingBag, Tag, Tickets, Utensils, type LucideIcon } from "lucide-react";
import { categories, type CategoryInfo } from "@/lib/demo";
import type { CategoryKey } from "@/lib/types";
import { cn } from "@/lib/utils";

export const categoryIcons: Record<CategoryKey, LucideIcon> = {
  lodging: BedDouble,
  food: Utensils,
  transport: CarFront,
  activity: Tickets,
  shopping: ShoppingBag,
  other: Tag,
};

/** Cor de sistema de cada tom (variável CSS). */
export const toneColor: Record<CategoryInfo["tone"], string> = {
  indigo: "var(--sys-indigo)",
  orange: "var(--sys-orange)",
  blue: "var(--sys-blue)",
  teal: "var(--sys-teal)",
  pink: "var(--sys-pink)",
  gray: "var(--sys-gray)",
};

export const categoryColor = (key: CategoryKey) => toneColor[categories[key].tone];

const sizes = {
  sm: { box: "size-7 rounded-[0.5rem]", icon: 15 },
  md: { box: "size-9 rounded-[0.625rem]", icon: 18 },
  lg: { box: "size-11 rounded-[0.8rem]", icon: 22 },
} as const;

/** Ícone em quadrado colorido, como nos Ajustes do iOS. */
export function CategoryIcon({
  category,
  size = "md",
  className,
}: {
  category: CategoryKey;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const Icon = categoryIcons[category];
  const color = categoryColor(category);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid shrink-0 place-items-center text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.28),inset_0_-1px_0_rgb(0_0_0/0.1)]",
        sizes[size].box,
        className,
      )}
      style={{ backgroundImage: `linear-gradient(180deg, color-mix(in srgb, ${color} 82%, white), ${color})` }}
    >
      <Icon size={sizes[size].icon} strokeWidth={2.25} />
    </span>
  );
}
