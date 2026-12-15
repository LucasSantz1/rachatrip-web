# RachaTrip Web — versão Next.js

Versão do RachaTrip em Next.js 16, React 19 e TypeScript, com Tailwind CSS 4 e componentes shadcn/ui. O app é local-first: tudo fica salvo no aparelho (chave `rachatrip.web.v1`, a mesma da versão em `../dist`) e funciona sem internet como PWA. Viagens compartilhadas sincronizam com o Supabase quando há conexão. O build gera um site estático na pasta `out/`.

## Requisitos

- Node.js 24 LTS (funciona a partir do 22.18) com npm
- Git

## Comandos (PowerShell, dentro de `web/`)

```powershell
npm install        # instala as dependências
npm run dev        # http://localhost:3000
npm test           # testes de cálculo e de paridade com a versão original
npm run typecheck  # verificação de tipos
npm run lint       # ESLint
npm run build      # gera o site estático em out/ e o service worker (out/sw.js)
npm run preview    # serve out/ localmente
npm run deploy     # build + publica no Cloudflare (precisa de `npx wrangler login`)
npm run icons      # refaz os ícones PNG do PWA
```

`npm test` usa o executor de testes do próprio Node e roda os arquivos `.ts` direto, sem compilar.

## O que foi migrado

| Versão original (`dist/`) | Versão Next.js (`web/`) |
| --- | --- |
| `finance.mjs` | `src/lib/finance.ts`, com a mesma lógica e tipos |
| `demo.mjs` | `src/lib/demo.ts` (demonstração de Florianópolis) |
| `settlement-worker.mjs` | `src/lib/settlement-worker.ts` (Web Worker acima de 12 saldos ativos) |
| `app.mjs` (estado e formulários) | `src/lib/trip-store.ts`, `src/lib/trip-actions.ts`, `src/components/rachatrip/editors/` |
| `app.mjs` (exportação) | `src/lib/csv.ts`, com o mesmo layout: `;`, vírgula decimal e UTF-8 com BOM |
| `app.mjs` (telas) | `src/app/*` e `src/components/rachatrip/*` |

`/` é a página de apresentação (landing), no estilo das páginas de produto da Apple, com prints reais do app em `public/landing/`. O app mora em `/app/` e só abre com conta: as quatro seções são `/app/` (visão geral), `/app/despesas/`, `/app/pessoas/` e `/app/acertos/`, mais `/app/fechamento/` (resumo final para imprimir, salvar em imagem ou mandar no grupo). Os endereços antigos (`/despesas/` etc.) redirecionam pelo `public/_redirects` e, sem internet, pelo service worker. Fora do app ficam `/entrar/` (abre o link pessoal ou o convite de administrador), `/conta/` (entrar, criar conta e esqueci a senha), `/conta/confirmar/` (volta dos links do e-mail e do Google), `/termos/`, `/privacidade/` e `/admin/` (painel do dono do sistema).

## Como a paridade foi conferida

- `tests/finance.test.ts` traz os testes originais para a versão TypeScript.
- `tests/parity.test.ts` compara as duas implementações: a demonstração, 5.000 valores digitados e 1.500 viagens aleatórias. Rateios, saldos, categorias e transferências precisam ser idênticos, na mesma ordem.
- No navegador, a demonstração de Florianópolis mostra os mesmos saldos (+R$ 422,89, −R$ 38,61, −R$ 203,69, −R$ 180,59) e as mesmas 3 transferências. O CSV exportado é idêntico byte a byte ao da versão original.

O teste de paridade importa `../dist/finance.mjs`. Quando a versão antiga for removida, apague `tests/parity.test.ts` junto.

## Dados no navegador

O estado é lido do `localStorage` só no cliente, depois da montagem (`useSyncExternalStore` com snapshot nulo no servidor). Enquanto isso, o HTML estático mostra a tela de abertura.

O `localStorage` é ligado à origem do site (protocolo, domínio e porta). Se a versão Next.js for publicada em outro endereço, as viagens salvas na versão atual não aparecem lá: será preciso uma migração de dados, porque o app ainda não importa viagens. Publicada no mesmo endereço, ela lê os dados existentes sem mudança.

## Design

A interface segue o Human Interface Guidelines da Apple:

- **Liquid Glass só na camada funcional.** Barra lateral, barra de abas, barras de ferramentas e botões flutuantes usam vidro (classes `.glass`, `.glass-clear` e `.glass-tinted` em `globals.css`). Listas e cartões ficam em superfícies sólidas.
- **Cores semânticas** de fundo, rótulo, separador e preenchimento, com modo claro e escuro automáticos. Os rótulos secundários são um pouco mais escuros que os da Apple para atingir contraste 4,5:1.
- **Verde da marca como cor de destaque**, reservado à ação principal de cada tela.
- **Estilos de texto do iOS** (`text-large-title`, `text-body`, `text-footnote`…). Em aparelhos Apple a fonte é a SF Pro do sistema. Nos demais entra a Inter, com eixo de tamanho óptico.
- **Padrões de apps da Apple:** listas agrupadas, extrato por dia (Apple Card), barra segmentada de categorias (Armazenamento do iPhone), ícones em quadrados coloridos (Ajustes), folhas com botões circulares no celular e alertas no estilo do iOS.
- **Elementos figurativos:** capa com foto na demonstração e cartões-postais ilustrados para as demais viagens (praia, serra, cidade ou campo, conforme o nome e o destino), monogramas em gradiente e um diagrama do acerto com fitas proporcionais aos valores.
- Respeita `prefers-reduced-motion`, `prefers-reduced-transparency` e `prefers-contrast`.

## Compartilhamento, nuvem e offline

| Peça | Onde |
| --- | --- |
| Banco, regras de acesso (RLS), links assinados e histórico | `../supabase/migrations/` |
| Leitura de cupom com IA (Edge Function) | `../supabase/functions/ler-comprovante/` |
| Notificações push e ações de suporte (Edge Functions) | `../supabase/functions/notificar/`, `../supabase/functions/admin-suporte/` |
| Conta, segundo fator e painel | `src/lib/auth.ts`, `src/lib/admin.ts`, `src/components/rachatrip/auth/`, `src/components/rachatrip/admin/` |
| Fila offline, envio e recebimento de alterações | `src/lib/sync/engine.ts`, `src/lib/cloud.ts` |
| Conversão entre o app e as tabelas | `src/lib/sync/rows.ts` |
| Comprovantes guardados no aparelho até subir | `src/lib/files.ts` (IndexedDB) |
| Service worker do PWA | `scripts/build-sw.mjs` e `scripts/sw-template.js` |

**Papéis.** Quem cria e compartilha a viagem é o dono: precisa de conta (e-mail e senha, ou Google). Ele pode convidar outros administradores. Todo mundo precisa de conta: cada participante recebe um link só dele (`/entrar/#p.…`), cria a conta (ou entra na sua) e a viagem abre sozinha depois do login. O banco recusa sessões anônimas em tudo (link, leitura, cupom, avisos). O participante vê tudo, lança despesas do grupo, edita só o que ele lançou, cadastra a própria chave Pix e celular e registra pagamentos feitos ou recebidos por ele. O pagamento fica pendente até quem recebeu (ou um administrador) confirmar. Gerar um link novo desativa o anterior.

**Sem internet.** Cada alteração entra numa fila no aparelho (`rachatrip.outbox.v1`). Quando a conexão volta, o app envia a fila e baixa o que os outros mudaram (o mais recente vence, por `edited_at`). O selo de nuvem na barra de cima mostra o estado. Toque nele para forçar a atualização. Alterações que o servidor recusar aparecem em Conta e sincronização.

## Segurança

| Requisito | Como está |
| --- | --- |
| Acesso só com conta | O app (`/app/`) só abre com conta; sem ela, vai para `/conta/` e volta para a mesma tela depois do login. No banco, sessões anônimas não veem nem entram em nenhuma viagem (as funções das regras RLS as ignoram). Sem internet, a sessão guardada continua valendo até a rede voltar, para não perder a fila offline. |
| Rotas da API com autenticação | Tabelas e funções fechadas para quem não entrou (`anon` sem permissão nenhuma; um teste confere). Edge Functions conferem o token: leitura de cupom só para membros de viagem; suporte só para o dono do sistema com segundo fator. |
| Senhas criptografadas | O Supabase Auth guarda só o hash (bcrypt). O app nunca vê nem guarda a senha. Mínimo de 8 caracteres com letras e números. |
| Limite de tentativas | Login, cadastro e "esqueci a senha": limites do Supabase Auth por IP e CAPTCHA (Cloudflare Turnstile) opcional; no aparelho, espera crescente depois de 5 senhas erradas. Links: 30 tentativas a cada 10 minutos por pessoa. Leitura de cupom: 20 por dia. |
| RLS | Ligado em todas as tabelas (um teste falha se alguma ficar sem). Cada viagem só aparece para quem é membro; o painel usa funções que exigem o segundo fator. |
| Dados do usuário criptografados | Disco do banco criptografado pelo Supabase. Chave Pix e telefone criptografados campo a campo (AES-256, pgcrypto) com a chave no Vault; o texto aberto nunca fica salvo. Comprovantes em bucket privado, com link assinado de poucos minutos. |
| Cabeçalhos | `public/_headers`: CSP com lista curta de domínios, HSTS, `nosniff`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`. |

**Painel do dono do sistema (`/admin/`).** Mostra números gerais, contas, viagens (só leitura, com comprovantes) e o registro de acessos. Ações de suporte: link para criar senha nova, novo link de participante, bloquear, desbloquear e excluir conta. Exige conta em `private.platform_admins` e o segundo fator (app autenticador) a cada sessão. Cada consulta a dados de pessoas fica em `private.admin_audit`. Para virar dono do sistema, depois de criar a conta, rode no SQL Editor:

```sql
insert into private.platform_admins (user_id)
select id from auth.users where email = 'seu-email@exemplo.com';
```

## Configuração

A URL do Supabase e a chave pública ficam em `.env.production` e `.env.development` (`NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). São públicas por natureza: a segurança vem das regras RLS. Sem essas variáveis, o app funciona só no aparelho. Os mesmos arquivos têm `NEXT_PUBLIC_GOOGLE_AUTH` (1 mostra o botão do Google) e `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (anti-robô).

No painel do Supabase (Authentication):

1. **Sign In / Providers → Email:** deixe "Confirm email" ligado. Em Password, exija 8 caracteres com letras e números.
2. **Sign In / Providers:** deixe **Allow anonymous sign-ins** desligado. O app não usa mais acesso sem conta (o banco recusa essas sessões de qualquer forma).
3. **Sign In / Providers → Google** (opcional): cole o Client ID e o Client Secret criados no Google Cloud (OAuth, tipo "Aplicativo da Web", com a URL de retorno que o Supabase mostra). Depois ponha `NEXT_PUBLIC_GOOGLE_AUTH=1`.
4. **URL Configuration:** Site URL com o endereço publicado; em Redirect URLs, `https://SEU-DOMINIO/conta/confirmar/` e `http://localhost:3000/conta/confirmar/`.
5. **Emails → Templates** (recomendado, para o link funcionar em qualquer aparelho): em "Confirm signup", troque o link por `{{ .SiteURL }}/conta/confirmar/?token_hash={{ .TokenHash }}&type=signup`; em "Reset password", por `{{ .SiteURL }}/conta/confirmar/?token_hash={{ .TokenHash }}&type=recovery`.
6. **Emails → SMTP Settings:** um SMTP próprio (por exemplo, Resend). O envio padrão tem limite baixo e é para testes.
7. **Attack Protection** (opcional): ligue o CAPTCHA com Turnstile e cole a chave secreta; a chave do site vai em `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Ligue os dois juntos.
8. **Edge Functions → Secrets** (opcional): `ANTHROPIC_API_KEY` para a leitura de cupom.

As notificações push não precisam de configuração: as chaves VAPID nascem na primeira vez (a privada no Vault). No iPhone, só funcionam com o app instalado na tela de início.

### Testes da nuvem

`tests/database.test.ts` roda as migrações num Postgres em WebAssembly (PGlite) e confere as regras de acesso. `tests/security.test.ts` confere a criptografia da chave Pix e do telefone, o segundo fator do painel, o registro de acessos, o limite de tentativas, a fila de notificações e que nada da API abre sem login. `tests/sync.test.ts` testa a fila offline de ponta a ponta contra esse banco. `tests/features.test.ts` cobre rateio por valor, porcentagem e peso, pagamentos, caixinha, moedas, orçamento, alerta de orçamento, lembrete do WhatsApp e o Pix copia e cola.

## Publicar no Cloudflare (grátis)

`wrangler.jsonc` publica a pasta `out/` como site estático num Worker. Pelo painel (Workers & Pages → Create → Import a repository):

- Branch de produção: `main`
- Root directory: `web`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- O nome do Worker precisa ser `rachatrip-web`, igual ao `wrangler.jsonc`.

As variáveis `NEXT_PUBLIC_*` entram no build pelos arquivos `.env.*` do repositório, então não precisam ir em "Variables and secrets" do Worker. Domínio próprio: Settings → Domains & Routes → Add → Custom domain. Para `.com.br`, registre no Registro.br e aponte os servidores DNS para o Cloudflare. Depois de trocar o domínio, atualize a Site URL no Supabase.
