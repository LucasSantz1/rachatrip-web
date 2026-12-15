import { BadgeCheck, CloudOff, KeyRound, LockKeyhole, MessageCircle, QrCode, ReceiptText, ScanText, ShieldCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { GOOGLE_AUTH as googleEnabled } from "@/lib/site";
import { BrandMark } from "../rachatrip/brand";
import { DebtKnot, HowItWorks, LandingEffects, Reveal, SignInLink, StartLink, type Step } from "./landing-client";
import { Phone } from "./phone";

const STEPS: Step[] = [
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

export function Landing() {
  return (
    <div className="landing min-h-dvh">
      <LandingEffects />
      <LocalNav />
      <main id="conteudo" tabIndex={-1} className="outline-none">
        <Hero />
        <Knot />
        <Features />
        <section id="como-funciona" aria-labelledby="como-titulo" className="landing-section px-6 py-28 sm:py-36">
          <div className="mx-auto max-w-6xl">
            <Reveal className="mx-auto max-w-3xl text-center">
              <p className="landing-eyebrow">Como funciona</p>
              <h2 id="como-titulo" className="landing-h2 mt-3">
                Três passos.
                <br />
                Nenhuma planilha.
              </h2>
            </Reveal>
            <div className="mt-20 lg:mt-8">
              <HowItWorks steps={STEPS} />
            </div>
          </div>
        </section>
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
      <nav aria-label="Principal" className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="RachaTrip, início">
          <BrandMark className="size-8" />
          <span className="text-[1.1875rem] font-bold tracking-[-0.03em] text-white">RachaTrip</span>
        </Link>
        <ul className="ml-6 hidden items-center gap-7 text-[0.875rem] text-white/75 md:flex">
          <li>
            <a href="#acerto" className="transition-colors hover:text-white">
              O acerto
            </a>
          </li>
          <li>
            <a href="#recursos" className="transition-colors hover:text-white">
              Recursos
            </a>
          </li>
          <li>
            <a href="#como-funciona" className="transition-colors hover:text-white">
              Como funciona
            </a>
          </li>
          <li>
            <a href="#seguranca" className="transition-colors hover:text-white">
              Segurança
            </a>
          </li>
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
    <section aria-labelledby="hero-titulo" className="relative overflow-hidden pt-16 sm:pt-20">
      <div className="mx-auto max-w-6xl px-6 text-center">
        <p className="landing-rise landing-eyebrow" style={{ animationDelay: "60ms" }}>
          Divida a viagem, não a amizade
        </p>
        <h1 id="hero-titulo" className="landing-rise landing-h1 mt-4" style={{ animationDelay: "120ms" }}>
          A viagem é de todos.
          <br />
          A conta também.
        </h1>
        <p className="landing-rise landing-lead mx-auto mt-7 max-w-3xl" style={{ animationDelay: "220ms" }}>
          Lance os gastos de qualquer celular, veja na hora quem deve para quem e acerte tudo no Pix. Funciona até sem internet.
        </p>
        <div className="landing-rise mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-7" style={{ animationDelay: "320ms" }}>
          <StartLink />
          <a href="#como-funciona" className="landing-link text-[1.0625rem]">
            Ver como funciona <span aria-hidden="true">›</span>
          </a>
        </div>
        <p className="landing-rise mt-5 text-[0.875rem] text-balance text-[var(--landing-gray-2)]" style={{ animationDelay: "380ms" }}>
          Grátis. Crie a conta com e-mail{googleEnabled ? " ou com o Google" : ""} e comece em um minuto.
        </p>
      </div>

      <div className="landing-stage relative mx-auto mt-14 h-[34rem] max-w-5xl sm:mt-16 sm:h-[40rem]">
        <div aria-hidden="true" className="landing-glow absolute top-[18%] left-1/2 h-[70%] w-[70%] -translate-x-1/2" />
        <Phone
          src="/landing/app-despesas.webp"
          alt="Despesas da viagem no RachaTrip"
          sizes="(min-width: 640px) 17rem, 58vw"
          className="landing-phone-side landing-phone-left absolute top-[9%] left-1/2 w-[min(58vw,17rem)]"
        />
        <Phone
          src="/landing/app-acertos.webp"
          alt="Acerto de contas no RachaTrip"
          sizes="(min-width: 640px) 17rem, 58vw"
          className="landing-phone-side landing-phone-right absolute top-[9%] left-1/2 w-[min(58vw,17rem)]"
        />
        <Phone
          src="/landing/app-resumo.webp"
          alt="Resumo da viagem para Florianópolis no RachaTrip: R$ 1.468,40 no total, 4 participantes, 6 despesas e 3 transferências para zerar as contas."
          sizes="(min-width: 640px) 20rem, 68vw"
          priority
          className="landing-phone-center relative mx-auto w-[min(68vw,20rem)]"
        />
      </div>
    </section>
  );
}

function Knot() {
  return (
    <section id="acerto" aria-labelledby="acerto-titulo" className="landing-section px-6 py-28 sm:py-36">
      <Reveal className="mx-auto max-w-3xl text-center">
        <p className="landing-eyebrow">Acerto de contas</p>
        <h2 id="acerto-titulo" className="landing-h2 mt-3">
          Onze dívidas.
          <br />
          Três Pix.
        </h2>
        <p className="landing-lead mx-auto mt-6 max-w-2xl">
          <strong className="font-semibold text-white">O RachaTrip faz a conta por você.</strong> Ele cruza quem pagou o quê e chega no menor
          número de transferências para todo mundo ficar quite.
        </p>
      </Reveal>
      <Reveal className="mt-14" delay={120}>
        <DebtKnot />
      </Reveal>
      <p className="mt-10 text-center text-[0.8125rem] text-[var(--landing-gray-2)]">Viagem de exemplo: Florianópolis, 4 amigos, 6 despesas, R$ 1.468,40.</p>
    </section>
  );
}

function Features() {
  return (
    <section id="recursos" aria-labelledby="recursos-titulo" className="landing-section px-4 py-28 sm:px-6 sm:py-36">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto max-w-3xl px-2 text-center">
          <p className="landing-eyebrow">Recursos</p>
          <h2 id="recursos-titulo" className="landing-h2 mt-3">
            Feito para a viagem
            <br />
            como ela é.
          </h2>
        </Reveal>

        <ul className="mt-16 grid gap-4 sm:mt-20 md:grid-cols-6">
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
    <section id="seguranca" aria-labelledby="seguranca-titulo" className="landing-section px-6 py-28 sm:py-36">
      <div className="mx-auto max-w-5xl">
        <Reveal className="text-center">
          <span className="landing-lock mx-auto grid size-24 place-items-center rounded-[1.75rem]" aria-hidden="true">
            <LockKeyhole className="size-11 text-white" strokeWidth={1.7} />
          </span>
          <h2 id="seguranca-titulo" className="landing-h2 mt-8">
            O que é do grupo
            <br />
            fica no grupo.
          </h2>
          <p className="landing-lead mx-auto mt-6 max-w-2xl">
            <strong className="font-semibold text-white">Sua conta protege as suas viagens.</strong> Ninguém de fora vê os gastos, as chaves Pix ou
            o celular de quem está na viagem.
          </p>
        </Reveal>
        <ul className="mt-16 grid gap-12 sm:grid-cols-3 sm:gap-8">
          {[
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
          ].map((item, index) => (
            <Reveal as="li" key={item.title} delay={index * 90} className="text-center sm:text-left">
              <item.icon className="mx-auto size-8 text-[var(--landing-green-text)] sm:mx-0" strokeWidth={1.8} aria-hidden="true" />
              <h3 className="mt-4 text-[1.25rem] font-semibold tracking-[-0.015em] text-white">{item.title}</h3>
              <p className="mt-2 text-[1.0625rem] leading-snug text-pretty text-[var(--landing-gray)]">{item.body}</p>
            </Reveal>
          ))}
        </ul>
        <p className="mt-14 text-center">
          <Link href="/privacidade/" className="landing-link text-[1.0625rem]">
            Leia a política de privacidade <span aria-hidden="true">›</span>
          </Link>
        </p>
      </div>
    </section>
  );
}

function FinalCall() {
  return (
    <section aria-labelledby="final-titulo" className="landing-section landing-final relative overflow-hidden px-6 py-32 text-center sm:py-44">
      <Reveal>
        <BrandMark className="mx-auto size-20 rounded-[1.4rem] [&>svg]:size-[52%]" />
        <h2 id="final-titulo" className="landing-h1 mt-10">Bora rachar?</h2>
        <p className="landing-lead mx-auto mt-6 max-w-xl">Crie sua conta grátis e monte a primeira viagem antes de o grupo decidir o destino.</p>
        <div className="mt-10 flex flex-col items-center gap-5">
          <StartLink />
          <SignInLink className="landing-link text-[1.0625rem]">
            Já tenho conta <span aria-hidden="true">›</span>
          </SignInLink>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/[0.08] px-6 py-10 text-[0.8125rem] text-[var(--landing-gray-2)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 RachaTrip. Feito no Brasil para viajar em grupo.</p>
        <nav aria-label="Rodapé">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            <li>
              <Link href="/termos/" className="hover:text-white">
                Termos de uso
              </Link>
            </li>
            <li>
              <Link href="/privacidade/" className="hover:text-white">
                Privacidade
              </Link>
            </li>
            <li>
              <SignInLink className="hover:text-white">Entrar</SignInLink>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
