import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

// Botões no estilo da Apple: cápsulas de 44 px de altura mínima (alvo de
// toque do HIG), vidro na camada funcional e cor de destaque só no botão
// principal de cada contexto.
const buttonVariants = cva(
  "pressable inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-subhead font-semibold whitespace-nowrap outline-none select-none disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[1.15em]",
  {
    variants: {
      variant: {
        default: "glass-tinted hover:brightness-[1.06]",
        tinted: "bg-tint text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] hover:brightness-[1.06]",
        glass: "glass text-label hover:bg-[color-mix(in_srgb,var(--glass-bg)_70%,var(--fill))]",
        "glass-clear": "glass-clear hover:bg-white/22",
        secondary: "bg-fill-3 text-label hover:bg-fill-2",
        soft: "bg-tint-soft text-tint-text hover:bg-[color-mix(in_srgb,var(--tint-soft)_100%,var(--fill-4))]",
        plain: "text-tint-text hover:bg-tint-soft",
        destructive: "text-debit hover:bg-debit-soft",
        "destructive-filled": "bg-debit text-white hover:brightness-[1.06]",
        ghost: "text-label hover:bg-fill-3",
        link: "rounded-md px-0 text-tint-text underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-9 px-3.5 text-footnote",
        lg: "h-12 px-6 text-callout",
        icon: "size-11",
        "icon-sm": "size-9",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
