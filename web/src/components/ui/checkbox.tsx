"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { CheckIcon } from "lucide-react"
import { Checkbox as CheckboxPrimitive } from "radix-ui"

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer grid size-[1.375rem] shrink-0 place-items-center rounded-full border-[1.5px] border-label-3 transition-[background-color,border-color,transform] duration-300 outline-none focus-visible:ring-[3px] focus-visible:ring-tint-soft disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-tint data-[state=checked]:bg-tint data-[state=checked]:text-white",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current animate-pop"
      >
        <CheckIcon className="size-3.5" strokeWidth={3.2} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
