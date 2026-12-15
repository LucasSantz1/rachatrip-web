import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CONTACT_EMAIL, LEGAL_UPDATED, OWNER_NAME } from "@/lib/site";
import { BrandMark, Wordmark } from "./brand";

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-grouped">
      <div className="mx-auto max-w-2xl px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-16">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <Wordmark />
          </Link>
          <Link href="/conta/" className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-subhead font-semibold text-tint-text hover:bg-tint-soft">
            <ChevronLeft className="size-5" aria-hidden="true" />
            Conta
          </Link>
        </header>
        <article className="surface mt-6 rounded-[1.5rem] p-6 sm:p-8 [&_a]:font-semibold [&_a]:text-tint-text [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-8 [&_h2]:text-title3 [&_h2]:font-bold [&_li]:mt-1.5 [&_p]:mt-3 [&_p]:text-pretty [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
          <h1 className="text-large-title font-bold tracking-tight">{title}</h1>
          <p className="text-footnote text-label-2">Atualizado em {LEGAL_UPDATED}.</p>
          <div className="text-callout text-label">{children}</div>
        </article>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage title="Política de privacidade">
      <p>
        O RachaTrip é um app gratuito para dividir as despesas de uma viagem, mantido por {OWNER_NAME}, responsável pelo tratamento dos
        dados (LGPD, Lei 13.709/2018). Dúvidas e pedidos: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
      <h2>O que guardamos</h2>
      <ul>
        <li>Da sua conta: o e-mail e, das viagens compartilhadas, os participantes, despesas, pagamentos e comprovantes enviados.</li>
        <li>Viagens que você ainda não compartilhou ficam só no seu aparelho. Nada delas vai para o servidor.</li>
        <li>Chave Pix e telefone ficam criptografados no banco (AES-256), e só quem participa da viagem consegue ler.</li>
        <li>A senha nunca é guardada: o serviço de login (Supabase Auth) guarda só um código (hash) que não dá para desfazer.</li>
      </ul>
      <h2>Para que usamos</h2>
      <ul>
        <li>Mostrar a viagem para quem participa dela e calcular o acerto de contas.</li>
        <li>Mandar avisos que você ativou (pagamento para confirmar, despesa nova).</li>
        <li>Dar suporte: o dono do RachaTrip pode abrir os dados de uma conta ou viagem para resolver um problema. Esse acesso pede um segundo
          fator de segurança e cada abertura fica registrada.</li>
        <li>Ler um cupom com IA, só quando você toca em “Ler cupom com a câmera”: a foto vai para a API da Anthropic, que devolve valor, data e
          descrição.</li>
      </ul>
      <h2>Com quem compartilhamos</h2>
      <p>
        Com os serviços que fazem o app funcionar: Supabase (banco e login, na região de São Paulo), Cloudflare (hospedagem e verificação
        anti-robô), Anthropic (só na leitura de cupom) e, se você entrar com Google, o Google. Não vendemos dados nem mostramos anúncios.
      </p>
      <h2>Seus direitos</h2>
      <p>
        Você pode pedir para ver, corrigir ou apagar seus dados, e retirar o consentimento, escrevendo para{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Contas por link que ficam 30 dias sem nenhuma viagem são apagadas sozinhas.
      </p>
      <h2>Segurança</h2>
      <p>
        Conexão sempre criptografada (HTTPS), regras de acesso no banco para cada viagem, limite de tentativas de login e de links, e
        verificação anti-robô. Os dados guardados no seu aparelho ficam no navegador: use o bloqueio de tela do celular.
      </p>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Termos de uso">
      <p>Ao usar o RachaTrip você concorda com estes termos. O app é gratuito e oferecido como está.</p>
      <h2>Como funciona</h2>
      <ul>
        <li>O RachaTrip calcula quanto cada pessoa deve e sugere as transferências. Ele não movimenta dinheiro: o pagamento é feito por você,
          no seu banco.</li>
        <li>Confira a chave Pix e o nome de quem recebe antes de pagar. O RachaTrip não responde por pagamentos feitos para a pessoa errada.</li>
        <li>Quem organiza a viagem (administrador) controla quem participa e pode gerar novos links, o que desativa os anteriores.</li>
      </ul>
      <h2>Sua conta</h2>
      <ul>
        <li>Guarde sua senha e não compartilhe os links pessoais: quem tem o link entra como aquela pessoa.</li>
        <li>Contas usadas para fraude, abuso ou para atrapalhar outras pessoas podem ser bloqueadas.</li>
        <li>Você pode parar de usar e pedir a exclusão da conta quando quiser.</li>
      </ul>
      <h2>Dados</h2>
      <p>
        O tratamento dos dados segue a <Link href="/privacidade/">Política de privacidade</Link>. Contato:{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
