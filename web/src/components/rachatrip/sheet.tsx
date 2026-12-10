"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { useWideSheet } from "./hooks";

/**
 * Formulário em folha: diálogo centralizado em telas largas (macOS / iPad)
 * e folha que sobe de baixo no celular, com os botões circulares do iOS 26
 * (fechar à esquerda, confirmar tingido à direita).
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  onSubmit,
  error,
  footerStart,
  children,
  readOnly = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel: string;
  onSubmit: () => void;
  error?: string;
  footerStart?: ReactNode;
  children: ReactNode;
  /** Só leitura: sem botão de salvar. */
  readOnly?: boolean;
}) {
  const wide = useWideSheet();
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!readOnly) onSubmit();
  };

  const Title = wide ? DialogTitle : DrawerTitle;
  const Description = wide ? DialogDescription : DrawerDescription;
  const Close = wide ? DialogClose : DrawerClose;

  const body = (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      {wide ? (
        <div className="px-6 pt-6 pb-4">
          <Title className="text-title2 font-bold">{title}</Title>
          {description ? <Description className="mt-1 text-subhead text-label-2">{description}</Description> : <Description className="sr-only">{title}</Description>}
        </div>
      ) : (
        <div className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center gap-2 px-4 pt-2 pb-3">
          <Close asChild>
            <Button type="button" variant="glass" size="icon" aria-label="Cancelar">
              <X className="size-5" />
            </Button>
          </Close>
          <div className="min-w-0 text-center">
            <Title className="truncate text-headline font-semibold">{title}</Title>
            {description ? (
              <Description className="text-footnote text-label-2">{description}</Description>
            ) : (
              <Description className="sr-only">{title}</Description>
            )}
          </div>
          {readOnly ? (
            <span />
          ) : (
            <Button type="submit" size="icon" aria-label={submitLabel}>
              <Check className="size-5" strokeWidth={2.8} />
            </Button>
          )}
        </div>
      )}

      <div className={cn("grid min-h-0 gap-6 overflow-y-auto overscroll-contain px-4 pb-6 sm:px-6", !wide && "pb-[calc(env(safe-area-inset-bottom)+1.5rem)]")}>
        {children}
        {error && (
          <p ref={errorRef} role="alert" className="rounded-xl bg-debit-soft px-4 py-3 text-subhead font-medium text-debit">
            {error}
          </p>
        )}
        {!wide && footerStart}
      </div>

      {wide && (
        <div className="flex items-center gap-2 border-t border-separator px-6 py-4">
          {footerStart}
          <div className="ml-auto flex gap-2">
            <Close asChild>
              <Button type="button" variant="secondary">
                {readOnly ? "Fechar" : "Cancelar"}
              </Button>
            </Close>
            {!readOnly && <Button type="submit">{submitLabel}</Button>}
          </div>
        </div>
      )}
    </form>
  );

  if (wide) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[calc(100dvh-3rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[40rem]">{body}</DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent className="max-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)]">{body}</DrawerContent>
    </Drawer>
  );
}

/** Rótulo de seção + grupo arredondado (formulários agrupados do iOS). */
export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const Label = htmlFor ? "label" : "div";
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="px-4 text-footnote font-semibold text-label-2">
        {label}
      </Label>
      {children}
      {hint && <p className="px-4 text-footnote text-label-2">{hint}</p>}
    </div>
  );
}

export const groupInputClass =
  "surface h-12 rounded-xl bg-elevated px-4 text-body focus-visible:bg-elevated [&::-webkit-date-and-time-value]:text-left";
