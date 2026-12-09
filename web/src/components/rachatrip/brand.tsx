import { Plane } from "lucide-react";
import { cn } from "@/lib/utils";

/** Ícone do app: o avião branco sobre o verde da marca, em quadrado arredondado. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-[28%] text-white",
        "bg-[linear-gradient(160deg,#2fb36f,#127a4b_70%)] shadow-[inset_0_1px_0_rgb(255_255_255/0.35),inset_0_-1px_0_rgb(0_0_0/0.15),0_4px_12px_rgb(18_122_75/0.3)]",
        className,
      )}
    >
      <Plane className="size-[55%]" strokeWidth={2.1} />
    </span>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("text-title3 font-bold tracking-[-0.03em]", className)}>
      Racha<span className="text-tint-text">Trip</span>
    </span>
  );
}
