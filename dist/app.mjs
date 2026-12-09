import { categories, demoTrip } from './demo.mjs';
import { minimumTransfers, parseAmount, splitEqually, summarize } from './finance.mjs';
import { icon } from './icons.mjs';

const root = document.querySelector('#app');
const editor = document.querySelector('#editor');
const storageKey = 'rachatrip.web.v1';
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });
const navigation = {
  overview: ['layout-grid', 'Visão geral', 'Visão geral'],
  expenses: ['receipt-text', 'Despesas', 'Despesas'],
  people: ['users-round', 'Participantes', 'Pessoas'],
  settlement: ['arrow-left-right', 'Acerto de contas', 'Acertos'],
};

let state;
let savedLocally = true;
let view = 'overview';
let drawerOpen = false;
let query = '';
let category = '';
let report;
let transfers = null;
let solver = null;
let solverFailed = false;
let toastTimer;
let dialogTrigger;

const trip = () => state.trips.find(item => item.id === state.activeId) ?? state.trips[0];
const id = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint32Array(4))].join('-');
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const brl = cents => money.format(cents / 100);
const signed = cents => cents === 0 ? brl(0) : `${cents > 0 ? '+' : '−'}${brl(Math.abs(cents))}`;
const dateObject = date => new Date(`${date}T12:00:00Z`);
const eventDate = date => shortDate.format(dateObject(date)).replace('.', '');
const localToday = () => {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
};
const plural = (count, one, many = one + 's') => `${count} ${count === 1 ? one : many}`;
const statusClass = cents => cents > 0 ? 'credit' : cents < 0 ? 'debit' : 'muted';
const avatar = (person, size = '') => {
  const initials = person.name.trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toLocaleUpperCase('pt-BR');
  return `<span class="avatar shade-${Number(person.color) % 6} ${size}" aria-hidden="true">${esc(initials)}</span>`;
};

function restore(raw) {
  const data = raw ? JSON.parse(raw) : null;
  return data?.trips?.length ? data : { activeId: demoTrip.id, trips: [structuredClone(demoTrip)] };
}

try {
  state = restore(localStorage.getItem(storageKey));
} catch {
  state = restore(null);
  savedLocally = false;
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    savedLocally = true;
  } catch {
    savedLocally = false;
  }
}

function notify(message) {
  const toast = document.querySelector('#toast');
  toast.hidden = false;
  toast.innerHTML = icon('circle-check', 19) + `<span>${esc(message)}</span>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3400);
}

function calculate() {
  solver?.terminate();
  solver = null;
  solverFailed = false;
  report = summarize(trip().participants, trip().expenses);
  const active = report.people.filter(person => person.balance);
  if (active.length <= 12) {
    transfers = minimumTransfers(active);
    return;
  }

  transfers = null;
  try {
    solver = new Worker(new URL('./settlement-worker.mjs', import.meta.url), { type: 'module' });
    solver.onmessage = ({ data }) => finishCalculation(data.transfers);
    solver.onerror = () => finishCalculation(null);
    solver.postMessage(active.map(({ id, balance }) => ({ id, balance })));
  } catch {
    finishCalculation(null);
  }
}

function finishCalculation(result) {
  solver?.terminate();
  solver = null;
  transfers = result ?? null;
  solverFailed = !result;
  const content = document.querySelector('#transfer-content');
  if (content) content.innerHTML = transferContent();
  const count = document.querySelector('#transfer-count');
  if (count) count.textContent = transferCount();
  const exportButton = document.querySelector('[data-action="export"]');
  if (exportButton) exportButton.disabled = transfers === null;
}

function button(label, glyph, action, style = '', attributes = '') {
  return `<button type="button" class="button ${style}" data-action="${action}" ${attributes}>${icon(glyph, 18)}<span>${label}</span></button>`;
}

function iconButton(label, glyph, action, attributes = '') {
  return `<button type="button" class="icon-button" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${attributes}>${icon(glyph, 18)}</button>`;
}

function tripDates(item) {
  if (!item.startDate && !item.endDate) return '';
  if (item.startDate && item.endDate && item.startDate.slice(0, 7) === item.endDate.slice(0, 7) && item.startDate !== item.endDate) {
    return `${Number(item.startDate.slice(-2))} a ${longDate.format(dateObject(item.endDate))}`;
  }
  if (item.startDate && item.endDate && item.startDate !== item.endDate) {
    return `${longDate.format(dateObject(item.startDate))} a ${longDate.format(dateObject(item.endDate))}`;
  }
  return longDate.format(dateObject(item.startDate || item.endDate));
}

function navButtons(mobile = false) {
  return Object.entries(navigation).map(([key, [glyph, label, short]]) => `
    <button type="button" class="nav-item ${view === key ? 'active' : ''}" data-action="navigate" data-view="${key}" ${view === key ? 'aria-current="page"' : ''}>
      ${icon(glyph, 19)}<span>${mobile ? short : label}</span>
    </button>`).join('');
}

function sidebar() {
  return `
    <aside class="sidebar ${drawerOpen ? 'is-open' : ''}" aria-label="Menu do RachaTrip">
      <button type="button" class="brand" data-action="navigate" data-view="overview" aria-label="RachaTrip, visão geral">
        <span class="brand-icon">${icon('plane', 21)}</span><span>Racha<span class="brand-trip">Trip</span></span>
      </button>
      <nav class="sidebar-nav" aria-label="Navegação da viagem">${navButtons()}</nav>
      <div class="trip-collection">
        <div class="sidebar-label">Minhas viagens</div>
        <div class="trip-list">${state.trips.map(item => `
          <button type="button" class="trip-option ${item.id === trip().id ? 'current' : ''}" data-action="select-trip" data-id="${esc(item.id)}" aria-pressed="${item.id === trip().id}">
            <span class="trip-option-icon">${icon('luggage', 17)}</span>
            <span class="trip-option-text"><strong>${esc(item.name)}</strong>${item.demo ? '<small>Demonstração</small>' : ''}</span>
            ${item.id === trip().id ? icon('check', 16) : ''}
          </button>`).join('')}</div>
        <button type="button" class="new-trip" data-action="new-trip">${icon('plus', 17)}<span>Nova viagem</span></button>
      </div>
      <div class="local-note ${savedLocally ? '' : 'local-error'}">
        <span class="local-icon">${icon('lock-keyhole', 16)}</span>
        <span>${savedLocally ? 'Dados salvos neste navegador' : 'Armazenamento local indisponível'}</span>
      </div>
    </aside>`;
}

function header() {
  return `
    <header class="topbar">
      <div class="desktop-crumb"><button type="button" data-action="trip-menu">Viagens</button>${icon('chevron-right', 15)}<strong>${esc(trip().name)}</strong></div>
      <div class="mobile-crumb">
        <button type="button" class="icon-button" data-action="trip-menu" aria-label="Abrir menu de viagens" aria-expanded="${drawerOpen}">${icon('menu', 22)}</button>
        <span class="wordmark">Racha<span>Trip</span></span>
      </div>
      ${button('Exportar resumo', 'download', 'export', 'secondary export-button', `aria-label="Exportar resumo em CSV" ${transfers === null ? 'disabled' : ''}`)}
    </header>`;
}

function hero() {
  const item = trip();
  const dates = tripDates(item);
  return `
    <section class="hero ${item.demo ? 'hero-coast' : ''}" aria-label="Dados da viagem">
      <div class="hero-content">
        ${item.demo ? `<span class="demo-badge">${icon('luggage', 15)} Viagem demonstrativa</span>` : ''}
        <h1>${esc(item.name)}</h1>
        ${item.destination || dates ? `<div class="hero-meta">
          ${item.destination ? `<span>${icon('map-pin', 16)}${esc(item.destination)}</span>` : ''}
          ${dates ? `<span>${icon('calendar-days', 16)}${esc(dates)}</span>` : ''}
        </div>` : ''}
      </div>
      ${iconButton('Editar viagem', 'pencil', 'edit-trip')}
    </section>`;
}

function transferCount() {
  if (solverFailed) return '—';
  return transfers === null ? '…' : transfers.length;
}

function metrics() {
  const item = trip();
  const cards = [
    ['wallet', 'mint', 'Total da viagem', brl(report.total), ''],
    ['users-round', 'blue', 'Participantes', item.participants.length, 'people'],
    ['receipt-text', 'orange', 'Despesas', item.expenses.length, 'expenses'],
    ['arrow-left-right', 'violet', 'Transferências', transferCount(), 'settlement'],
  ];
  return `<section class="metrics" aria-label="Indicadores da viagem">${cards.map(([glyph, tone, label, value, target]) => {
    const body = `<span class="metric-icon tone-${tone}">${icon(glyph, 19)}</span><span class="metric-label">${label}</span><strong ${target === 'settlement' ? 'id="transfer-count"' : ''}>${value}</strong>`;
    return target
      ? `<button class="metric card" type="button" data-action="navigate" data-view="${target}">${body}</button>`
      : `<div class="metric card">${body}</div>`;
  }).join('')}</section>`;
}

function empty(glyph, title, detail, action = '') {
  return `<div class="empty"><span class="empty-icon">${icon(glyph, 23)}</span><strong>${title}</strong><p>${detail}</p>${action}</div>`;
}

function expenseRows() {
  const item = trip();
  const people = new Map(item.participants.map(person => [person.id, person]));
  const term = query.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const expenses = item.expenses.filter(expense => {
    const name = people.get(expense.payerId).name;
    const searchable = `${expense.description} ${name} ${categories[expense.category].label}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    return (!category || expense.category === category) && searchable.includes(term);
  }).sort((left, right) => right.date.localeCompare(left.date));

  if (!item.expenses.length) {
    return empty('receipt-text', 'Nenhuma despesa lançada', item.participants.length
      ? 'Registre o primeiro gasto da viagem.'
      : 'Adicione um participante para lançar a primeira despesa.',
    item.participants.length ? '' : button('Adicionar participante', 'plus', 'new-person', 'secondary'));
  }
  if (!expenses.length) return empty('search', 'Nenhuma despesa encontrada', 'Tente outro termo ou categoria.');

  return `<ul class="ledger">${expenses.map(expense => {
    const type = categories[expense.category];
    const payer = people.get(expense.payerId);
    return `<li>
      <button type="button" class="expense-row" data-action="edit-expense" data-id="${esc(expense.id)}" aria-label="Editar despesa ${esc(expense.description)}">
        <span class="expense-icon tone-${type.tone}">${icon(type.icon, 20)}</span>
        <span class="expense-details"><strong>${esc(expense.description)}</strong><span class="expense-meta">${eventDate(expense.date)} <span aria-hidden="true">·</span> ${esc(payer.name)} pagou</span></span>
        <span class="category-label tone-${type.tone}">${type.label}</span>
        <span class="expense-value"><strong>${brl(expense.cents)}</strong><span>${plural(expense.participantIds.length, 'pessoa')}</span></span>
        <span class="row-end">${icon('chevron-right', 16)}</span>
      </button>
    </li>`;
  }).join('')}</ul>`;
}

function expensesPanel() {
  return `<section class="card panel expenses-panel" aria-labelledby="expenses-title">
    <div class="panel-header"><div><h2 id="expenses-title">${view === 'expenses' ? 'Lançamentos' : 'Despesas'}</h2><p>Confira os gastos e quem pagou cada um.</p></div>
      ${button('Nova despesa', 'plus', 'new-expense', 'primary')}</div>
    ${trip().expenses.length ? `<div class="filters">
      <label class="search-field">${icon('search', 17)}<input id="expense-search" type="search" placeholder="Buscar" aria-label="Buscar despesa" value="${esc(query)}"></label>
      <label class="select-field">
        <select id="category-filter" aria-label="Filtrar por categoria"><option value="">Categorias</option>${Object.entries(categories).map(([key, type]) => `<option value="${key}" ${category === key ? 'selected' : ''}>${type.label}</option>`).join('')}</select>
        ${icon('chevron-down', 16)}
      </label>
    </div>` : ''}
    <div id="expense-list">${expenseRows()}</div>
  </section>`;
}

function balancesPanel(expanded = false) {
  return `<section class="card panel balances-panel ${expanded ? 'expanded' : ''}" aria-labelledby="balances-title">
    <div class="panel-header"><div><h2 id="balances-title">Saldos individuais</h2><p>Quanto cada pessoa tem a pagar ou receber.</p></div>${!expanded ? `<span class="panel-icon">${icon('users-round', 19)}</span>` : ''}</div>
    ${report.people.length ? `<ul class="balance-list">${report.people.map(person => `<li class="balance-row">
      ${avatar(person)}
      <div class="balance-person"><strong>${esc(person.name)}</strong>${expanded ? `<span>Pagou ${brl(person.paid)} <span aria-hidden="true">·</span> Cota ${brl(person.share)}</span>` : ''}</div>
      <div class="balance-amount ${statusClass(person.balance)}"><strong>${signed(person.balance)}</strong><span>${person.balance > 0 ? 'a receber' : person.balance < 0 ? 'a pagar' : 'em dia'}</span></div>
    </li>`).join('')}</ul>` : empty('users-round', 'Sem saldos para calcular', 'Os saldos aparecem após adicionar participantes.')}
  </section>`;
}

function transferContent() {
  if (solverFailed) return `<p class="inline-error">O cálculo foi interrompido. ${button('Tentar novamente', 'arrow-left-right', 'retry-solver', 'secondary')}</p>`;
  if (transfers === null) return '<p class="progress" role="status">Calculando o menor número de pagamentos…</p>';
  if (!transfers.length) return empty('circle-check', 'Nenhuma transferência pendente', 'Os saldos estão zerados.');

  const people = new Map(report.people.map(person => [person.id, person]));
  return `<ul class="transfer-list">${transfers.map(({ from, to, cents }) => {
    const sender = people.get(from);
    const receiver = people.get(to);
    return `<li class="transfer-row">
      <div class="transfer-route">${avatar(sender, 'small')}<strong>${esc(sender.name)}</strong>${icon('arrow-right', 16)}${avatar(receiver, 'small')}<strong>${esc(receiver.name)}</strong></div>
      <strong class="transfer-value">${brl(cents)}</strong>
    </li>`;
  }).join('')}</ul>`;
}

function transfersPanel() {
  return `<section class="card panel transfers-panel" aria-labelledby="transfers-title">
    <div class="panel-header"><div><h2 id="transfers-title">${view === 'settlement' ? 'Transferências sugeridas' : 'Acerto de contas'}</h2><p>Quem paga, quem recebe e quanto transferir.</p></div><span class="panel-icon">${icon('arrow-left-right', 19)}</span></div>
    <div id="transfer-content" aria-live="polite">${transferContent()}</div>
  </section>`;
}

function peoplePanel() {
  const item = trip();
  return `<section class="card panel people-panel" aria-labelledby="people-title">
    <div class="panel-header"><div><h2 id="people-title">Pessoas da viagem</h2><p>Gerencie quem faz parte desta viagem.</p></div>${button('Adicionar participante', 'plus', 'new-person', 'primary')}</div>
    ${item.participants.length ? `<ul class="people-list">${item.participants.map(person => `<li class="person-row">
      ${avatar(person)}
      <strong>${esc(person.name)}</strong>
      ${iconButton(`Editar ${person.name}`, 'pencil', 'edit-person', `data-id="${esc(person.id)}"`)}
    </li>`).join('')}</ul>` : empty('users-round', 'Nenhum participante', 'Cadastre as pessoas que vão dividir os gastos.')}
  </section>`;
}

function categoryPanel() {
  if (!report.categories.size) return '';
  const entries = [...report.categories].sort((a, b) => b[1] - a[1]);
  return `<section class="card panel category-panel" aria-labelledby="category-title">
    <div class="panel-header"><div><h2 id="category-title">Gastos por categoria</h2></div><span class="panel-icon">${icon('chart-no-axes-column', 18)}</span></div>
    <ul class="category-list">${entries.map(([key, cents]) => {
      const type = categories[key];
      return `<li><div><span class="category-dot tone-${type.tone}"></span><span>${type.label}</span><strong>${brl(cents)}</strong></div>
        <progress class="progress-${type.tone}" max="${report.total}" value="${cents}" aria-label="${type.label}, ${brl(cents)}"></progress></li>`;
    }).join('')}</ul>
  </section>`;
}

function page() {
  if (view === 'overview') return hero() + metrics() + `<div class="dashboard-grid"><div>${expensesPanel()}</div><div class="dashboard-side">${balancesPanel()}${transfersPanel()}</div></div>`;
  const title = navigation[view][1];
  const content = {
    expenses: () => `<div class="dashboard-grid single-view"><div>${expensesPanel()}</div><div>${categoryPanel()}</div></div>`,
    people: () => `<div class="dashboard-grid single-view"><div>${peoplePanel()}</div><div>${balancesPanel()}</div></div>`,
    settlement: () => `<div class="dashboard-grid single-view settlement-view"><div>${balancesPanel(true)}</div><div>${transfersPanel()}</div></div>`,
  };
  return `<div class="page-heading"><div class="page-kicker">${icon('map-pin', 16)} ${esc(trip().name)}</div><h1>${title}</h1></div>` + content[view]();
}

function render() {
  root.innerHTML = `${sidebar()}${drawerOpen ? '<button type="button" class="drawer-scrim" data-action="trip-menu" aria-label="Fechar menu de viagens"></button>' : ''}
    <div class="workspace">${header()}<main id="main" tabindex="-1">${page()}</main></div>
    <nav class="mobile-nav" aria-label="Navegação da viagem no celular">${navButtons(true)}</nav>`;
}

function refresh(message) {
  persist();
  calculate();
  render();
  if (message) notify(savedLocally ? message : 'Alterações mantidas nesta sessão. O navegador bloqueou o armazenamento.');
}

function navigate(next) {
  view = next;
  query = '';
  category = '';
  drawerOpen = false;
  render();
  document.querySelector('#main').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function editorFrame(title, detail, fields, submit, destructive = '') {
  return `<form class="form" novalidate>
    <div class="dialog-head"><div><h2 id="editor-title">${title}</h2>${detail ? `<p>${detail}</p>` : ''}</div>${iconButton('Fechar', 'x', 'close-editor')}</div>
    <div class="dialog-fields">${fields}<p class="form-error" role="alert" hidden></p></div>
    <div class="dialog-foot">${destructive}<div class="dialog-actions"><button type="button" data-action="close-editor" class="button secondary">Cancelar</button><button type="submit" class="button primary">${submit}</button></div></div>
  </form>`;
}

function field(label, name, value = '', options = '') {
  return `<label class="form-field"><span>${label}</span><input name="${name}" value="${esc(value)}" ${options}></label>`;
}

function selectField(label, name, options) {
  return `<label class="form-field"><span>${label}</span><span class="select-field"><select name="${name}">${options}</select>${icon('chevron-down', 16)}</span></label>`;
}

function showEditor(content, handler) {
  editor.innerHTML = content;
  const form = editor.querySelector('form');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const error = handler(new FormData(form), form);
    if (error) {
      const errorNode = form.querySelector('.form-error');
      errorNode.textContent = error;
      errorNode.hidden = false;
      errorNode.scrollIntoView({ block: 'nearest' });
    }
  });
  if (!editor.open) {
    dialogTrigger = document.activeElement;
    editor.showModal();
  }
}

function openTrip(existing) {
  showEditor(editorFrame(existing ? 'Editar viagem' : 'Nova viagem', '', [
    field('Nome da viagem', 'name', existing?.name, 'maxlength="60" placeholder="Ex.: Fim de semana na serra" required autofocus'),
    field('Destino (opcional)', 'destination', existing?.destination, 'maxlength="65" placeholder="Ex.: São Bento do Sapucaí, SP"'),
    `<div class="form-grid">${field('Início (opcional)', 'startDate', existing?.startDate, 'type="date"')}${field('Fim (opcional)', 'endDate', existing?.endDate, 'type="date"')}</div>`,
  ].join(''), existing ? 'Salvar alterações' : 'Criar viagem'), data => {
    const name = data.get('name').trim();
    const destination = data.get('destination').trim();
    const startDate = data.get('startDate');
    const endDate = data.get('endDate');
    if (!name) return 'Informe o nome da viagem.';
    if (startDate && endDate && endDate < startDate) return 'A data final deve ser igual ou posterior à data inicial.';
    if (existing) {
      Object.assign(trip(), { name, destination, startDate, endDate });
    } else {
      const item = { id: id(), name, destination, startDate, endDate, participants: [], expenses: [] };
      state.trips.push(item);
      state.activeId = item.id;
      view = 'overview';
      query = '';
      category = '';
    }
    drawerOpen = false;
    editor.close();
    refresh(existing ? 'Viagem atualizada.' : 'Viagem criada.');
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}

function personIsUsed(personId) {
  return trip().expenses.some(expense => expense.payerId === personId || expense.participantIds.includes(personId));
}

function openPerson(person, continueExpense = false) {
  const canDelete = person && !personIsUsed(person.id);
  showEditor(editorFrame(person ? 'Editar participante' : 'Adicionar participante',
    person && !canDelete ? 'Para excluir esta pessoa, retire sua participação e seus pagamentos das despesas.' : '',
    field('Nome do participante', 'name', person?.name, 'maxlength="56" placeholder="Ex.: Marina Santos" required autofocus'),
    person ? 'Salvar alterações' : 'Adicionar',
    canDelete ? button('Excluir', 'trash-2', 'delete-person', 'danger-quiet', `data-id="${esc(person.id)}"`) : ''), data => {
    const name = data.get('name').trim();
    if (!name) return 'Informe o nome do participante.';
    const duplicate = trip().participants.some(item => item.id !== person?.id &&
      item.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'));
    if (duplicate) return 'Já existe um participante com esse nome.';
    if (person) {
      const existing = trip().participants.find(item => item.id === person.id);
      if (!existing) return 'Este participante foi removido. Feche a edição e tente novamente.';
      existing.name = name;
    } else {
      trip().participants.push({ id: id(), name, color: trip().participants.length % 6 });
    }
    if (!continueExpense) editor.close();
    refresh(person ? 'Participante atualizado.' : 'Participante adicionado.');
    if (continueExpense) openExpense();
  });
}

function openExpense(expense) {
  const item = trip();
  if (!item.participants.length) {
    openPerson(null, true);
    return;
  }

  const editable = expense?.participantIds ?? item.participants.map(person => person.id);
  const options = item.participants.map(person => `<option value="${esc(person.id)}" ${expense?.payerId === person.id ? 'selected' : ''}>${esc(person.name)}</option>`).join('');
  const categoryOptions = Object.entries(categories).map(([key, type]) => `<option value="${key}" ${expense?.category === key ? 'selected' : ''}>${type.label}</option>`).join('');
  showEditor(editorFrame(expense ? 'Editar despesa' : 'Nova despesa', '',
    `${field('Descrição', 'description', expense?.description, 'maxlength="100" placeholder="Ex.: Almoço em grupo" required autofocus')}
      <div class="form-grid">${field('Valor (R$)', 'amount', expense ? (expense.cents / 100).toFixed(2).replace('.', ',') : '', 'inputmode="decimal" placeholder="0,00" required')}
      ${field('Data', 'date', expense?.date ?? localToday(), 'type="date" required')}</div>
      <div class="form-grid">${selectField('Categoria', 'category', categoryOptions)}${selectField('Quem pagou', 'payer', options)}</div>
      <fieldset class="split-field">
        <legend>Quem participa do rateio</legend>
        <div class="split-controls"><span id="split-count"></span><button type="button" class="text-button" data-action="toggle-split"></button></div>
        <div class="split-grid">${item.participants.map(person => `<label class="split-option">
          <input type="checkbox" name="share" value="${esc(person.id)}" ${editable.includes(person.id) ? 'checked' : ''}>
          ${avatar(person, 'small')}<span class="split-name">${esc(person.name)}</span><span class="split-amount"></span>
        </label>`).join('')}</div>
      </fieldset>`,
    expense ? 'Salvar alterações' : 'Salvar despesa',
    expense ? button('Excluir', 'trash-2', 'delete-expense', 'danger-quiet', `data-id="${esc(expense.id)}"`) : ''), (data, form) => {
    const description = data.get('description').trim();
    const cents = parseAmount(data.get('amount'));
    const date = data.get('date');
    const payerId = data.get('payer');
    const participantIds = data.getAll('share');
    const personIds = new Set(trip().participants.map(person => person.id));
    if (!description) return 'Informe a descrição da despesa.';
    if (cents === null) return 'Informe um valor válido acima de R$ 0,00, com até duas casas decimais.';
    if (!date || !form.elements.date.validity.valid) return 'Informe uma data válida.';
    if (!participantIds.length) return 'Selecione pelo menos uma pessoa para o rateio.';
    if (!personIds.has(payerId) || participantIds.some(personId => !personIds.has(personId))) {
      return 'A lista de participantes mudou. Feche a edição e tente novamente.';
    }
    if (!Number.isSafeInteger(report.total - (expense?.cents ?? 0) + cents)) return 'O total da viagem ultrapassa o limite em centavos.';
    const record = { id: expense?.id ?? id(), description, cents, date, category: data.get('category'), payerId, participantIds };
    if (expense) {
      const index = trip().expenses.findIndex(item => item.id === expense.id);
      if (index < 0) return 'Esta despesa foi removida. Feche a edição e tente novamente.';
      trip().expenses[index] = record;
    } else {
      trip().expenses.push(record);
      query = '';
      category = '';
    }
    editor.close();
    refresh(expense ? 'Despesa atualizada.' : 'Despesa registrada.');
  });
  updateSplit();
}

function updateSplit() {
  const boxes = [...editor.querySelectorAll('[name="share"]')];
  if (!boxes.length) return;
  const included = boxes.filter(box => box.checked).map(box => box.value);
  const amount = parseAmount(editor.querySelector('[name="amount"]').value);
  const preview = new Map(included.length && amount !== null
    ? splitEqually(amount, included).map(share => [share.id, share.cents]) : []);
  editor.querySelector('#split-count').textContent = `${included.length} de ${boxes.length} selecionadas`;
  editor.querySelector('[data-action="toggle-split"]').textContent = included.length === boxes.length ? 'Desmarcar todas' : 'Selecionar todas';
  for (const box of boxes) {
    box.closest('label').querySelector('.split-amount').textContent = preview.has(box.value) ? brl(preview.get(box.value)) : '';
  }
}

function confirmDeletion(kind, record) {
  const isExpense = kind === 'expense';
  if (!record || (!isExpense && personIsUsed(record.id))) return;
  const label = isExpense ? record.description : record.name;
  showEditor(editorFrame(isExpense ? 'Excluir despesa?' : 'Excluir participante?', '',
    `<p class="confirm-text">Excluir <strong>${esc(label)}</strong> desta viagem?</p>`, 'Confirmar exclusão'), () => {
    if (!isExpense && personIsUsed(record.id)) return 'Este participante aparece em uma despesa e não pode ser excluído.';
    const key = isExpense ? 'expenses' : 'participants';
    trip()[key] = trip()[key].filter(item => item.id !== record.id);
    editor.close();
    refresh(isExpense ? 'Despesa excluída.' : 'Participante excluído.');
  });
}

function exportSummary() {
  if (!transfers) return;
  const item = trip();
  const decimal = cents => (cents / 100).toFixed(2).replace('.', ',');
  const people = new Map(report.people.map(person => [person.id, person.name]));
  const rows = [
    ['Tipo', 'Viagem', 'Data', 'Descrição', 'Categoria', 'De / Participante', 'Para / Pagador', 'Pessoas no rateio', 'Valor (R$)', 'Pagou (R$)', 'Cota (R$)', 'Saldo (R$)'],
    ['Total', item.name, '', item.destination, '', '', '', '', decimal(report.total)],
    ...item.expenses.map(expense => [
      'Despesa', item.name, expense.date, expense.description, categories[expense.category].label,
      '', people.get(expense.payerId), expense.participantIds.map(personId => people.get(personId)).join(', '), decimal(expense.cents),
    ]),
    ...report.people.map(person => ['Saldo', item.name, '', '', '', person.name, '', '', '', decimal(person.paid), decimal(person.share), decimal(person.balance)]),
    ...transfers.map(transfer => ['Transferência sugerida', item.name, '', '', '', people.get(transfer.from), people.get(transfer.to), '', decimal(transfer.cents)]),
  ];
  function csvCell(value, column) {
    const cell = String(value ?? '');
    const isAmount = column >= 8 && /^-?\d+,\d{2}$/.test(cell);
    const safe = !isAmount && /^[\s\u0000-\u001f]*[=+\-@\t\r]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  const csv = rows.map(row => Array.from({ length: 12 }, (_, column) => csvCell(row[column], column)).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
  const download = document.createElement('a');
  const slug = item.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  download.href = url;
  download.download = `rachatrip-${slug || 'viagem'}.csv`;
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  notify('Resumo exportado.');
}

const actions = {
  navigate: target => navigate(target.dataset.view),
  'trip-menu': () => {
    if (matchMedia('(min-width: 801px)').matches) {
      document.querySelector('.trip-option.current')?.focus();
      return;
    }
    drawerOpen = !drawerOpen;
    render();
    document.querySelector(drawerOpen ? '.sidebar .trip-option.current' : '.mobile-crumb button')?.focus();
  },
  'select-trip': target => {
    state.activeId = target.dataset.id;
    persist();
    calculate();
    navigate('overview');
  },
  'new-trip': () => openTrip(),
  'edit-trip': () => openTrip(trip()),
  'new-person': () => openPerson(),
  'edit-person': target => openPerson(trip().participants.find(person => person.id === target.dataset.id)),
  'delete-person': target => confirmDeletion('person', trip().participants.find(person => person.id === target.dataset.id)),
  'new-expense': () => openExpense(),
  'edit-expense': target => openExpense(trip().expenses.find(expense => expense.id === target.dataset.id)),
  'delete-expense': target => confirmDeletion('expense', trip().expenses.find(expense => expense.id === target.dataset.id)),
  'close-editor': () => editor.close(),
  'toggle-split': () => {
    const boxes = [...editor.querySelectorAll('[name="share"]')];
    const selectAll = boxes.some(box => !box.checked);
    for (const box of boxes) box.checked = selectAll;
    updateSplit();
  },
  'retry-solver': () => { calculate(); render(); },
  export: exportSummary,
};

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]');
  if (target) actions[target.dataset.action]?.(target);
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && drawerOpen && !editor.open) actions['trip-menu']();
});
editor.addEventListener('input', updateSplit);
editor.addEventListener('close', () => {
  if (dialogTrigger?.isConnected) dialogTrigger.focus();
  dialogTrigger = null;
});

root.addEventListener('input', event => {
  if (event.target.id !== 'expense-search') return;
  query = event.target.value;
  document.querySelector('#expense-list').innerHTML = expenseRows();
});
root.addEventListener('change', event => {
  if (event.target.id !== 'category-filter') return;
  category = event.target.value;
  document.querySelector('#expense-list').innerHTML = expenseRows();
});

window.addEventListener('storage', event => {
  if (event.key !== storageKey) return;
  const activeId = state.activeId;
  state = restore(event.newValue);
  if (state.trips.some(item => item.id === activeId)) state.activeId = activeId;
  calculate();
  render();
});

calculate();
render();
