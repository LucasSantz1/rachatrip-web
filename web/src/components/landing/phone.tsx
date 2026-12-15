import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Moldura de iPhone para os prints reais do app (393 × 852, modo escuro).
 * As medidas usam a largura da própria moldura (cqw), então ela fica igual
 * em qualquer tamanho.
 */
export function Phone({
  src,
  alt,
  className,
  priority = false,
  sizes = "(min-width: 1024px) 20rem, 70vw",
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  return (
    <div className={cn("landing-phone @container relative aspect-[393/852]", className)}>
      <div className="absolute inset-[3.1%] overflow-hidden rounded-[11.5cqw] bg-black">
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          preload={priority}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          className="object-cover object-top"
        />
        <StatusBar />
        <span aria-hidden="true" className="absolute bottom-[1.1%] left-1/2 h-[0.55%] w-[36%] -translate-x-1/2 rounded-full bg-white/80" />
      </div>
    </div>
  );
}

function StatusBar() {
  return (
    <div aria-hidden="true" className="absolute inset-x-0 top-0 flex h-[6.4%] items-center justify-between px-[9%] text-[4.3cqw] font-semibold text-white">
      <span className="tracking-[-0.01em]">9:41</span>
      <span className="absolute top-[24%] left-1/2 h-[52%] w-[31%] -translate-x-1/2 rounded-full bg-black" />
      <span className="flex items-center gap-[1.4cqw]">
        <svg viewBox="0 0 18 12" className="h-[3cqw] w-auto fill-current">
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="10" y="3" width="3" height="9" rx="1" />
          <rect x="15" y="0" width="3" height="12" rx="1" />
        </svg>
        <svg viewBox="0 0 16 12" className="h-[3cqw] w-auto fill-current">
          <path d="M8 2.4c2.3 0 4.4.9 6 2.4l1.2-1.3A10.4 10.4 0 0 0 8 .6 10.4 10.4 0 0 0 .8 3.5L2 4.8a8.6 8.6 0 0 1 6-2.4Zm0 3.7c1.3 0 2.5.5 3.4 1.3l1.3-1.3A6.7 6.7 0 0 0 8 4.3a6.7 6.7 0 0 0-4.7 1.8l1.3 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.6c-.5 0-1 .2-1.3.6L8 11.6l1.3-1.3c-.3-.4-.8-.6-1.3-.6Z" />
        </svg>
        <svg viewBox="0 0 27 13" className="h-[3.1cqw] w-auto">
          <rect x="0.5" y="0.5" width="23" height="12" rx="3.6" fill="none" stroke="currentColor" opacity="0.4" />
          <rect x="2" y="2" width="17" height="9" rx="2.2" fill="currentColor" />
          <path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="currentColor" opacity="0.4" />
        </svg>
      </span>
    </div>
  );
}
