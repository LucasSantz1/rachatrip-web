import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Seção de lista agrupada (inset grouped) com cabeçalho e rodapé opcionais. */
export function Group({
  title,
  action,
  footer,
  children,
  className,
  bodyClassName,
  id,
}: {
  title?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section className={cn("min-w-0", className)} aria-labelledby={title && id ? id : undefined}>
      {(title || action) && (
        <div className="mb-2 flex min-h-8 items-end justify-between gap-3 px-1">
          {title && (
            <h2 id={id} className="text-title3 font-bold">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      <div className={cn("surface overflow-hidden rounded-2xl", bodyClassName)}>{children}</div>
      {footer && <p className="mt-2 px-4 text-footnote text-label-2">{footer}</p>}
    </section>
  );
}

/** Linha de lista com separador recuado, como no iOS. */
export const rowClass =
  "relative flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left after:absolute after:right-0 after:bottom-0 after:left-[var(--inset,4rem)] after:h-px after:origin-bottom after:scale-y-50 after:bg-separator last:after:hidden";

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid justify-items-center gap-1.5 px-6 py-10 text-center", className)}>
      <span className="mb-2 grid size-16 place-items-center rounded-[1.4rem] bg-tint-soft text-tint-text">
        <Icon size={30} strokeWidth={1.9} aria-hidden="true" />
      </span>
      <strong className="text-headline">{title}</strong>
      {children && <p className="max-w-[28ch] text-subhead text-label-2 text-pretty">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function PageTitle({ kicker, title, children }: { kicker?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 px-1 pt-1 lg:mb-7">
      <div className="min-w-0">
        {kicker && <div className="mb-0.5 flex items-center gap-1.5 text-subhead font-semibold text-tint-text">{kicker}</div>}
        <h1 className="text-large-title font-bold lg:text-[2.5rem] lg:leading-[3rem]">{title}</h1>
      </div>
      {children}
    </header>
  );
}
