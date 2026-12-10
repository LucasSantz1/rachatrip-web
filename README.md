# RachaTrip Web

RachaTrip é um aplicativo para dividir despesas de viagens. Esta edição funciona no navegador, usa reais (BRL) e salva os dados localmente. A demo de Florianópolis inclui quatro participantes, seis despesas e exemplos de rateio parcial.

## Versão Next.js (em migração)

A pasta `web/` tem a nova versão em Next.js + TypeScript, com o redesenho no estilo da Apple. Ela usa os mesmos cálculos, a mesma chave de armazenamento e o mesmo formato de CSV, e acrescenta link pessoal para cada participante, sincronização com Supabase, PWA offline, Pix, comprovantes, caixinha, moedas e orçamento. Veja [web/README.md](web/README.md).

```powershell
cd web
npm install
npm run dev   # http://localhost:3000
npm test
```

As instruções abaixo valem para a versão original em `dist/`, mantida durante a migração para comparação.

## Executar localmente

Abra um terminal na raiz do repositório e rode um servidor HTTP estático com Python 3.

```powershell
# Windows
py -m http.server 8000 --bind 127.0.0.1 --directory dist
```

```bash
# macOS ou Linux
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Abra [http://127.0.0.1:8000](http://127.0.0.1:8000). O servidor entrega os arquivos HTML, CSS e JavaScript diretamente. Use o endereço HTTP para carregar os módulos e o Web Worker.

## Testar

Com Node.js 20 ou superior, execute na raiz.

```bash
node --test tests/finance.test.mjs
```

Os testes cobrem valores brasileiros, centavos restantes, rateio seletivo, pagador que fica fora do rateio, atualização de lançamentos e coerência dos dados de demonstração. A quantidade de transferências também é comparada com uma busca exaustiva independente em 500 conjuntos de saldos.

## Mapa do código

| Caminho | Responsabilidade |
| --- | --- |
| `dist/index.html` | Entrada do aplicativo, diálogo de edição e avisos de status. |
| `dist/app.mjs` | Interface, navegação, formulários, persistência local e exportação em CSV. |
| `dist/styles.css` | Layout responsivo, componentes, formulários e navegação móvel. |
| `dist/finance.mjs` | Leitura de valores, divisão em centavos, saldos e otimização das transferências. |
| `dist/settlement-worker.mjs` | Cálculo em segundo plano para viagens com mais de 12 participantes com saldo diferente de zero. |
| `dist/demo.mjs` | Despesas fictícias, participantes de demonstração e lista de categorias. |
| `dist/assets/` | Capa da demonstração, fontes locais e avisos de licença. |
| `tests/finance.test.mjs` | Testes de regras financeiras e verificação da contagem mínima de transferências. |

Os arquivos em `dist/` são o código-fonte servido. As alterações entram em vigor ao recarregar a página.

## Regras que precisam continuar funcionando

- Cada despesa tem um pagador, um valor positivo em centavos inteiros e pelo menos uma pessoa no rateio. Um pagador pode ficar fora da divisão.
- A divisão usa apenas as pessoas marcadas. Se houver centavos restantes, eles são atribuídos na ordem armazenada na despesa. A soma das cotas deve ser igual ao total da despesa.
- O saldo individual é a diferença entre o total pago e a soma das cotas. Positivo indica valor a receber. Negativo indica valor a pagar. A soma dos saldos da viagem deve ser zero.
- Para encontrar o menor número de pagamentos, o algoritmo maximiza os grupos independentes de pessoas cujos saldos somam zero. A busca exata pode demorar mais em grupos grandes e é movida para o Web Worker quando há mais de 12 saldos ativos.
- O CSV inclui despesas, pessoas incluídas em cada rateio, saldos individuais e transferências sugeridas. Preserve o separador ponto e vírgula, os valores com vírgula decimal e a codificação UTF-8 com BOM para uso em planilhas.

## Onde começar uma melhoria

Para mudanças de interface, comece em `dist/app.mjs` e `dist/styles.css`. Para mudanças nos cálculos, mantenha a lógica em `dist/finance.mjs` e use os testes da pasta `tests/` como referência. Execute os testes após a alteração e confira o formulário de despesa em largura de celular.

Um cenário simples para reproduzir o fluxo é cadastrar quatro pessoas e lançar R$ 100,01 pagos pela primeira, com apenas a segunda e a terceira no rateio. A primeira recebe R$ 100,01, as duas seguintes devem R$ 50,01 e R$ 50,00, e a quarta fica com saldo zero. O acerto tem duas transferências.

O estado usa a chave `rachatrip.web.v1` no `localStorage` e fica associado à origem do site e ao navegador. Se o esquema mudar, preveja a leitura dos dados existentes. A exportação em CSV serve como resumo para planilhas. As transferências são sugestões para o grupo acertar as contas.

## Hospedar esta cópia

Sirva `dist/` em uma hospedagem de arquivos estáticos. A restrição de acesso é configurada na hospedagem. Para manter o site privado, use autenticação oferecida pelo provedor.
