import {
  ArrowLeftRight,
  BadgeCheck,
  CheckCircle2,
  CloudOff,
  KeyRound,
  LockKeyhole,
  MessageCircle,
  QrCode,
  ReceiptText,
  ScanText,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { GOOGLE_AUTH as googleEnabled } from "@/lib/site";
import { BrandMark } from "../rachatrip/brand";
import { DebtKnot, LandingEffects, Reveal, SignInLink, StartLink } from "./landing-client";
import { Phone } from "./phone";

const STEPS = [
  {
    title: "Crie a viagem e chame a turma.",
    body: "Cada pessoa recebe um link só dela. Entra com a conta e já cai na viagem, vendo a própria parte.",
    image: "/landing/app-pessoas.webp",
    alt: "Tela de participantes da viagem para Florianópolis, com Ana, Bruno, Clara e Diego.",
  },
  {
    title: "Cada um lança o que pagou.",
    body: "Pousada, gasolina, jantar. Divida por igual, por valor, por porcentagem ou por peso, de qualquer celular.",
    image: "/landing/app-despesas.webp",
    alt: "Lista de despesas da viagem: pousada, combustível, jantar, passeio de barco e mercado.",
  },
  {
    title: "Feche a conta sem planilha.",
    body: "O RachaTrip mostra quem paga quem, com o Pix pronto e um lembrete para mandar no WhatsApp.",
    image: "/landing/app-acertos.webp",
    alt: "Tela de acerto de contas mostrando que 3 transferências zeram a viagem.",
  },
];

const PIX_FACTS = [
  { icon: QrCode, text: "QR Code e copia e cola" },
  { icon: BadgeCheck, text: "Valor e nome de quem recebe já preenchidos" },
  { icon: ReceiptText, text: "Quem recebeu confirma, com comprovante" },
];

const SECURITY = [
  {
    icon: KeyRound,
    title: "Pix e celular criptografados.",
    body: "Ficam cifrados no banco de dados. Só aparecem para quem está na mesma viagem.",
  },
  {
    icon: UsersRound,
    title: "Cada um vê só a sua viagem.",
    body: "As regras de acesso ficam no próprio banco, não só no app. Sem conta, nada abre.",
  },
  {
    icon: ShieldCheck,
    title: "Login protegido.",
    body: `Senha com letras e números, limite de tentativas${googleEnabled ? " e entrada com o Google" : " e confirmação por e-mail"}.`,
  },
];

/** Gastos que rolam na faixa verde. */
const EXPENSES = ["Pousada", "Gasolina", "Jantar na Lagoa", "Passeio de barco", "Mercado", "Pedágio", "Ingressos", "Aluguel do carro", "Churrasco", "Uber da volta"];

const AVATARS = [
  { initials: "AC", from: "#4fe08a", to: "#1aa152" },
  { initials: "BL", from: "#5ab0ff", to: "#0a6cff" },
  { initials: "CM", from: "#ffb340", to: "#f27a1a" },
  { initials: "DR", from: "#c58bf2", to: "#8e44d9" },
];

export function Landing() {
  return (
    <div className="landing min-h-dvh overflow-x-clip">
      <LandingEffects />
      <LocalNav />
      <main id="conteudo" tabIndex={-1} className="outline-none">
        <Hero />
        <Ticker />
        <Knot />
        <HowItWorks />
        <Features />
        <Security />
        <FinalCall />
      </main>
      <Footer />
    </div>
  );
}

function LocalNav() {
  return (
    <header className="landing-nav sticky top-0 z-50">
      <nav aria-label="Principal" className="mx-auto flex h-14 max-w-[88rem] items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="RachaTrip, início">
          <BrandMark className="size-8" />
          <span className="text-[1.1875rem] font-bold tracking-[-0.03em] text-white">RachaTrip</span>
        </Link>
        <ul className="ml-8 hidden items-center gap-7 text-[0.875rem] text-white/75 md:flex">
          {[
            ["#acerto", "O acerto"],
            ["#como-funciona", "Como funciona"],
            ["#recursos", "Recursos"],
            ["#seguranca", "Segurança"],
          ].map(([href, label]) => (
            <li key={href}>
              <a href={href} className="transition-colors hover:text-white">
                {label}
              </a>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-4">
          <SignInLink className="text-[0.875rem] font-medium text-white/80 transition-colors hover:text-white max-[379px]:hidden">Entrar</SignInLink>
          <StartLink size="sm" />
        </div>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section aria-labelledby="hero-titulo" className="landing-hero relative overflow-hidden">
      <div aria-hidden="true" className="landing-grid absolute inset-0" />
      <div className="relative mx-auto grid max-w-[88rem] items-center gap-14 px-6 pt-14 pb-20 sm:px-8 sm:pt-20 lg:min-h-[calc(100svh-3.5rem)] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-8 lg:py-16">
        <div>
          <p className="landing-rise inline-flex items-center gap-2 rounded-full bg-white/[0.07] py-1.5 pr-4 pl-2 text-[0.875rem] font-medium text-white/85 ring-1 ring-white/10">
            <span className="grid size-6 place-items-center rounded-full bg-[var(--landing-green)] text-[#03210f]">
              <ArrowLeftRight className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
            </span>
            Divida a viagem, não a amizade
          </p>
          <h1 id="hero-titulo" className="landing-rise landing-display mt-7" style={{ animationDelay: "90ms" }}>
            <span className="block text-balance">A viagem é de todos.</span>{" "}
            <span className="landing-gradient-text block text-balance">A conta também.</span>
          </h1>
          <p className="landing-rise landing-lead mt-8 max-w-xl" style={{ animationDelay: "200ms" }}>
            Lance os gastos de qualquer celular, veja na hora quem deve para quem e acerte tudo no Pix. Funciona até sem internet.
          </p>
          <div className="landing-rise mt-10 flex flex-wrap items-center gap-4" style={{ animationDelay: "300ms" }}>
            <StartLink />
            <a
              href="#como-funciona"
              className="inline-flex h-14 items-center rounded-full px-7 text-[1.0625rem] font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/[0.06]"
            >
              Ver como funciona
            </a>
          </div>
          <p className="landing-rise mt-5 text-[0.875rem] text-[var(--landing-gray-2)]" style={{ animationDelay: "360ms" }}>
            Grátis. Crie a conta com e-mail{googleEnabled ? " ou com o Google" : ""} e comece em um minuto.
          </p>
        </div>

        <HeroDevices />
      </div>
    </section>
  );
}

/** Dois celulares com o app de verdade e cartões com o que acontece nele. */
function HeroDevices() {
  return (
    <div className="landing-devices relative mx-auto h-[33rem] w-full max-w-[34rem] sm:h-[40rem] lg:h-[44rem]">
      <div aria-hidden="true" className="landing-glow absolute top-[12%] left-[8%] h-[80%] w-[84%]" />
      <Phone
        src="/landing/app-acertos.webp"
        alt="Acerto de contas no RachaTrip: 3 transferências zeram a viagem."
        sizes="(min-width: 1024px) 17rem, 50vw"
        className="landing-device-back absolute top-[8%] right-[2%] w-[min(50vw,17rem)]"
      />
      <Phone
        src="/landing/app-resumo.webp"
        alt="Resumo da viagem para Florianópolis no RachaTrip: R$ 1.468,40 no total, 4 participantes, 6 despesas e 3 transferências para zerar as contas."
        sizes="(min-width: 1024px) 19.5rem, 58vw"
        priority
        className="landing-device-front absolute top-[3%] left-[6%] w-[min(58vw,19.5rem)]"
      />

      <div className="landing-float landing-float-a absolute top-[16%] -left-2 sm:-left-8" style={{ animationDelay: "900ms" }}>
        <div className="landing-chip flex items-center gap-3 py-3 pr-5 pl-3">
          <CheckCircle2 className="size-9 shrink-0 text-[var(--landing-green)]" strokeWidth={2} aria-hidden="true" />
          <span className="grid leading-tight">
            <span className="text-[0.9375rem] font-semibold text-white">Pagamento confirmado</span>
            <span className="text-[0.8125rem] text-white/60">Bruno → Ana · R$ 38,61</span>
          </span>
        </div>
      </div>

      <div className="landing-float landing-float-b absolute right-0 bottom-[30%] sm:-right-4" style={{ animationDelay: "1100ms" }}>
        <div className="landing-chip flex items-center gap-3 py-2.5 pr-4 pl-2.5">
          <span className="flex -space-x-2" aria-hidden="true">
            {AVATARS.map((avatar) => (
              <span
                key={avatar.initials}
                className="grid size-8 place-items-center rounded-full text-[0.6875rem] font-bold text-white ring-2 ring-[#1a1a1c]"
                style={{ background: `linear-gradient(${avatar.from}, ${avatar.to})` }}
              >
                {avatar.initials}
              </span>
            ))}
          </span>
          <span className="text-[0.875rem] font-semibold text-white">4 amigos · 6 despesas</span>
        </div>
      </div>

      <div className="landing-float landing-float-c absolute bottom-[12%] left-[2%] sm:left-[-1rem]" style={{ animationDelay: "1300ms" }}>
        <div className="landing-chip landing-chip-green flex items-center gap-2.5 px-4 py-2.5">
          <ArrowLeftRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
          <span className="text-[0.9375rem] font-bold">3 Pix zeram a viagem</span>
        </div>
      </div>
    </div>
  );
}

/** Faixa verde inclinada com os gastos de uma viagem rolando. */
function Ticker() {
  const items = [...EXPENSES, ...EXPENSES];
  return (
    <div className="landing-ticker relative z-10 -my-2 py-6" aria-hidden="true">
      <div className="landing-ticker-band">
        <div className="landing-ticker-track">
          {items.map((item, index) => (
            <span key={`${item}-${index}`} className="flex items-center gap-7 pr-7">
              {item}
              <svg viewBox="0 0 24 24" className="size-5 fill-current opacity-60">
                <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5Z" />
              </svg>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Knot() {
  return (
    <section id="acerto" aria-labelledby="acerto-titulo" className="landing-section px-6 py-28 sm:px-8 sm:py-36">
      <Reveal className="mx-auto max-w-7xl">
        <DebtKnot>
          <p className="landing-eyebrow">Acerto de contas</p>
          <h2 id="acerto-titulo" className="landing-h2 mt-3">
            Onze dívidas.
            <br />
            Três Pix.
          </h2>
          <p className="landing-lead mt-6 max-w-lg">
            <strong className="font-semibold text-white">O RachaTrip faz a conta por você.</strong> Ele cruza quem pagou o quê e chega no menor
            número de transferências para todo mundo ficar quite.
          </p>
        </DebtKnot>
      </Reveal>
    </section>
  );
}

/** Painel verde quase de ponta a ponta, com os três passos em colunas. */
function HowItWorks() {
  return (
    <section id="como-funciona" aria-labelledby="como-titulo" className="landing-section px-3 sm:px-5">
      <div className="landing-green-panel relative overflow-hidden rounded-[2rem] px-6 pt-16 sm:rounded-[2.75rem] sm:px-12 sm:pt-24 lg:px-16">
        <div className="relative mx-auto max-w-7xl">
          <Reveal className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-end lg:gap-16">
            <div>
              <p className="landing-mono text-[0.8125rem] font-semibold tracking-[0.14em] text-black/60 uppercase">Como funciona</p>
              <h2 id="como-titulo" className="landing-h2 mt-4 !text-[#04140a]">
                Três passos.
                <br />
                Nenhuma planilha.
              </h2>
            </div>
            <div className="lg:pb-2">
              <p className="max-w-md text-[1.1875rem] leading-snug text-pretty text-black/70">
                Do primeiro gasto ao último Pix, o grupo inteiro acompanha pelo celular. Ninguém precisa ser o tesoureiro da viagem.
              </p>
              <StartLink tone="dark" className="mt-7" />
            </div>
          </Reveal>

          <ol className="mt-16 grid gap-12 sm:mt-20 md:grid-cols-3 md:gap-8">
            {STEPS.map((step, index) => (
              <Reveal as="li" key={step.title} delay={index * 110} className="flex flex-col">
                <div className="border-t border-black/25 pt-5">
                  <span className="landing-mono text-[0.8125rem] font-semibold text-black/55">0{index + 1}</span>
                  <h3 className="mt-2 text-[1.5rem] leading-tight font-bold tracking-[-0.025em] text-balance text-[#04140a]">{step.title}</h3>
                  <p className="mt-2 max-w-sm text-[1.0625rem] leading-snug text-pretty text-black/70">{step.body}</p>
                </div>
                <div className="landing-step-crop mt-10 self-center md:mt-12 md:-mb-[38%]">
                  <Phone src={step.image} alt={step.alt} sizes="(min-width: 768px) 17rem, 70vw" className="landing-step-phone w-[min(70vw,17rem)]" />
                </div>
              </Reveal>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="recursos" aria-labelledby="recursos-titulo" className="landing-section px-4 py-28 sm:px-8 sm:py-36">
      <div className="mx-auto max-w-7xl">
        <Reveal className="grid gap-6 px-2 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-end lg:gap-16">
          <div>
            <p className="landing-eyebrow">Recursos</p>
            <h2 id="recursos-titulo" className="landing-h2 mt-3">
              Feito para a viagem
              <br />
              como ela é.
            </h2>
          </div>
          <p className="landing-lead max-w-md lg:pb-3">Sem sinal na trilha, conta em euro, criança que paga meia. O RachaTrip foi pensado para o que acontece de verdade.</p>
        </Reveal>

        <ul className="mt-14 grid gap-4 sm:mt-16 md:grid-cols-6">
          <Reveal as="li" className="landing-tile relative overflow-hidden md:col-span-4 md:row-span-2">
            <div className="relative z-10 p-8 sm:p-10 md:max-w-[19rem]">
              <h3 className="landing-h3">Pix pronto em cada transferência.</h3>
              <p className="landing-tile-text mt-3">É só abrir o app do banco e pagar. Sem pedir chave no grupo, sem digitar valor.</p>
              <ul className="mt-8 grid gap-4 text-[0.9375rem] text-white/90">
                {PIX_FACTS.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-start gap-3">
                    <Icon className="mt-0.5 size-5 shrink-0 text-[var(--landing-green-text)]" strokeWidth={2} aria-hidden="true" />
                    {text}
                  </li>
                ))}
              </ul>
            </div>
            <Phone
              src="/landing/app-pix.webp"
              alt="Tela de pagamento: Bruno paga R$ 38,61 para Ana com QR Code Pix e código copia e cola."
              sizes="(min-width: 768px) 19rem, 72vw"
              className="landing-tile-phone mx-auto -mb-[52%] w-[min(72vw,19rem)] md:absolute md:top-10 md:right-12 md:mb-0 md:w-[19rem]"
            />
          </Reveal>

          <Reveal as="li" delay={80} className="landing-tile p-8 md:col-span-2">
            <CloudOff className="landing-icon" strokeWidth={1.8} aria-hidden="true" />
            <h3 className="landing-h3 mt-6">Funciona sem internet.</h3>
            <p className="landing-tile-text mt-3">Lance na trilha, no avião ou na praia. Tudo sincroniza quando o sinal voltar.</p>
            <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/[0.07] px-3.5 py-1.5 text-[0.8125rem] font-medium text-white/85">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[#ff9f0a]" />
              Sem internet · 3 para enviar
            </p>
          </Reveal>

          <Reveal as="li" delay={120} className="landing-tile p-8 md:col-span-2">
            <MessageCircle className="landing-icon" strokeWidth={1.8} aria-hidden="true" />
            <h3 className="landing-h3 mt-6">Lembrete no WhatsApp.</h3>
            <p className="landing-tile-text mt-3">Um toque abre a conversa com a mensagem pronta e o Pix junto.</p>
            <div className="landing-bubble mt-6">
              Oi Bruno, faltam R$ 38,61 para Ana na viagem “Florianópolis”.
              <span className="mt-1 block text-[0.75rem] text-white/55">Enviado pelo RachaTrip</span>
            </div>
          </Reveal>

          <Reveal as="li" className="landing-tile p-8 md:col-span-2">
            <ScanText className="landing-icon" strokeWidth={1.8} aria-hidden="true" />
            <h3 className="landing-h3 mt-6">A nota vira despesa.</h3>
            <p className="landing-tile-text mt-3">Fotografe o cupom e o valor, a data e a categoria chegam preenchidos.</p>
            <div className="landing-receipt mt-6" aria-hidden="true">
              <span className="landing-receipt-line w-[70%]" />
              <span className="landing-receipt-line w-[45%]" />
              <span className="landing-receipt-line w-[58%]" />
              <span className="mt-2 flex justify-between text-[0.8125rem] font-semibold text-black/80">
                <span>TOTAL</span>
                <span>R$ 189,90</span>
              </span>
              <span className="landing-scan" />
            </div>
          </Reveal>

          <Reveal as="li" delay={80} className="landing-tile p-8 md:col-span-2">
            <h3 className="landing-h3">Orçamento que avisa.</h3>
            <p className="landing-tile-text mt-3">Defina um limite para a viagem ou por categoria. O app avisa aos 80% e quando passar.</p>
            <div className="mt-7">
              <div className="flex items-baseline justify-between text-[0.875rem]">
                <span className="font-semibold text-white">Alimentação</span>
                <span className="text-[var(--landing-gray)]">R$ 286,40 de R$ 350,00</span>
              </div>
              <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label="82% do orçamento de alimentação usado">
                <div className="landing-budget h-full w-[82%] rounded-full" />
              </div>
              <p className="mt-3 text-[0.8125rem] text-[#ffb340]">Alimentação já usou 82% do orçamento.</p>
            </div>
          </Reveal>

          <Reveal as="li" delay={120} className="landing-tile p-8 md:col-span-2">
            <h3 className="landing-h3">Divida do seu jeito.</h3>
            <p className="landing-tile-text mt-3">Criança paga menos, quem não bebeu não paga a cerveja.</p>
            <div className="mt-7 grid grid-cols-4 gap-1 rounded-xl bg-white/[0.07] p-1 text-center text-[0.875rem] font-semibold" aria-hidden="true">
              <span className="rounded-[0.6rem] bg-white/90 py-2 text-black">Igual</span>
              <span className="py-2 text-white/70">Valores</span>
              <span className="py-2 text-white/70">%</span>
              <span className="py-2 text-white/70">Pesos</span>
            </div>
            <p className="mt-4 text-[0.8125rem] text-[var(--landing-gray)]">E em qualquer moeda: o valor vira real com a cotação do dia.</p>
          </Reveal>
        </ul>
      </div>
    </section>
  );
}

function Security() {
  return (
    <section id="seguranca" aria-labelledby="seguranca-titulo" className="landing-section border-t border-white/[0.08] px-6 py-28 sm:px-8 sm:py-36">
      <div className="mx-auto grid max-w-7xl gap-16 lg:grid-cols-2 lg:gap-24">
        <Reveal className="lg:sticky lg:top-28 lg:self-start">
          <span className="landing-lock grid size-20 place-items-center rounded-[1.5rem]" aria-hidden="true">
            <LockKeyhole className="size-9 text-white" strokeWidth={1.7} />
          </span>
          <h2 id="seguranca-titulo" className="landing-h2 mt-8">
            O que é do grupo
            <br />
            fica no grupo.
          </h2>
          <p className="landing-lead mt-6 max-w-lg">
            <strong className="font-semibold text-white">Sua conta protege as suas viagens.</strong> Ninguém de fora vê os gastos, as chaves Pix ou o
            celular de quem está na viagem.
          </p>
          <Link href="/privacidade/" className="landing-link mt-8 inline-block text-[1.0625rem]">
            Leia a política de privacidade <span aria-hidden="true">›</span>
          </Link>
        </Reveal>
        <ul className="grid content-start">
          {SECURITY.map((item, index) => (
            <Reveal as="li" key={item.title} delay={index * 90} className="flex gap-6 border-t border-white/[0.12] py-10 first:border-t-0 first:pt-0 lg:first:pt-2">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/[0.06] ring-1 ring-white/10" aria-hidden="true">
                <item.icon className="size-7 text-[var(--landing-green-text)]" strokeWidth={1.8} />
              </span>
              <div>
                <h3 className="text-[1.5rem] leading-tight font-bold tracking-[-0.02em] text-white">{item.title}</h3>
                <p className="mt-2 max-w-md text-[1.0625rem] leading-snug text-pretty text-[var(--landing-gray)]">{item.body}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

function FinalCall() {
  return (
    <section aria-labelledby="final-titulo" className="landing-section px-3 sm:px-5">
      <div className="landing-final-panel relative overflow-hidden rounded-[2rem] px-6 pt-16 sm:rounded-[2.75rem] sm:px-12 sm:pt-24 lg:px-16">
        <div className="relative mx-auto grid max-w-7xl items-end gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <Reveal className="pb-4 lg:pb-24">
            <h2 id="final-titulo" className="landing-display">Bora rachar?</h2>
            <p className="landing-lead mt-6 max-w-lg !text-white/75">Crie sua conta grátis e monte a primeira viagem antes de o grupo decidir o destino.</p>
            <div className="mt-10 flex flex-wrap items-center gap-6">
              <StartLink />
              <SignInLink className="landing-link text-[1.0625rem]">
                Já tenho conta <span aria-hidden="true">›</span>
              </SignInLink>
            </div>
          </Reveal>
          <Reveal delay={150} className="flex justify-center lg:justify-end">
            <Phone
              src="/landing/app-resumo.webp"
              alt="Resumo da viagem no RachaTrip."
              sizes="(min-width: 1024px) 20rem, 70vw"
              className="landing-final-phone -mb-[40%] w-[min(70vw,20rem)]"
            />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="px-6 pt-16 pb-10 text-[0.875rem] text-[var(--landing-gray)] sm:px-8">
      <div className="mx-auto grid max-w-7xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="inline-flex items-center gap-2.5">
            <BrandMark className="size-8" />
            <span className="text-[1.125rem] font-bold tracking-[-0.03em] text-white">RachaTrip</span>
          </Link>
          <p className="mt-4 max-w-xs text-pretty">Divida a viagem, não a amizade. Grátis, no celular e até sem internet.</p>
        </div>
        <FooterLinks
          title="Produto"
          links={[
            ["#acerto", "O acerto"],
            ["#como-funciona", "Como funciona"],
            ["#recursos", "Recursos"],
            ["#seguranca", "Segurança"],
          ]}
        />
        <nav aria-label="Conta">
          <p className="font-semibold text-white">Conta</p>
          <ul className="mt-4 grid gap-3">
            <li>
              <Link href="/conta/?modo=criar" className="hover:text-white">
                Criar conta
              </Link>
            </li>
            <li>
              <SignInLink className="hover:text-white">Entrar</SignInLink>
            </li>
          </ul>
        </nav>
        <FooterLinks
          title="Legal"
          links={[
            ["/termos/", "Termos de uso"],
            ["/privacidade/", "Privacidade"],
          ]}
        />
      </div>
      <p className="mx-auto mt-14 max-w-7xl border-t border-white/[0.08] pt-6 text-[0.8125rem] text-[var(--landing-gray-2)]">
        © 2026 RachaTrip. Feito no Brasil para viajar em grupo.
      </p>
    </footer>
  );
}

function FooterLinks({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <nav aria-label={title}>
      <p className="font-semibold text-white">{title}</p>
      <ul className="mt-4 grid gap-3">
        {links.map(([href, label]) => (
          <li key={href}>
            {href.startsWith("#") ? (
              <a href={href} className="hover:text-white">
                {label}
              </a>
            ) : (
              <Link href={href} className="hover:text-white">
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
