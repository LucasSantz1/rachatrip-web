import * as React from "react"
import { cn } from "@/lib/utils"

// Campo de texto no estilo das listas agrupadas: sem borda, fundo de
// preenchimento do sistema e anel de foco na cor de destaque.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-xl bg-fill-4 px-3.5 text-body text-label transition-[box-shadow,background-color] outline-none placeholder:text-label-3 disabled:pointer-events-none disabled:opacity-50",
        "focus-visible:bg-elevated focus-visible:shadow-[0_0_0_3px_var(--tint-soft),0_0_0_1px_var(--tint)] focus-visible:outline-none",
        "aria-invalid:shadow-[0_0_0_1px_var(--debit)]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
