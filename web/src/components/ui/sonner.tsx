"use client"

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

// Avisos como cápsulas de vidro no topo da tela, à maneira das notificações
// do iOS. O tema segue o sistema (claro ou escuro).
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="system"
      position="top-center"
      offset={{ top: 14 }}
      mobileOffset={{ top: "calc(env(safe-area-inset-top) + 10px)" }}
      duration={3400}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-5 text-tint-text" />,
        info: <InfoIcon className="size-5" />,
        warning: <TriangleAlertIcon className="size-5" />,
        error: <OctagonXIcon className="size-5 text-debit" />,
        loading: <Loader2Icon className="size-5 animate-spin" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "glass glass-strong !justify-center !rounded-full !border-0 !px-5 !py-3.5 !text-subhead !font-semibold !text-label !gap-2.5",
        },
      }}
      style={
        {
          "--normal-bg": "transparent",
          "--normal-text": "var(--label)",
          "--normal-border": "transparent",
          "--border-radius": "999px",
          "--width": "min(22rem, calc(100vw - 2rem))",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
