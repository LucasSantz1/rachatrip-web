"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useCloud } from "@/lib/cloud";
import { cn } from "@/lib/utils";
import { Phone } from "./phone";

const SIGN_UP = "/conta/?modo=criar";
const SIGN_IN = "/conta/";
const APP = "/app/";

function useSignedIn() {
  const cloud = useCloud();
  return Boolean(cloud.user && !cloud.user.isAnonymous);
}

/** Botão principal: sem conta leva ao cadastro; com conta abre o app. */
export function StartLink({ size = "lg", className }: { size?: "sm" | "lg"; className?: string }) {
  const signedIn = useSignedIn();
  return (
    <Link
      href={signedIn ? APP : SIGN_UP}
      className={cn(
        "landing-cta inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap",
        size === "lg" ? "h-14 px-8 text-[1.0625rem]" : "h-9 px-4 text-[0.875rem]",
        className,
      )}
    >
      {signedIn ? "Abrir o RachaTrip" : "Começar o Racha"}
      {size === "lg" && <ArrowRight className="size-[1.15em]" strokeWidth={2.4} />}
    </Link>
  );
}

/** "Entrar" some para quem já está na conta. */
export function SignInLink({ className, children = "Entrar" }: { className?: string; children?: ReactNode }) {
  const signedIn = useSignedIn();
  if (signedIn) return null;
  return (
    <Link href={SIGN_IN} className={className}>
      {children}
    </Link>
  );
}

/**
 * O app instalado antes abria em "/": manda direto para /app/.
 * Liga as animações de entrada só com JavaScript (sem ele, tudo aparece).
 */
export function LandingEffects() {
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) {
      window.location.replace(APP);
      return;
    }
    const root = document.documentElement;
    root.dataset.motion = "on";
    return () => {
      delete root.dataset.motion;
    };
  }, []);
  return null;
}

/** Sobe e aparece quando entra na tela (uma vez). */
export function Reveal({ children, className, delay = 0, as: Tag = "div" }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "li" }) {
  const ref = useRef<HTMLDivElement & HTMLLIElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        node.dataset.shown = "";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <Tag ref={ref} data-reveal="" className={className} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </Tag>
  );
}

// ---------------------------------------------------------------------------
// O nó de dívidas: a viagem de exemplo (Florianópolis) tem 6 despesas que
// criam 11 dívidas entre 4 amigos. O acerto resolve tudo com 3 Pix para a Ana.
// ---------------------------------------------------------------------------

type Who = "ana" | "bruno" | "clara" | "diego";

const PEOPLE: Record<Who, { name: string; initials: string; x: number; y: number; from: string; to: string; label: "left" | "right" }> = {
  clara: { name: "Clara", initials: "CM", x: 150, y: 110, from: "#ffb340", to: "#f27a1a", label: "left" },
  bruno: { name: "Bruno", initials: "BL", x: 490, y: 110, from: "#5ab0ff", to: "#0a6cff", label: "right" },
  diego: { name: "Diego", initials: "DR", x: 150, y: 330, from: "#c58bf2", to: "#8e44d9", label: "left" },
  ana: { name: "Ana", initials: "AC", x: 490, y: 330, from: "#4fe08a", to: "#1aa152", label: "right" },
};

/** Quem devia a quem depois de cada despesa (quantas vezes). */
const DEBTS: [Who, Who, number][] = [
  ["bruno", "ana", 2],
  ["clara", "ana", 2],
  ["diego", "ana", 2],
  ["ana", "bruno", 1],
  ["clara", "bruno", 1],
  ["diego", "bruno", 2],
  ["ana", "clara", 1],
  ["bruno", "clara", 1],
  ["diego", "clara", 1],
  ["ana", "diego", 1],
  ["clara", "diego", 1],
];

const PIX: [Who, string][] = [
  ["clara", "R$ 203,69"],
  ["diego", "R$ 180,59"],
  ["bruno", "R$ 38,61"],
];

const RADIUS = 31;

/** Curva de A até B, dobrando para a direita de quem vai (ida e volta não se sobrepõem). */
function curve(from: Who, to: Who, bend: number) {
  const a = PEOPLE[from];
  const b = PEOPLE[to];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  const sx = a.x + ux * (RADIUS + 4);
  const sy = a.y + uy * (RADIUS + 4);
  const ex = b.x - ux * (RADIUS + 10);
  const ey = b.y - uy * (RADIUS + 10);
  const cx = (sx + ex) / 2 - uy * bend;
  const cy = (sy + ey) / 2 + ux * bend;
  // Ponto do meio da curva (t = 0,5), onde fica o valor do Pix.
  const mx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
  const my = 0.25 * sy + 0.5 * cy + 0.25 * ey;
  return { d: `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`, mx, my };
}

export function DebtKnot() {
  const [solved, setSolved] = useState(false);
  const touched = useRef(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || touched.current) return;
        observer.disconnect();
        timer = setTimeout(() => !touched.current && setSolved(true), 1100);
      },
      { threshold: 0.55 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  const choose = (value: boolean) => {
    touched.current = true;
    setSolved(value);
  };

  return (
    <div ref={ref} className="knot mx-auto w-full max-w-3xl" data-state={solved ? "solved" : "knot"}>
      <div role="group" aria-label="Antes ou depois do acerto" className="mx-auto mb-8 grid w-fit grid-cols-2 gap-1 rounded-full bg-white/[0.08] p-1">
        {[
          [false, "Antes"],
          [true, "Depois do acerto"],
        ].map(([value, label]) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={solved === value}
            onClick={() => choose(value as boolean)}
            className={cn(
              "h-10 rounded-full px-5 text-[0.9375rem] font-semibold transition-[background-color,color] duration-200",
              solved === value ? "bg-white text-black" : "text-white/70 hover:text-white",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <svg viewBox="0 0 640 440" className="h-auto w-full" role="img" aria-labelledby="knot-title knot-desc">
        <title id="knot-title">{solved ? "3 transferências resolvem tudo" : "11 dívidas entre 4 amigos"}</title>
        <desc id="knot-desc">
          {solved
            ? "Clara paga R$ 203,69 para Ana, Diego paga R$ 180,59 e Bruno paga R$ 38,61. Todo mundo fica quite."
            : "Cada despesa cria dívidas entre quem pagou e quem participou: são 11 dívidas cruzadas entre Ana, Bruno, Clara e Diego."}
        </desc>
        <defs>
          <marker id="knot-head-debt" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0 10 5 0 10z" fill="var(--knot-debt)" />
          </marker>
          <marker id="knot-head-pix" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0 0 10 5 0 10z" fill="var(--knot-pix)" />
          </marker>
          {Object.entries(PEOPLE).map(([key, person]) => (
            <linearGradient key={key} id={`knot-${key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={person.from} />
              <stop offset="1" stopColor={person.to} />
            </linearGradient>
          ))}
        </defs>

        <g fill="none" strokeLinecap="round">
          {DEBTS.map(([from, to, times], index) => (
            <path
              key={`${from}-${to}`}
              className="knot-debt"
              d={curve(from, to, 34).d}
              pathLength={1}
              strokeWidth={times > 1 ? 2.6 : 1.6}
              markerEnd="url(#knot-head-debt)"
              style={{ "--d": `${index * 45}ms` } as React.CSSProperties}
            />
          ))}
          {PIX.map(([from], index) => (
            <path
              key={from}
              className="knot-pix"
              d={curve(from, "ana", from === "clara" ? 0 : 18).d}
              pathLength={1}
              strokeWidth={5}
              markerEnd="url(#knot-head-pix)"
              style={{ "--d": `${450 + index * 220}ms` } as React.CSSProperties}
            />
          ))}
        </g>

        {PIX.map(([from, amount], index) => {
          const { mx, my } = curve(from, "ana", from === "clara" ? 0 : 18);
          return (
            <g key={amount} className="knot-amount" style={{ "--d": `${900 + index * 220}ms` } as React.CSSProperties} transform={`translate(${mx} ${my})`}>
              <rect x="-50" y="-17" width="100" height="34" rx="17" fill="#0b0b0c" stroke="var(--knot-pix)" strokeOpacity="0.45" />
              <text textAnchor="middle" dy="5.5" fill="#f5f5f7" fontSize="15.5" fontWeight="650">
                {amount}
              </text>
            </g>
          );
        })}

        {Object.entries(PEOPLE).map(([key, person]) => (
          <g key={key} className={cn("knot-person", key === "ana" && "knot-ana")} transform={`translate(${person.x} ${person.y})`}>
            {key === "ana" && <circle r={RADIUS + 9} className="knot-ring" fill="none" stroke="var(--knot-pix)" strokeWidth="2" />}
            <circle r={RADIUS} fill={`url(#knot-${key})`} />
            <text textAnchor="middle" dy="6" fill="#fff" fontSize="17" fontWeight="700">
              {person.initials}
            </text>
            <text
              x={person.label === "left" ? -(RADIUS + 14) : RADIUS + 14}
              textAnchor={person.label === "left" ? "end" : "start"}
              dy="6"
              fill="#f5f5f7"
              fontSize="18"
              fontWeight="600"
            >
              {person.name}
            </text>
          </g>
        ))}
      </svg>

      <p aria-live="polite" className="mt-6 text-center text-[1.0625rem] text-[var(--landing-gray)]">
        {solved ? (
          <>
            <strong className="font-semibold text-white">3 Pix e todo mundo fica quite.</strong> R$ 422,89 mudam de mãos, e só isso.
          </>
        ) : (
          <>
            <strong className="font-semibold text-white">11 dívidas cruzadas.</strong> É o que 6 despesas criam entre 4 amigos.
          </>
        )}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Como funciona: o celular fica parado e troca de tela a cada passo.
// ---------------------------------------------------------------------------

export interface Step {
  title: string;
  body: string;
  image: string;
  alt: string;
}

export function HowItWorks({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    for (const node of refs.current) if (node) observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
      <div className="sticky top-[calc(50vh-19.5rem)] hidden h-[39rem] lg:block" aria-hidden="true">
        <div className="relative mx-auto h-full w-fit">
          {steps.map((step, index) => (
            <Phone
              key={step.image}
              src={step.image}
              alt=""
              sizes="18rem"
              className={cn(
                "landing-step-phone w-[18rem]",
                index === 0 ? "relative" : "absolute inset-0",
                index === active ? "opacity-100" : "opacity-0",
              )}
            />
          ))}
        </div>
      </div>

      <ol className="grid gap-20 lg:gap-0">
        {steps.map((step, index) => (
          <li
            key={step.title}
            ref={(node) => {
              refs.current[index] = node;
            }}
            data-index={index}
            className="grid content-center gap-8 lg:min-h-[78vh]"
          >
            <div className={cn("transition-opacity duration-500 lg:opacity-30", index === active && "lg:opacity-100")}>
              <span className="text-[1.0625rem] font-semibold text-[var(--landing-green-text)]">Passo {index + 1}</span>
              <h3 className="mt-3 text-[clamp(2rem,4vw,3rem)] leading-[1.05] font-bold tracking-[-0.03em] text-balance text-white">{step.title}</h3>
              <p className="mt-4 max-w-md text-[1.1875rem] leading-snug text-pretty text-[var(--landing-gray)]">{step.body}</p>
            </div>
            <Phone src={step.image} alt={step.alt} sizes="16rem" className="mx-auto w-[16rem] lg:hidden" />
          </li>
        ))}
      </ol>
    </div>
  );
}
