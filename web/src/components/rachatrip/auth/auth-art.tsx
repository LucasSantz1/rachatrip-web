import { Check } from "lucide-react";

const PERKS = [
  "Um link para cada pessoa acompanhar a viagem, sem precisar de conta.",
  "Quem pagou, quem falta pagar e o Pix pronto, até sem internet.",
  "Grátis. Sem conta, o app continua funcionando neste aparelho.",
];

const TITLES = { entrar: "Sua viagem em qualquer celular.", criar: "Crie sua conta, de graça." };

/**
 * O lado do desenho na tela de conta, só em tela larga: dois celulares com a
 * mesma viagem, ligados por uma rota com o avião. Desenho em SVG no HTML, sem
 * imagem para baixar e sem dado de ninguém.
 */
export function AuthArt({ mode = "entrar" }: { mode?: keyof typeof TITLES }) {
  return (
    <section aria-labelledby="auth-art-title" className="hidden text-white lg:block">
      <svg viewBox="0 0 560 380" className="block w-full max-w-xl animate-rise" aria-hidden="true">
        <defs>
          <radialGradient id="auth-glow" cx="50%" cy="52%" r="55%">
            <stop offset="0%" stopColor="#ff9f0a" stopOpacity="0.22" />
            <stop offset="45%" stopColor="#2fb36f" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#0b1f17" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="280" cy="200" rx="280" ry="190" fill="url(#auth-glow)" />
        <Phone x={52} y={52} kind="list" />
        <Phone x={338} y={28} kind="pix" />
        <path d="M228 214 C 258 150, 304 140, 334 190" fill="none" stroke="#ff9f0a" strokeWidth="3" strokeDasharray="7 9" strokeLinecap="round" />
        <circle cx="281" cy="160" r="27" fill="#ff9f0a" />
        <path
          transform="translate(265.4 144.4) scale(1.3)"
          d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"
          fill="none"
          stroke="#0b1f17"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <h2 id="auth-art-title" className="mt-8 text-[2.6rem] leading-[1.05] font-bold tracking-[-0.03em] text-balance">
        {TITLES[mode]}
      </h2>
      <ul className="mt-6 space-y-3 text-callout text-white/85">
        {PERKS.map((perk) => (
          <li key={perk} className="flex items-start gap-3">
            <span aria-hidden="true" className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-[#2fb36f] text-[#0b1f17]">
              <Check className="size-4" strokeWidth={3} />
            </span>
            {perk}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Um celular com uma tela do RachaTrip em miniatura. */
function Phone({ x, y, kind }: { x: number; y: number; kind: "list" | "pix" }) {
  const avatars = ["#ff8d28", "#0a84ff", "#bf5af2"];
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="170" height="300" rx="26" fill="#13281f" stroke="#245140" strokeWidth="3" />
      <rect x="12" y="24" width="146" height="262" rx="14" fill="#0b1f17" />
      <rect x="65" y="10" width="40" height="6" rx="3" fill="#245140" />
      {kind === "list" ? (
        <>
          <rect x="24" y="40" width="122" height="54" rx="10" fill="#1d6b48" />
          <rect x="34" y="52" width="60" height="8" rx="4" fill="#bdf0d4" />
          <rect x="34" y="68" width="40" height="14" rx="7" fill="#ffffff" opacity="0.9" />
          {avatars.map((color, index) => (
            <g key={color} transform={`translate(24 ${108 + index * 40})`}>
              <rect width="122" height="32" rx="9" fill="#17352a" />
              <circle cx="16" cy="16" r="9" fill={color} />
              <rect x="32" y="10" width="46" height="6" rx="3" fill="#3f7a63" />
              <rect x="32" y="20" width="30" height="5" rx="2.5" fill="#2a5a47" />
              <rect x="88" y="11" width="26" height="9" rx="4.5" fill={index === 0 ? "#4bd78b" : "#ff6b6b"} />
            </g>
          ))}
          <rect x="24" y="236" width="122" height="34" rx="17" fill="#2fb36f" />
          <rect x="54" y="249" width="62" height="8" rx="4" fill="#0b1f17" opacity="0.7" />
        </>
      ) : (
        <>
          <rect x="24" y="40" width="70" height="9" rx="4.5" fill="#3f7a63" />
          <rect x="24" y="56" width="44" height="18" rx="9" fill="#ff9f0a" />
          <rect x="35" y="86" width="100" height="100" rx="12" fill="#ffffff" />
          {[0, 1, 2, 3, 4, 5].flatMap((row) =>
            [0, 1, 2, 3, 4, 5].map((col) =>
              (row * 7 + col * 3) % 4 === 0 || (row < 2 && col < 2) || (row < 2 && col > 3) || (row > 3 && col < 2) ? (
                <rect key={`${row}-${col}`} x={45 + col * 13.5} y={96 + row * 13.5} width="11" height="11" rx="2" fill="#0b1f17" />
              ) : null,
            ),
          )}
          <rect x="24" y="200" width="122" height="12" rx="6" fill="#2a5a47" />
          <rect x="24" y="220" width="90" height="8" rx="4" fill="#2a5a47" />
          <rect x="24" y="242" width="122" height="30" rx="15" fill="#2fb36f" />
        </>
      )}
    </g>
  );
}
