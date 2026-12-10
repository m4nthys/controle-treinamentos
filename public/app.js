// Controle de Treinamentos — front-end (vanilla JS, sem build)
import { mockApi, mockFileUrl, resetDemo } from './mock-api.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtH = (n) => (Math.round((n || 0) * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const fmtD = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');
const fmtDT = (d) => (d ? `${fmtD(d)} ${d.slice(11, 16)}` : '—');
const initials = (n) => n.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* ignore */ } },
};

const S = { me: null, cats: [], year: String(new Date().getFullYear()), prefill: null, demo: false };

// Sem servidor (ex.: GitHub Pages) → usa a API simulada no navegador.
async function detectMode() {
  try {
    const r = await fetch('/api/users', { headers: { Accept: 'application/json' } });
    S.demo = !(r.ok && (r.headers.get('content-type') || '').includes('application/json'));
  } catch { S.demo = true; }
}

async function api(url, { method = 'GET', body } = {}) {
  if (S.demo) return mockApi(url, { method, body }, S.me?.id);
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-User-Id': S.me?.id ?? '' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Erro ${r.status}`);
  return data;
}
const fileUrl = (id) => (S.demo ? mockFileUrl(id) : `/api/files/${id}?uid=${S.me.id}`);

function toast(msg, err = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), err ? 5000 : 3200);
}

function modal({ title, body, footer = '', wide = false }) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" style="${wide ? 'max-width:720px' : ''}" role="dialog" aria-modal="true">
    <div class="modal-h"><h2>${esc(title)}</h2><button class="x" data-close aria-label="Fechar">×</button></div>
    <div class="modal-b">${body}</div>${footer ? `<div class="modal-f">${footer}</div>` : ''}</div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  return { el: bg, close };
}

// ---------- ícones ----------
const gem = (color) => `<svg class="gem" viewBox="0 0 32 32" aria-hidden="true">
  <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="${color}"/>
  <polygon points="16,2 28,9 16,14 4,9" fill="#fff" opacity=".35"/>
  <polygon points="16,14 28,9 28,23 16,30" fill="#000" opacity=".12"/>
  <polygon points="10,11 16,8 22,11 16,14" fill="#fff" opacity=".45"/></svg>`;
const ICONS = { dashboard: '◧', painel: '◧', treinamentos: '☰', enviar: '⇪', aprovacoes: '✓', lancar: '＋', importar: '⇧', funcionarios: '👥', categorias: '⚙' };
const sourceLabel = (t) => (t.source !== 'hr' ? '' : String(t.batch_id || '').startsWith('import-') ? 'Importado por planilha' : 'Lançado pelo RH');

// ---------- regras / textos ----------
function ruleText(c) {
  const min = c.min ?? c.min_hours, max = c.max ?? c.max_hours;
  if (min == null && max == null) return 'Sem limite de pontuação';
  if (min == null || min === 0) return `Sem mínimo · máx. ${fmtH(max)} MDUs`;
  if (max == null) return `Mín. ${fmtH(min)} MDUs · sem máximo`;
  return `Mín. ${fmtH(min)} · máx. ${fmtH(max)} MDUs`;
}
function statusPill(c) {
  if (c.status === 'below') return `<span class="pill warn">Faltam ${fmtH(c.missing)} MDUs para o mínimo</span>`;
  if (c.status === 'max') return `<span class="pill info">Máximo atingido${c.excess > 0 ? ` · ${fmtH(c.excess)} excedente(s) não contam` : ''}</span>`;
  if (c.status === 'ok') return `<span class="pill good">${c.min ? 'Mínimo atingido' : 'Dentro do limite'}</span>`;
  return `<span class="pill neutral">Sem regra de pontuação</span>`;
}
const STATUS = {
  pending: '<span class="pill warn">Em análise</span>',
  approved: '<span class="pill good">Aprovado</span>',
  rejected: '<span class="pill bad">Recusado</span>',
};
const catTag = (t) => `<span class="tag"><span class="dot" style="background:${t.category_color}"></span>${esc(t.category_name)}</span>`;
const catOptions = (sel = '') => `<option value="">Todas as categorias</option>` + S.cats.map((c) => `<option value="${c.id}" ${String(sel) === String(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

// ---------- app ----------
async function boot() {
  await detectMode();
  const uid = store.get('uid');
  if (uid) {
    S.me = { id: uid };
    try { S.me = await api('/api/me'); } catch { S.me = null; store.set('uid', null); }
  }
  if (S.me) await loadRef();
  window.addEventListener('hashchange', route);
  route();
}

// dados de referência: categorias e meta anual
async function loadRef() {
  [S.cats, S.goal] = await Promise.all([api('/api/categories'), api('/api/settings').then((s) => s.annualGoal)]);
}

// tooltip simples para os gráficos: qualquer elemento com data-tip
document.addEventListener('mousemove', (e) => {
  let tip = document.getElementById('tip');
  if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; document.body.appendChild(tip); }
  const el = e.target.closest?.('[data-tip]');
  if (!el) { tip.style.display = 'none'; return; }
  tip.textContent = el.dataset.tip;
  tip.style.display = 'block';
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(e.clientX + 14, innerWidth - w - 8) + 'px';
  tip.style.top = (e.clientY + 14 + h > innerHeight ? e.clientY - h - 10 : e.clientY + 14) + 'px';
});

async function renderLogin() {
  const users = await api('/api/users');
  const hr = users.filter((u) => u.role === 'hr');
  const emps = users.filter((u) => u.role === 'employee');
  $('#app').innerHTML = `<div class="login"><div class="card">
    <span class="proto">PROTÓTIPO</span>
    <h1>Controle de Treinamentos</h1>
    <p class="muted">Escolha um perfil para entrar. Na versão final, o acesso será pelo login corporativo.</p>
    <div class="label" style="margin-top:20px">Recursos Humanos</div>
    <div class="opts">${hr.map((u) => `<button class="opt" data-uid="${u.id}"><span class="avatar">${initials(u.name)}</span><span><b>${esc(u.name)}</b><br><span class="muted small">${esc(u.email)} · RH</span></span></button>`).join('')}</div>
    <div class="label" style="margin-top:20px">Funcionário</div>
    <div class="row" style="margin-top:8px">
      <select id="emp-sel" style="flex:1">${emps.map((u) => `<option value="${u.id}">${esc(u.name)} — ${esc(u.area || '')}</option>`).join('')}</select>
      <button class="btn primary" id="emp-go">Entrar</button>
    </div>
    ${S.demo ? `<div class="alert info" style="margin-top:22px"><b>Modo demonstração.</b> Os dados são fictícios e ficam salvos apenas neste navegador — fique à vontade para testar.
      <div style="margin-top:8px"><button class="btn sm" id="demo-reset">Restaurar dados de exemplo</button></div></div>` : ''}
  </div></div>`;
  $('#demo-reset')?.addEventListener('click', () => {
    if (!confirm('Apagar tudo o que foi feito neste navegador e voltar aos dados de exemplo?')) return;
    resetDemo();
    toast('Dados de exemplo restaurados.');
  });
  const enter = async (id) => {
    store.set('uid', id);
    S.me = { id };
    S.me = await api('/api/me');
    await loadRef();
    location.hash = S.me.role === 'hr' ? '#/painel' : '#/dashboard';
    route();
  };
  $$('.opt').forEach((b) => b.addEventListener('click', () => enter(b.dataset.uid)));
  $('#emp-go').addEventListener('click', () => enter($('#emp-sel').value));
}

function navItems() {
  if (S.me.role === 'hr') return [
    ['painel', 'Painel geral'],
    ['aprovacoes', 'Aprovações', S.me.pendingCount],
    ['lancar', 'Lançar treinamento'],
    ['importar', 'Importar planilha'],
    ['treinamentos', 'Todos os treinamentos'],
    ['funcionarios', 'Funcionários'],
    ['categorias', 'Categorias e regras'],
  ];
  return [
    ['dashboard', 'Meu progresso'],
    ['treinamentos', 'Meus treinamentos', S.me.pendingCount],
    ['enviar', 'Enviar certificado'],
  ];
}

function renderShell(active) {
  if (!$('.shell')) {
    $('#app').innerHTML = `<div class="shell"><aside class="side">
      <div class="brand"><span class="logo"><svg width="20" height="20" viewBox="0 0 32 32"><path d="M4 12l12-6 12 6-12 6z M9 15v6c0 2 3.5 4 7 4s7-2 7-4v-6" fill="none" stroke="white" stroke-width="2.4" stroke-linejoin="round"/></svg></span>Treinamentos</div>
      <nav class="nav"></nav>
      <div class="who"></div></aside><main class="main" id="main"></main></div>`;
  }
  $('.nav').innerHTML = navItems().map(([k, label, badge]) => `<a href="#/${k}" class="${k === active || (active === 'funcionario' && k === 'funcionarios') ? 'active' : ''}"><span class="ico">${ICONS[k]}</span>${label}${badge ? `<span class="badge">${badge}</span>` : ''}</a>`).join('');
  $('.who').innerHTML = `<span class="role">${S.me.role === 'hr' ? 'Recursos Humanos' : 'Funcionário'}</span><b>${esc(S.me.name)}</b><span class="small">${esc(S.me.email)}</span><button id="logout">Trocar usuário</button>${S.demo ? '<div class="small" style="margin-top:8px;color:#8b95ad">Modo demonstração · dados salvos neste navegador</div>' : ''}`;
  $('#logout').onclick = () => { store.set('uid', null); S.me = null; location.hash = ''; route(); };
}

async function refreshMe() {
  S.me = await api('/api/me');
  const active = location.hash.slice(2).split(/[/?]/)[0];
  renderShell(active);
}

async function route() {
  if (!S.me) { $('#app').innerHTML = ''; return renderLogin(); }
  const [p, qs] = location.hash.slice(1).split('?');
  const parts = p.split('/').filter(Boolean);
  const views = S.me.role === 'hr'
    ? { painel: vHrDashboard, aprovacoes: vApprovals, lancar: vLaunch, importar: vImport, treinamentos: vAllTrainings, funcionarios: vEmployees, funcionario: vEmployee, categorias: vCategories }
    : { dashboard: vDashboard, treinamentos: vMyTrainings, enviar: vSubmit };
  const v = views[parts[0]];
  if (!v) { location.hash = S.me.role === 'hr' ? '#/painel' : '#/dashboard'; return; }
  renderShell(parts[0]);
  const main = $('#main');
  main.innerHTML = '<div class="loading">Carregando…</div>';
  window.scrollTo(0, 0);
  try { await v(main, parts.slice(1), new URLSearchParams(qs || '')); }
  catch (e) { main.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
}

// ---------- progresso (compartilhado) ----------
function yearSelect(years, id = 'year') {
  return `<label class="row small muted">Ano <select id="${id}" style="width:auto">${years.map((y) => `<option ${y === S.year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>`;
}

function catCard(c) {
  const scale = c.max ?? Math.max(c.min || 0, c.approved + c.pending, 10) * 1.25;
  const fillW = Math.min(c.approved, scale) / scale * 100;
  const pendW = Math.min(c.pending, Math.max(0, scale - c.approved)) / scale * 100;
  const minPos = c.min ? (c.min / scale) * 100 : null;
  return `<div class="card cat">
    <div class="cat-head">${gem(c.color)}<div><div class="cat-name">${esc(c.name)}</div><div class="cat-rule">${ruleText(c)}</div></div>
      <div class="cat-hours">${fmtH(c.approved)}${c.max != null ? `<small> / ${fmtH(c.max)}</small>` : '<small> MDUs</small>'}</div></div>
    <div class="bar" title="${fmtH(c.approved)} aprovadas${c.pending ? ` · ${fmtH(c.pending)} em análise` : ''}">
      <div class="fill" style="width:${fillW}%;background:${c.color}"></div>
      ${pendW > 0 ? `<div class="pend" style="left:${fillW}%;width:${pendW}%;background-color:${c.color}"></div>` : ''}
      ${minPos != null ? `<div class="mark" style="left:calc(${minPos}% - 1px)" title="Mínimo: ${fmtH(c.min)}"></div>` : ''}
    </div>
    <div class="bar-scale"><span>0</span>${minPos != null ? `<span class="min-lbl" style="left:${minPos}%">mín. ${fmtH(c.min)}</span>` : ''}<span>${c.max != null ? 'máx. ' + fmtH(c.max) : ''}</span></div>
    <div class="row">${statusPill(c)}${c.pending ? `<span class="pill neutral">+${fmtH(c.pending)} em análise</span>` : ''}</div>
  </div>`;
}

function goalStatusText(t) {
  if (t.metGoal) return '<span class="pill good">✓ Meta anual cumprida</span>';
  if (t.counted >= t.goal) return `<span class="pill warn">${fmtH(t.goal)} MDUs atingidos, mas falta o mínimo de: ${esc(t.minsMissing.join(', '))}</span>`;
  return `<span class="pill neutral">Faltam ${fmtH(t.missingToGoal)} MDUs</span>${t.minsMissing.length ? ` <span class="pill warn">Mínimo pendente: ${esc(t.minsMissing.join(', '))}</span>` : ''}`;
}
function cycleText(year) {
  const y = Number(year), now = new Date().getFullYear();
  if (y < now) return `Ciclo ${y} encerrado em 31/12/${y}.`;
  if (y > now) return `Ciclo ${y} ainda não iniciado.`;
  return `Ciclo ${y}: de 01/01 a 31/12. A contagem zera em 01/01/${y + 1}.`;
}

async function renderProgress(el, userId) {
  const p = await api(`/api/progress?year=${S.year}${userId ? `&userId=${userId}` : ''}`);
  const t = p.totals;
  el.innerHTML = `
    <div class="grid tiles">
      <div class="card tile span2"><div class="lbl">Meta anual ${p.year}</div>
        <div class="val">${fmtH(t.counted)}<small> / ${fmtH(t.goal)} MDUs</small><span class="goal-pct">${t.goalPct}%</span></div>
        <div class="meter big"><span style="width:${t.goalPct}%;background:${t.metGoal ? 'var(--good)' : 'var(--primary)'}"></span></div>
        <div class="row" style="margin-top:10px">${goalStatusText(t)}</div>
        <div class="sub" style="margin-top:8px">${cycleText(p.year)}${t.approved > t.counted ? ` ${fmtH(t.approved - t.counted)} MDUs aprovados acima do máximo das categorias não contam.` : ''}</div></div>
      <div class="card tile"><div class="lbl">Em análise pelo RH</div><div class="val">${fmtH(t.pending)}<small> MDUs</small></div>
        <div class="sub">Contam após aprovação</div></div>
      <div class="card tile"><div class="lbl">Aprovados no ano</div><div class="val">${fmtH(t.approved)}<small> MDUs</small></div>
        <div class="sub">Válidos para a meta: ${fmtH(t.counted)} (respeitando o máximo de cada categoria)</div></div>
    </div>
    <div class="section"><div class="row" style="margin-bottom:12px"><h2 style="margin:0">Progresso por categoria</h2><span class="spacer"></span>
      <span class="legend"><span class="row"><span style="width:2px;height:12px;background:#1c2333;display:inline-block"></span> mínimo</span><span class="row"><span style="width:18px;height:8px;border-radius:4px;background:#9aa4b8;opacity:.5;display:inline-block"></span> em análise</span></span></div>
      <div class="grid cats">${p.categories.map(catCard).join('')}</div></div>`;
  return p;
}

// ---------- tabela de treinamentos (compartilhada) ----------
function trainingsTable(rows, { showUser = false, selectable = false, actions = () => '', empty = 'Nenhum treinamento encontrado.' } = {}) {
  if (!rows.length) return `<div class="table-wrap"><div class="empty">${empty}</div></div>`;
  const allPending = rows.every((r) => r.status === 'pending');
  const total = rows.filter((r) => allPending || r.status === 'approved').reduce((s, r) => s + r.hours, 0);
  const compact = showUser; // nas visões do RH a categoria fica junto do nome do curso
  return `<div class="table-wrap"><table><thead><tr>
    ${selectable ? '<th style="width:36px"><input type="checkbox" data-all aria-label="Selecionar todos"></th>' : ''}
    ${showUser ? '<th>Funcionário</th>' : ''}
    ${compact ? '' : '<th>Classificação</th>'}<th>${compact ? 'Treinamento' : 'Nome do curso / certificação'}</th><th class="num">Horas</th><th>Conclusão</th><th>Status</th><th>Certificado</th><th></th>
  </tr></thead><tbody>
  ${rows.map((t) => `<tr data-id="${t.id}">
    ${selectable ? `<td><input type="checkbox" data-sel value="${t.id}" aria-label="Selecionar"></td>` : ''}
    ${showUser ? `<td><div class="row" style="flex-wrap:nowrap"><span class="avatar">${initials(t.user_name)}</span><div><a href="#/funcionario/${t.user_id}">${esc(t.user_name)}</a><div class="small muted">${esc(t.user_email)}</div></div></div></td>` : ''}
    ${compact ? '' : `<td>${catTag(t)}</td>`}
    <td>${compact ? `<div class="small" style="margin-bottom:2px">${catTag(t)}</div>` : ''}<a href="javascript:void 0" data-detail="${t.id}"><b>${esc(t.name)}</b></a><div class="small muted">${esc(t.institution || '')}${t.source === 'hr' ? `${t.institution ? ' · ' : ''}${sourceLabel(t)}` : ''}</div>
      ${t.status === 'rejected' && t.rejection_reason ? `<div class="reason">Motivo: ${esc(t.rejection_reason)}</div>` : ''}</td>
    <td class="num"><b>${fmtH(t.hours)}</b></td>
    <td class="nowrap">${fmtD(t.completion_date)}</td>
    <td>${STATUS[t.status]}</td>
    <td>${t.has_cert ? `<a href="${fileUrl(t.id)}" target="_blank" rel="noopener">Ver arquivo</a>` : '<span class="muted small">—</span>'}</td>
    <td class="right nowrap">${actions(t)}</td>
  </tr>`).join('')}
  </tbody></table></div>
  <div class="table-foot"><span>${rows.length} registro(s)</span><span>${allPending ? 'Total em análise' : 'Total aprovado na lista'}: <b>${fmtH(total)} horas</b></span></div>`;
}

function showDetail(t) {
  modal({
    title: t.name,
    wide: true,
    body: `<dl class="kv">
      <dt>Funcionário</dt><dd>${esc(t.user_name)} <span class="muted">(${esc(t.user_email)})</span></dd>
      <dt>Classificação</dt><dd>${catTag(t)}</dd>
      <dt>Instituição</dt><dd>${esc(t.institution || '—')}</dd>
      <dt>Descrição</dt><dd>${esc(t.description || '—')}</dd>
      <dt>Quantidade de horas</dt><dd><b>${fmtH(t.hours)}</b></dd>
      <dt>Data de conclusão</dt><dd>${fmtD(t.completion_date)}</dd>
      <dt>Origem</dt><dd>${t.source === 'hr' ? `${sourceLabel(t)} (${esc(t.creator_name || '')})` : 'Enviado pelo funcionário'} em ${fmtDT(t.created_at)}</dd>
      <dt>Status</dt><dd>${STATUS[t.status]} ${t.reviewer_name && t.source !== 'hr' ? `<span class="small muted">por ${esc(t.reviewer_name)} em ${fmtDT(t.reviewed_at)}</span>` : ''}</dd>
      ${t.rejection_reason ? `<dt>Justificativa</dt><dd style="color:var(--bad)">${esc(t.rejection_reason)}</dd>` : ''}
      <dt>Certificado</dt><dd>${t.has_cert ? `<a href="${fileUrl(t.id)}" target="_blank" rel="noopener">${esc(t.cert_name)}</a>` : '—'}</dd>
    </dl>`,
  });
}

function wireTable(container, rows, onSelChange) {
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  container.addEventListener('click', (e) => {
    const d = e.target.closest('[data-detail]');
    if (d) { e.preventDefault(); showDetail(byId.get(d.dataset.detail)); }
  });
  const all = $('[data-all]', container);
  const sels = $$('[data-sel]', container);
  const update = () => {
    sels.forEach((c) => c.closest('tr').classList.toggle('selected', c.checked));
    if (all) { const n = sels.filter((c) => c.checked).length; all.checked = n && n === sels.length; all.indeterminate = n > 0 && n < sels.length; }
    onSelChange?.(sels.filter((c) => c.checked).map((c) => Number(c.value)));
  };
  all?.addEventListener('change', () => { sels.forEach((c) => (c.checked = all.checked)); update(); });
  sels.forEach((c) => c.addEventListener('change', update));
  return byId;
}

// =================== FUNCIONÁRIO ===================
async function vDashboard(main) {
  main.innerHTML = `<div class="page-head"><div><h1>Olá, ${esc(S.me.name.split(' ')[0])}</h1><p>Acompanhe seu progresso de treinamentos (1 hora = 1 MDU).</p></div>
    <div class="row"><span id="ysel"></span><a class="btn primary" href="#/enviar">⇪ Enviar certificado</a></div></div>
    <div id="prog"></div>
    <div class="section"><div class="row" style="margin-bottom:12px"><h2 style="margin:0">Treinamentos recentes</h2><span class="spacer"></span><a href="#/treinamentos">Ver todos →</a></div><div id="recent"></div></div>`;
  const load = async () => {
    const p = await renderProgress($('#prog'), null);
    $('#ysel').innerHTML = yearSelect(p.years);
    $('#year').onchange = (e) => { S.year = e.target.value; load(); };
    const rows = (await api(`/api/trainings?year=${S.year}`)).slice(0, 6);
    $('#recent').innerHTML = trainingsTable(rows, { empty: 'Nenhum treinamento neste ano.' });
    wireTable($('#recent'), rows);
  };
  await load();
}

async function vMyTrainings(main) {
  main.innerHTML = `<div class="page-head"><div><h1>Meus treinamentos</h1><p>Todos os treinamentos lançados para você, enviados por você ou pelo RH.</p></div>
    <a class="btn primary" href="#/enviar">⇪ Enviar certificado</a></div>
    <div class="filters">
      <input type="search" id="f-q" placeholder="Buscar pelo nome do treinamento…">
      <select id="f-cat">${catOptions()}</select>
      <select id="f-status"><option value="">Todos os status</option><option value="approved">Aprovado</option><option value="pending">Em análise</option><option value="rejected">Recusado</option></select>
      <select id="f-year"><option value="">Todos os anos</option></select>
    </div><div id="list"></div>`;
  const years = (await api('/api/progress')).years;
  $('#f-year').innerHTML += years.map((y) => `<option>${y}</option>`).join('');
  const load = async () => {
    const qs = new URLSearchParams({ q: $('#f-q').value, categoryId: $('#f-cat').value, status: $('#f-status').value, year: $('#f-year').value });
    const rows = await api('/api/trainings?' + qs);
    $('#list').innerHTML = trainingsTable(rows, {
      actions: (t) => t.status === 'pending' ? `<button class="btn sm bad" data-cancel="${t.id}">Cancelar envio</button>`
        : t.status === 'rejected' ? `<button class="btn sm" data-resend="${t.id}">Corrigir e reenviar</button>` : '',
    });
    const byId = wireTable($('#list'), rows);
    $$('[data-cancel]').forEach((b) => (b.onclick = async () => {
      if (!confirm('Cancelar este envio?')) return;
      try { await api('/api/trainings/' + b.dataset.cancel, { method: 'DELETE' }); toast('Envio cancelado.'); load(); refreshMe(); } catch (e) { toast(e.message, true); }
    }));
    $$('[data-resend]').forEach((b) => (b.onclick = () => { S.prefill = byId.get(b.dataset.resend); location.hash = '#/enviar'; }));
  };
  $('#f-q').addEventListener('input', debounce(load));
  ['#f-cat', '#f-status', '#f-year'].forEach((s) => $(s).addEventListener('change', load));
  await load();
}

function fileInput(el, { required }) {
  let file = null;
  const render = () => {
    el.innerHTML = file
      ? `<div class="file-chip"><span>📄</span><div style="flex:1;min-width:0"><b style="word-break:break-all">${esc(file.name)}</b><div class="small muted">${(file.size / 1024).toFixed(0)} KB</div></div><button type="button" class="btn sm" data-rm>Remover</button></div>`
      : `<div class="drop" tabindex="0" role="button"><b>Clique para anexar</b> ou arraste o arquivo aqui<div class="small" style="margin-top:4px">PDF, JPG ou PNG · até 10 MB · somente UM documento${required ? '' : ' · opcional'}</div></div>
         <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*" hidden>`;
    if (file) { $('[data-rm]', el).onclick = () => { file = null; render(); }; return; }
    const drop = $('.drop', el), inp = $('input', el);
    const set = (f) => {
      if (!f) return;
      if (f.size > 10 * 1024 * 1024) return toast('Arquivo muito grande (máx. 10 MB).', true);
      if (!/pdf|png|jpe?g|webp/i.test(f.type)) return toast('Envie um PDF, JPG ou PNG.', true);
      file = f; render();
    };
    drop.onclick = () => inp.click();
    drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
    inp.onchange = () => set(inp.files[0]);
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length > 1) toast('Anexe somente UM documento.', true); set(e.dataTransfer.files[0]); };
  };
  render();
  return {
    get: () => file,
    reset: () => { file = null; render(); },
    read: () => new Promise((res, rej) => {
      if (!file) return res(null);
      const r = new FileReader();
      r.onload = () => res({ name: file.name, type: file.type === 'image/jpg' ? 'image/jpeg' : file.type, data: String(r.result).split(',')[1] });
      r.onerror = rej;
      r.readAsDataURL(file);
    }),
  };
}

function catRadios(name, sel) {
  return `<div class="radios">${S.cats.map((c) => `<label class="radio ${String(sel) === String(c.id) ? 'sel' : ''}"><input type="radio" name="${name}" value="${c.id}" ${String(sel) === String(c.id) ? 'checked' : ''}>
    <span class="dot" style="background:${c.color}"></span>${esc(c.name)}<span class="rule">${ruleText(c)}</span></label>`).join('')}</div>`;
}
function wireRadios(root) {
  $$('.radio input', root).forEach((r) => r.addEventListener('change', () => $$('.radio', root).forEach((l) => l.classList.toggle('sel', $('input', l).checked))));
}

async function vSubmit(main) {
  const pf = S.prefill; S.prefill = null;
  main.innerHTML = `<div class="page-head"><div><h1>Enviar certificado</h1><p>Cadastro de certificação técnica, horas/aula de inglês (cursos externos) ou certificado de conclusão de curso.</p></div></div>
  <div class="split"><form class="card" id="f" novalidate>
    <div class="alert warn" style="margin-bottom:18px"><b>Atenção:</b> cadastrar somente um certificado/comprovante por vez.</div>
    ${pf ? `<div class="alert bad" style="margin-bottom:18px"><b>Reenvio de item recusado.</b> Motivo: ${esc(pf.rejection_reason || '')}</div>` : ''}
    <div class="two">
      <div class="field"><label>Nome completo</label><input type="text" value="${esc(S.me.name)}" readonly></div>
      <div class="field"><label>E-mail Marlabs</label><input type="email" value="${esc(S.me.email)}" readonly></div>
    </div>
    <div class="field"><span class="label"><span class="req">*</span> Classificação</span>${catRadios('cat', pf?.category_id)}</div>
    <div class="field"><label for="name"><span class="req">*</span> Nome do curso / certificação</label><input type="text" id="name" maxlength="200" value="${esc(pf?.name || '')}"></div>
    <div class="field"><label for="inst"><span class="req">*</span> Qual o nome da instituição de ensino ou plataforma em que você realizou o curso?</label><input type="text" id="inst" maxlength="200" value="${esc(pf?.institution || '')}"></div>
    <div class="field"><label for="desc">Descrição</label><textarea id="desc" maxlength="2000">${esc(pf?.description || '')}</textarea></div>
    <div class="two">
      <div class="field"><label for="hours"><span class="req">*</span> Quantidade de horas</label><input type="text" id="hours" inputmode="decimal" placeholder="Ex.: 1,5" value="${pf ? fmtH(pf.hours) : ''}"></div>
      <div class="field"><label for="date">Data de conclusão</label><input type="date" id="date" max="${new Date().toISOString().slice(0, 10)}" value="${pf?.completion_date || ''}"></div>
    </div>
    <div class="field"><span class="label"><span class="req">*</span> Certificado</span><div id="file"></div></div>
    <div class="row"><button class="btn primary" id="send" type="submit">Enviar para aprovação</button><a class="btn" href="#/dashboard">Cancelar</a></div>
  </form>
  <div class="card"><h2>Como funciona</h2>
    <ol class="muted" style="padding-left:18px;line-height:1.7;margin:0">
      <li>Você envia o certificado com a quantidade de horas.</li>
      <li>O RH analisa e aprova ou recusa (com justificativa).</li>
      <li>Após aprovado, as horas entram no seu progresso (1 hora = 1 MDU).</li>
      <li>Horas acima do máximo da categoria não são contabilizadas.</li>
      <li>A meta anual é de <b>${fmtH(S.goal)} MDUs</b>, respeitando o mínimo de cada categoria. A contagem zera todo 1º de janeiro.</li>
    </ol>
    <h2 style="margin-top:20px">Regras por categoria</h2>
    ${S.cats.map((c) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line);flex-wrap:nowrap">${gem(c.color)}<span style="flex:1">${esc(c.name)}</span><span class="small muted nowrap">${ruleText(c)}</span></div>`).join('')}
  </div></div>`;
  wireRadios(main);
  const fi = fileInput($('#file'), { required: true });
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#send');
    try {
      const cat = $('input[name=cat]:checked');
      if (!cat) throw new Error('Selecione a classificação.');
      if (!$('#name').value.trim()) throw new Error('Informe o nome do curso/certificação.');
      if (!$('#inst').value.trim()) throw new Error('Informe a instituição ou plataforma.');
      if (!$('#hours').value.trim()) throw new Error('Informe a quantidade de horas.');
      if (!fi.get()) throw new Error('Anexe o certificado (campo obrigatório).');
      btn.disabled = true; btn.textContent = 'Enviando…';
      await api('/api/trainings', { method: 'POST', body: {
        categoryId: cat.value, name: $('#name').value, institution: $('#inst').value, description: $('#desc').value,
        hours: $('#hours').value, completionDate: $('#date').value, file: await fi.read(),
      } });
      toast('Certificado enviado! Aguarde a análise do RH.');
      await refreshMe();
      location.hash = '#/treinamentos';
    } catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = 'Enviar para aprovação'; }
  });
}

// =================== RH ===================
function rejectModal(ids, done) {
  const m = modal({
    title: ids.length > 1 ? `Recusar ${ids.length} envios` : 'Recusar envio',
    body: `<div class="field" style="margin:0"><label for="why"><span class="req">*</span> Justificativa <span class="hint">(será exibida ao funcionário)</span></label>
      <textarea id="why" placeholder="Ex.: Certificado sem carga horária. Reenvie um comprovante com as horas." autofocus></textarea>
      <div class="row" style="margin-top:4px">${['Certificado ilegível', 'Carga horária não informada', 'Categoria incorreta', 'Certificado duplicado', 'Treinamento fora do período'].map((s) => `<button type="button" class="btn sm" data-sug="${s}">${s}</button>`).join('')}</div></div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn bad" id="do-reject">Recusar</button>`,
  });
  setTimeout(() => $('#why', m.el).focus(), 30);
  $$('[data-sug]', m.el).forEach((b) => (b.onclick = () => { const w = $('#why', m.el); w.value = w.value ? `${w.value} ${b.dataset.sug}.` : `${b.dataset.sug}.`; w.focus(); }));
  $('#do-reject', m.el).onclick = async () => {
    const reason = $('#why', m.el).value.trim();
    if (reason.length < 5) { toast('A justificativa é obrigatória.', true); $('#why', m.el).focus(); return; }
    try { const r = await api('/api/trainings/reject', { method: 'POST', body: { ids, reason } }); m.close(); toast(`${r.rejected} envio(s) recusado(s).`); done(); }
    catch (e) { toast(e.message, true); }
  };
}

async function approve(ids, done) {
  try { const r = await api('/api/trainings/approve', { method: 'POST', body: { ids } }); toast(`${r.approved} envio(s) aprovado(s).`); done(); }
  catch (e) { toast(e.message, true); }
}

function hrFilters({ status = false } = {}) {
  return `<div class="filters">
    <input type="search" id="f-emp" placeholder="Funcionário (nome ou e-mail)…">
    <input type="search" id="f-q" placeholder="Nome do treinamento…">
    <select id="f-cat">${catOptions()}</select>
    ${status ? `<select id="f-status"><option value="">Todos os status</option><option value="approved">Aprovado</option><option value="pending">Em análise</option><option value="rejected">Recusado</option></select>
      <select id="f-src"><option value="">Qualquer origem</option><option value="employee">Enviado pelo funcionário</option><option value="hr">Lançado pelo RH</option></select>` : ''}
  </div>`;
}
function wireHrFilters(load) {
  ['#f-emp', '#f-q'].forEach((s) => $(s)?.addEventListener('input', debounce(load)));
  ['#f-cat', '#f-status', '#f-src', '#f-year'].forEach((s) => $(s)?.addEventListener('change', load));
}
const hrQs = (extra = {}) => new URLSearchParams({ employee: $('#f-emp')?.value || '', q: $('#f-q')?.value || '', categoryId: $('#f-cat')?.value || '', ...extra });

async function vApprovals(main) {
  main.innerHTML = `<div class="page-head"><div><h1>Aprovações</h1><p>Certificados enviados pelos funcionários aguardando análise.</p></div></div>
    ${hrFilters()}<div id="bulk"></div><div id="list"></div>`;
  let sel = [];
  const renderBulk = () => {
    $('#bulk').innerHTML = sel.length ? `<div class="bulkbar"><b>${sel.length} selecionado(s)</b><span class="spacer"></span>
      <button class="btn good sm" id="b-ok">✓ Aprovar selecionados</button><button class="btn bad sm" id="b-no">✕ Recusar selecionados</button></div>` : '';
    if (sel.length) { $('#b-ok').onclick = () => approve(sel, after); $('#b-no').onclick = () => rejectModal(sel, after); }
  };
  const after = () => { load(); refreshMe(); };
  const load = async () => {
    const rows = await api('/api/trainings?' + hrQs({ status: 'pending' }));
    sel = []; renderBulk();
    $('#list').innerHTML = trainingsTable(rows, {
      showUser: true, selectable: true,
      empty: 'Nenhum envio aguardando aprovação. 🎉',
      actions: (t) => `<button class="btn good sm" data-ok="${t.id}">Aprovar</button> <button class="btn bad sm" data-no="${t.id}">Recusar</button>`,
    }).replace(/<th>Status<\/th>/, '<th>Enviado em</th>');
    // troca a coluna Status pela data de envio (todos estão pendentes)
    rows.forEach((t) => { const tr = $(`tr[data-id="${t.id}"]`); if (tr) tr.children[5].innerHTML = `<span class="nowrap">${fmtDT(t.created_at)}</span>`; });
    wireTable($('#list'), rows, (ids) => { sel = ids; renderBulk(); });
    $$('[data-ok]').forEach((b) => (b.onclick = () => approve([Number(b.dataset.ok)], after)));
    $$('[data-no]').forEach((b) => (b.onclick = () => rejectModal([Number(b.dataset.no)], after)));
  };
  wireHrFilters(load);
  await load();
}

async function vAllTrainings(main) {
  main.innerHTML = `<div class="page-head"><div><h1>Todos os treinamentos</h1><p>Consulta de todos os lançamentos (enviados por funcionários e lançados pelo RH).</p></div>
    <div class="row"><select id="f-year" style="width:auto"><option value="">Todos os anos</option></select><a class="btn primary" href="#/lancar">＋ Lançar treinamento</a></div></div>
    ${hrFilters({ status: true })}<div id="list"></div>`;
  const ov = await api('/api/overview');
  $('#f-year').innerHTML += ov.years.map((y) => `<option>${y}</option>`).join('');
  const load = async () => {
    let rows = await api('/api/trainings?' + hrQs({ status: $('#f-status').value, year: $('#f-year').value }));
    if ($('#f-src').value) rows = rows.filter((r) => r.source === $('#f-src').value);
    $('#list').innerHTML = trainingsTable(rows, {
      showUser: true,
      actions: (t) => t.status === 'pending'
        ? `<button class="btn good sm" data-ok="${t.id}">Aprovar</button> <button class="btn bad sm" data-no="${t.id}">Recusar</button>`
        : `<button class="btn sm" data-del="${t.id}" title="Excluir lançamento">Excluir</button>`,
    });
    wireTable($('#list'), rows);
    const after = () => { load(); refreshMe(); };
    $$('[data-ok]').forEach((b) => (b.onclick = () => approve([Number(b.dataset.ok)], after)));
    $$('[data-no]').forEach((b) => (b.onclick = () => rejectModal([Number(b.dataset.no)], after)));
    $$('[data-del]').forEach((b) => (b.onclick = async () => {
      if (!confirm('Excluir este lançamento? Esta ação não pode ser desfeita.')) return;
      try { await api('/api/trainings/' + b.dataset.del, { method: 'DELETE' }); toast('Lançamento excluído.'); load(); } catch (e) { toast(e.message, true); }
    }));
  };
  wireHrFilters(load);
  await load();
}

async function vLaunch(main, _parts, qs) {
  const emps = await api('/api/employees');
  const selected = new Set((qs.get('u') || '').split(',').filter(Boolean).map(Number));
  main.innerHTML = `<div class="page-head"><div><h1>Lançar treinamento</h1><p>Registre um treinamento para um ou vários funcionários de uma vez. Lançamentos do RH entram já aprovados.</p></div></div>
  <form class="split" id="f" novalidate>
    <div class="card">
      <h2>Dados do treinamento</h2>
      <div class="field"><span class="label"><span class="req">*</span> Classificação</span>${catRadios('cat')}</div>
      <div class="field"><label for="name"><span class="req">*</span> Nome do treinamento / evento</label><input type="text" id="name" maxlength="200" placeholder="Ex.: Merit Hugs Dezembro 2026"></div>
      <div class="field"><label for="inst">Instituição / plataforma</label><input type="text" id="inst" maxlength="200" value="Marlabs"></div>
      <div class="field"><label for="desc">Descrição</label><textarea id="desc" maxlength="2000"></textarea></div>
      <div class="two">
        <div class="field"><label for="hours"><span class="req">*</span> Quantidade de horas</label><input type="text" id="hours" inputmode="decimal" placeholder="Ex.: 1,5"></div>
        <div class="field"><label for="date">Data de realização</label><input type="date" id="date" value="${new Date().toISOString().slice(0, 10)}"></div>
      </div>
      <div class="field"><span class="label">Lista de presença / comprovante <span class="hint">(opcional)</span></span><div id="file"></div></div>
    </div>
    <div class="card">
      <h2>Participantes</h2>
      <div class="picker">
        <div class="picker-head"><input type="search" id="p-q" placeholder="Buscar funcionário…"><button type="button" class="btn sm" id="p-all">Selecionar todos</button><button type="button" class="btn sm" id="p-none">Limpar</button></div>
        <div class="picker-list" id="p-list"></div>
        <div class="picker-foot"><span><b id="p-count">0</b> selecionado(s)</span><button type="button" class="btn link" id="p-paste">Colar lista de e-mails</button></div>
      </div>
      <div class="row" style="margin-top:18px"><button class="btn primary" id="send" type="submit">Lançar para 0 funcionário(s)</button></div>
    </div>
  </form>`;
  wireRadios(main);
  const fi = fileInput($('#file'), { required: false });
  const renderList = () => {
    const q = $('#p-q').value.toLowerCase();
    const vis = emps.filter((e) => !q || e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q) || (e.area || '').toLowerCase().includes(q));
    $('#p-list').innerHTML = vis.map((e) => `<label class="picker-item ${selected.has(e.id) ? 'sel' : ''}"><input type="checkbox" value="${e.id}" ${selected.has(e.id) ? 'checked' : ''}>
      <span class="avatar">${initials(e.name)}</span><span style="flex:1"><b>${esc(e.name)}</b><div class="em">${esc(e.email)}</div></span><span class="small muted">${esc(e.area || '')}</span></label>`).join('') || '<div class="empty">Nenhum funcionário encontrado.</div>';
    $$('#p-list input').forEach((c) => c.addEventListener('change', () => { c.checked ? selected.add(Number(c.value)) : selected.delete(Number(c.value)); c.closest('.picker-item').classList.toggle('sel', c.checked); count(); }));
    return vis;
  };
  const count = () => { $('#p-count').textContent = selected.size; $('#send').textContent = `Lançar para ${selected.size} funcionário(s)`; };
  $('#p-q').addEventListener('input', renderList);
  $('#p-all').onclick = () => { renderList().forEach((e) => selected.add(e.id)); renderList(); count(); };
  $('#p-none').onclick = () => { selected.clear(); renderList(); count(); };
  $('#p-paste').onclick = () => {
    const m = modal({
      title: 'Colar lista de participantes',
      body: `<p class="muted" style="margin-top:0">Cole e-mails ou nomes (um por linha, ou separados por vírgula/ponto e vírgula) — por exemplo, a lista de presença exportada do Teams.</p><textarea id="paste" style="min-height:180px" placeholder="ana.souza@marlabs.com&#10;bruno.lima@marlabs.com"></textarea>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="do-paste">Adicionar</button>`,
    });
    $('#do-paste', m.el).onclick = () => {
      const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
      const items = $('#paste', m.el).value.split(/[\n,;\t]+/).map(norm).filter(Boolean);
      const miss = [];
      let added = 0;
      for (const it of items) {
        const e = emps.find((x) => norm(x.email) === it || norm(x.name) === it);
        if (e) { if (!selected.has(e.id)) added++; selected.add(e.id); } else miss.push(it);
      }
      m.close(); renderList(); count();
      toast(`${added} funcionário(s) adicionado(s).${miss.length ? ` Não encontrados: ${miss.slice(0, 5).join(', ')}${miss.length > 5 ? '…' : ''}` : ''}`, miss.length > 0);
    };
  };
  renderList(); count();
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#send');
    try {
      const cat = $('input[name=cat]:checked');
      if (!cat) throw new Error('Selecione a classificação.');
      if (!$('#name').value.trim()) throw new Error('Informe o nome do treinamento.');
      if (!$('#hours').value.trim()) throw new Error('Informe a quantidade de horas.');
      if (!selected.size) throw new Error('Selecione ao menos um participante.');
      btn.disabled = true;
      const r = await api('/api/trainings/batch', { method: 'POST', body: {
        categoryId: cat.value, name: $('#name').value, institution: $('#inst').value, description: $('#desc').value,
        hours: $('#hours').value, completionDate: $('#date').value, userIds: [...selected], file: await fi.read(),
      } });
      toast(`Treinamento lançado para ${r.created} funcionário(s).`);
      selected.clear(); $('#name').value = ''; $('#desc').value = ''; $('#hours').value = ''; fi.reset(); renderList(); count();
    } catch (err) { toast(err.message, true); } finally { btn.disabled = false; }
  });
}

async function vEmployees(main) {
  main.innerHTML = `<div class="page-head"><div><h1>Funcionários</h1><p>Situação de cada funcionário na meta anual e no mínimo/máximo de cada categoria.</p></div><span id="ysel"></span></div>
    <div class="filters"><input type="search" id="f-emp" placeholder="Buscar funcionário…">
      <select id="f-sit"><option value="">Todas as situações</option><option value="met">Meta cumprida</option><option value="notmet">Meta não cumprida</option><option value="below">Com mínimo pendente</option></select>
      <span class="spacer"></span>
      <span class="legend"><span class="cell-v below">abaixo do mín.</span><span class="cell-v ok">mín. atingido</span><span class="cell-v max">máx. atingido</span><span class="cell-v none">sem regra</span></span></div>
    <div id="list"></div>`;
  let data;
  const draw = () => {
    const q = $('#f-emp').value.toLowerCase(), sit = $('#f-sit').value;
    const rows = data.employees.filter((e) => (!q || e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q))
      && (!sit || (sit === 'met' ? e.totals.metGoal : sit === 'notmet' ? !e.totals.metGoal : e.totals.minsMissing.length > 0)));
    $('#list').innerHTML = `<div class="table-wrap"><table class="matrix"><thead><tr><th>Funcionário</th>
      ${data.categories.map((c) => `<th class="cell" title="${esc(c.name)} — ${ruleText(c)}"><span class="tag"><span class="dot" style="background:${c.color}"></span>${esc(c.short)}</span><div class="small" style="text-transform:none;font-weight:400">${c.min_hours != null ? 'mín ' + fmtH(c.min_hours) : '—'} / ${c.max_hours != null ? 'máx ' + fmtH(c.max_hours) : '—'}</div></th>`).join('')}
      <th>Meta anual (${fmtH(data.goal)} MDUs)</th><th class="num">Em análise</th></tr></thead><tbody>
      ${rows.map((e) => `<tr class="clickable" data-go="${e.id}"><td><div class="row" style="flex-wrap:nowrap"><span class="avatar">${initials(e.name)}</span><div><b>${esc(e.name)}</b><div class="small muted">${esc(e.area || '')}</div></div></div></td>
        ${e.categories.map((c) => `<td class="cell"><span class="cell-v ${c.status}" title="${esc(c.name)}: ${fmtH(c.approved)} aprovadas">${fmtH(c.approved)}</span></td>`).join('')}
        <td class="nowrap"><div class="row" style="flex-wrap:nowrap;gap:10px"><div><b>${fmtH(e.totals.counted)}</b><span class="muted"> / ${fmtH(e.totals.goal)}</span>
          <div class="meter mini"><span style="width:${e.totals.goalPct}%;background:${e.totals.metGoal ? 'var(--good)' : 'var(--primary)'}"></span></div></div>
          ${e.totals.metGoal ? '<span class="pill good">✓ Cumprida</span>' : `<span class="pill neutral">${e.totals.goalPct}%</span>`}</div></td>
        <td class="num">${e.totals.pending ? fmtH(e.totals.pending) : '<span class="muted">—</span>'}</td></tr>`).join('') || `<tr><td colspan="99" class="empty">Nenhum funcionário encontrado.</td></tr>`}
      </tbody></table></div>
      <div class="table-foot"><span>${rows.length} funcionário(s) · ${rows.filter((e) => e.totals.metGoal).length} com a meta anual cumprida · ${cycleText(data.year)}</span><span>Clique em um funcionário para ver o detalhe</span></div>`;
    $$('[data-go]').forEach((tr) => (tr.onclick = () => (location.hash = '#/funcionario/' + tr.dataset.go)));
  };
  const load = async () => {
    data = await api('/api/overview?year=' + S.year);
    $('#ysel').innerHTML = yearSelect(data.years);
    $('#year').onchange = (e) => { S.year = e.target.value; load(); };
    draw();
  };
  $('#f-emp').addEventListener('input', draw);
  $('#f-sit').addEventListener('change', draw);
  await load();
}

async function vEmployee(main, [id]) {
  main.innerHTML = `<div class="page-head"><div><a href="#/funcionarios" class="small">← Funcionários</a><h1 id="ename" style="margin-top:6px">…</h1><p id="email"></p></div>
    <div class="row"><span id="ysel"></span><a class="btn primary" href="#/lancar?u=${esc(id)}">＋ Lançar treinamento</a></div></div>
    <div id="prog"></div>
    <div class="section"><h2>Treinamentos</h2>
      <div class="filters"><input type="search" id="f-q" placeholder="Nome do treinamento…"><select id="f-cat">${catOptions()}</select>
      <select id="f-status"><option value="">Todos os status</option><option value="approved">Aprovado</option><option value="pending">Em análise</option><option value="rejected">Recusado</option></select>
      <label class="row small muted"><input type="checkbox" id="f-allyears"> todos os anos</label></div>
      <div id="list"></div></div>`;
  const loadList = async () => {
    const qs = new URLSearchParams({ userId: id, q: $('#f-q').value, categoryId: $('#f-cat').value, status: $('#f-status').value, year: $('#f-allyears').checked ? '' : S.year });
    const rows = await api('/api/trainings?' + qs);
    $('#list').innerHTML = trainingsTable(rows, {
      actions: (t) => t.status === 'pending' ? `<button class="btn good sm" data-ok="${t.id}">Aprovar</button> <button class="btn bad sm" data-no="${t.id}">Recusar</button>` : '',
    });
    wireTable($('#list'), rows);
    const after = () => { load(); refreshMe(); };
    $$('[data-ok]').forEach((b) => (b.onclick = () => approve([Number(b.dataset.ok)], after)));
    $$('[data-no]').forEach((b) => (b.onclick = () => rejectModal([Number(b.dataset.no)], after)));
  };
  const load = async () => {
    const p = await renderProgress($('#prog'), id);
    $('#ename').textContent = p.user.name;
    $('#email').textContent = `${p.user.email} · ${p.user.area || ''}`;
    $('#ysel').innerHTML = yearSelect(p.years);
    $('#year').onchange = (e) => { S.year = e.target.value; load(); };
    await loadList();
  };
  $('#f-q').addEventListener('input', debounce(loadList));
  ['#f-cat', '#f-status', '#f-allyears'].forEach((s) => $(s).addEventListener('change', loadList));
  await load();
}

async function vCategories(main) {
  await loadRef();
  main.innerHTML = `<div class="page-head"><div><h1>Categorias e regras</h1><p>Meta anual e mínimo/máximo de MDUs (horas) por categoria. Horas acima do máximo não são contabilizadas.</p></div></div>
    <div class="card" style="margin-bottom:20px"><h2>Meta anual por funcionário</h2>
      <div class="row"><input type="number" id="goal" min="1" step="1" value="${S.goal}" style="width:140px"><span class="muted">MDUs por ano</span><button class="btn sm primary" id="goal-save">Salvar</button></div>
      <p class="muted small" style="margin:10px 0 0">A meta é anual: a contagem de cada funcionário zera em 1º de janeiro (vale a data de conclusão do treinamento). Para cumprir a meta é preciso atingir os MDUs do ano <b>e</b> o mínimo de cada categoria.</p></div>
    <div class="table-wrap"><table><thead><tr><th>Categoria</th><th style="width:160px">Mínimo (MDUs)</th><th style="width:160px">Máximo (MDUs)</th><th>Regra atual</th><th></th></tr></thead><tbody>
    ${S.cats.map((c) => `<tr data-id="${c.id}"><td><div class="row" style="flex-wrap:nowrap">${gem(c.color)}<b>${esc(c.name)}</b></div></td>
      <td><input type="number" min="0" step="0.5" data-min value="${c.min_hours ?? ''}" placeholder="sem mínimo"></td>
      <td><input type="number" min="0" step="0.5" data-max value="${c.max_hours ?? ''}" placeholder="sem máximo"></td>
      <td class="muted">${ruleText(c)}</td><td class="right"><button class="btn sm primary" data-save>Salvar</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="alert info" style="margin-top:14px">Deixe em branco para “sem mínimo” ou “sem máximo”. As alterações valem imediatamente para o progresso de todos os funcionários.</div>`;
  $$('[data-save]').forEach((b) => (b.onclick = async () => {
    const tr = b.closest('tr');
    try {
      await api('/api/categories/' + tr.dataset.id, { method: 'PUT', body: { min: $('[data-min]', tr).value, max: $('[data-max]', tr).value } });
      toast('Regra atualizada.');
      vCategories(main);
    } catch (e) { toast(e.message, true); }
  }));
  $('#goal-save').onclick = async () => {
    try { await api('/api/settings', { method: 'PUT', body: { annualGoal: $('#goal').value } }); toast('Meta anual atualizada.'); vCategories(main); }
    catch (e) { toast(e.message, true); }
  };
}

// ---------- Painel geral (RH) ----------
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

async function vHrDashboard(main) {
  main.innerHTML = `<div class="page-head"><div><h1>Painel geral</h1><p id="cyc"></p></div><span id="ysel"></span></div><div id="dash"></div>`;
  const load = async () => {
    const d = await api('/api/overview?year=' + S.year);
    $('#ysel').innerHTML = yearSelect(d.years);
    $('#year').onchange = (e) => { S.year = e.target.value; load(); };
    $('#cyc').textContent = `Progresso da empresa no ${cycleText(d.year).replace(/^Ciclo/, 'ciclo')}`;
    const emps = d.employees, n = emps.length || 1, goal = d.goal;
    const met = emps.filter((e) => e.totals.metGoal);
    const avg = emps.reduce((s, e) => s + e.totals.counted, 0) / n;
    const total = emps.reduce((s, e) => s + e.totals.counted, 0);
    const avgPct = Math.min(100, Math.round((avg / goal) * 100));

    // distribuição por faixa de progresso na meta
    const buckets = [['0 a 24%', 0, 25], ['25 a 49%', 25, 50], ['50 a 74%', 50, 75], ['75 a 99%', 75, 100], ['100% ou mais', 100, Infinity]]
      .map(([label, lo, hi]) => ({ label, people: emps.filter((e) => { const p = (e.totals.counted / goal) * 100; return p >= lo && p < hi; }) }));
    const maxB = Math.max(1, ...buckets.map((b) => b.people.length));
    const seq = ['#c5d0f5', '#9fb0ee', '#6f88e3', '#4a67d6', '#2f49b0']; // sequencial: um tom, claro → escuro

    // por categoria: média aprovada por funcionário e % abaixo do mínimo
    const cats = d.categories.map((c, i) => {
      const vals = emps.map((e) => e.categories[i]);
      return { ...c, avg: vals.reduce((s, v) => s + v.approved, 0) / n, below: vals.filter((v) => v.status === 'below').length, atMax: vals.filter((v) => v.status === 'max').length };
    });
    const maxMonth = Math.max(1, ...d.monthly);
    const curMonth = String(new Date().getFullYear()) === d.year ? new Date().getMonth() : 11;
    const far = [...emps].sort((a, b) => a.totals.counted - b.totals.counted).filter((e) => !e.totals.metGoal).slice(0, 8);

    $('#dash').innerHTML = `
      <div class="grid tiles">
        <div class="card tile"><div class="lbl">Meta anual cumprida</div><div class="val">${met.length}<small> de ${emps.length} funcionários</small></div>
          <div class="meter"><span style="width:${(met.length / n) * 100}%;background:var(--good)"></span></div><div class="sub">${Math.round((met.length / n) * 100)}% da empresa</div></div>
        <div class="card tile"><div class="lbl">Média por funcionário</div><div class="val">${fmtH(avg)}<small> / ${fmtH(goal)} MDUs</small></div>
          <div class="meter"><span style="width:${avgPct}%"></span></div><div class="sub">${avgPct}% da meta individual</div></div>
        <div class="card tile"><div class="lbl">MDUs válidos na empresa</div><div class="val">${fmtH(total)}</div>
          <div class="sub">de ${fmtH(goal * emps.length)} possíveis para todos cumprirem a meta</div></div>
        <div class="card tile"><div class="lbl">Aguardando aprovação</div><div class="val">${d.pendingCount}<small> envio(s)</small></div>
          <div class="sub">${d.pendingCount ? '<a href="#/aprovacoes">Ir para aprovações →</a>' : 'Nenhum pendente'}</div></div>
      </div>
      <div class="split section">
        <div class="card"><div class="chart-title"><h2>Funcionários por faixa de progresso</h2><span class="small muted">% da meta de ${fmtH(goal)} MDUs</span></div>
          <div class="hbars">${buckets.map((b, i) => `<div class="hbar" data-tip="${esc(b.label)}: ${b.people.length} funcionário(s)${b.people.length ? '\n' + esc(b.people.slice(0, 12).map((p) => p.name).join(', ')) + (b.people.length > 12 ? '…' : '') : ''}">
            <span>${b.label}</span><div class="track"><span style="width:${(b.people.length / maxB) * 100}%;background:${seq[i]}"></span></div><span class="v">${b.people.length}</span></div>`).join('')}</div>
          <p class="small muted" style="margin:12px 0 0">Passe o mouse sobre as barras para ver os nomes.</p></div>
        <div class="card"><div class="chart-title"><h2>Média por categoria</h2><span class="small muted">MDUs aprovados por funcionário · ▏= mínimo</span></div>
          <div class="hbars">${cats.map((c) => { const scale = c.max_hours ?? Math.max(c.avg, c.min_hours || 0, 1) * 1.25; return `<div class="hbar" data-tip="${esc(c.name)}\nMédia: ${fmtH(c.avg)} MDUs${c.min_hours ? ` · mínimo ${fmtH(c.min_hours)}` : ''}${c.max_hours ? ` · máximo ${fmtH(c.max_hours)}` : ''}\nAbaixo do mínimo: ${c.below} · No máximo: ${c.atMax}">
            <span class="tag"><span class="dot" style="background:${c.color}"></span>${esc(c.short)}</span>
            <div class="track"><span style="width:${Math.min(100, (c.avg / scale) * 100)}%;background:${c.color}"></span>${c.min_hours ? `<span class="mark" style="left:${(c.min_hours / scale) * 100}%"></span>` : ''}</div>
            <span class="v">${fmtH(c.avg)}</span></div>`; }).join('')}</div>
          <div class="small muted" style="margin-top:14px">${cats.filter((c) => c.min_hours).map((c) => `<b>${c.below}</b> abaixo do mínimo em ${esc(c.short)}`).join(' · ')}</div></div>
      </div>
      <div class="card section"><div class="chart-title"><h2>MDUs aprovados por mês</h2><span class="small muted">pela data de conclusão · ${d.year}</span></div>
        <div class="vbars">${d.monthly.map((v, i) => `<div class="col" data-tip="${MONTHS[i]}/${d.year}: ${fmtH(v)} MDUs aprovados">
          ${v && (v === maxMonth || i === curMonth) ? `<span class="lbl-top" style="bottom:calc(${(v / maxMonth) * 100}% + 2px)">${fmtH(v)}</span>` : ''}<span class="b" style="height:${(v / maxMonth) * 100}%"></span></div>`).join('')}</div>
        <div class="vbars-x">${MONTHS.map((m) => `<span>${m}</span>`).join('')}</div></div>
      <div class="card section"><div class="chart-title"><h2>Mais distantes da meta</h2><a href="#/funcionarios" class="small">Ver todos →</a></div>
        ${far.length ? `<div class="table-wrap"><table><thead><tr><th>Funcionário</th><th>Meta anual</th><th>Mínimos pendentes</th><th class="num">Em análise</th></tr></thead><tbody>
        ${far.map((e) => `<tr class="clickable" data-go="${e.id}"><td><div class="row" style="flex-wrap:nowrap"><span class="avatar">${initials(e.name)}</span><div><b>${esc(e.name)}</b><div class="small muted">${esc(e.area || '')}</div></div></div></td>
          <td><b>${fmtH(e.totals.counted)}</b><span class="muted"> / ${fmtH(goal)}</span><div class="meter mini"><span style="width:${e.totals.goalPct}%"></span></div></td>
          <td>${e.totals.minsMissing.length ? e.totals.minsMissing.map((m) => `<span class="pill warn">${esc(m)}</span>`).join(' ') : '<span class="muted">—</span>'}</td>
          <td class="num">${e.totals.pending ? fmtH(e.totals.pending) : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Todos cumpriram a meta 🎉</div>'}</div>`;
    $$('[data-go]', main).forEach((tr) => (tr.onclick = () => (location.hash = '#/funcionario/' + tr.dataset.go)));
  };
  await load();
}

// ---------- Importação de planilha (RH) ----------
async function vImport(main) {
  const { readSheet, mapColumns, toRecords, FIELD_LABELS, TEMPLATE_CSV } = await import('./sheet-reader.js');
  main.innerHTML = `<div class="page-head"><div><h1>Importar planilha</h1><p>Carga em massa de treinamentos já realizados (ex.: o histórico de ${new Date().getFullYear()} exportado do Pipefy). Os itens importados entram como aprovados.</p></div>
    <button class="btn" id="tpl">⇩ Baixar modelo</button></div>
    <div class="split"><div class="card"><h2>1. Escolha o arquivo</h2><div id="drop"></div><div id="cols" style="margin-top:14px"></div></div>
    <div class="card"><h2>Como funciona</h2><ul class="muted" style="padding-left:18px;line-height:1.7;margin:0">
      <li>Formatos: <b>.xlsx</b> (primeira aba) ou <b>.csv</b>. A primeira linha deve ter os nomes das colunas.</li>
      <li>Colunas reconhecidas: E-mail ou Nome do funcionário, Classificação, Nome do curso, Instituição, Quantidade de horas e Data de conclusão.</li>
      <li>Classificações antigas são ajustadas sozinhas: <i>Comportamentais</i> → Técnicos e Comportamentais; <i>Processos da Marlabs</i> → Eventos e Processos.</li>
      <li>Linhas já cadastradas (mesmo funcionário, nome e data) são ignoradas, então reimportar a mesma planilha não duplica nada.</li>
      <li>Você confere tudo antes de confirmar.</li></ul></div></div>
    <div id="preview" class="section"></div>`;
  $('#tpl').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' }));
    a.download = 'modelo-importacao-treinamentos.csv';
    a.click();
  };
  let records = null, result = null, filter = 'all';
  const STATUS_IMP = { ok: ['good', 'OK'], adjusted: ['info', 'Categoria ajustada'], duplicate: ['neutral', 'Já cadastrado'], error: ['bad', 'Erro'] };

  const drawPreview = () => {
    const rows = result.rows;
    const cnt = (s) => rows.filter((r) => r.status === s).length;
    const valid = cnt('ok') + cnt('adjusted');
    const yr = String(new Date().getFullYear());
    const otherYear = rows.filter((r) => (r.status === 'ok' || r.status === 'adjusted') && r.date && r.date.slice(0, 4) !== yr).length;
    const shown = rows.filter((r) => filter === 'all' || r.status === filter);
    $('#preview').innerHTML = `<div class="card"><h2>2. Confira antes de importar</h2>
      <div class="stat-row">${[['all', 'Linhas lidas', rows.length], ['ok', 'Prontas', cnt('ok')], ['adjusted', 'Categoria ajustada', cnt('adjusted')], ['duplicate', 'Já cadastradas (ignoradas)', cnt('duplicate')], ['error', 'Com erro (ignoradas)', cnt('error')]]
        .map(([k, l, v]) => `<button class="stat ${filter === k ? 'active' : ''}" data-f="${k}"><span class="small muted">${l}</span><b>${v}</b></button>`).join('')}</div>
      ${otherYear ? `<div class="alert warn" style="margin-top:12px">${otherYear} linha(s) com data de conclusão fora de ${yr}: contam para o ciclo do respectivo ano.</div>` : ''}
      <div class="table-wrap" style="margin-top:14px"><table><thead><tr><th class="num">Linha</th><th>Situação</th><th>Funcionário</th><th>Classificação</th><th>Treinamento</th><th class="num">Horas</th><th>Conclusão</th></tr></thead><tbody>
      ${shown.slice(0, 500).map((r) => `<tr><td class="num muted">${r.line}</td><td><span class="pill ${STATUS_IMP[r.status][0]}">${STATUS_IMP[r.status][1]}</span>${r.message ? `<div class="small ${r.status === 'error' ? 'reason' : 'muted'}" style="margin-top:3px;max-width:320px">${esc(r.message)}</div>` : ''}</td>
        <td>${esc(r.userName || '—')}</td><td>${r.categoryName ? `<span class="tag"><span class="dot" style="background:${r.categoryColor}"></span>${esc(r.categoryName)}</span>` : '—'}</td>
        <td>${esc(r.course || '—')}${r.institution ? `<div class="small muted">${esc(r.institution)}</div>` : ''}</td><td class="num">${r.hours != null ? fmtH(r.hours) : '—'}</td><td class="nowrap">${fmtD(r.date)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nenhuma linha nesta situação.</td></tr>'}
      </tbody></table></div>
      ${shown.length > 500 ? `<div class="table-foot"><span>Mostrando 500 de ${shown.length} linhas</span></div>` : ''}
      <div class="row" style="margin-top:16px"><button class="btn primary" id="do-import" ${valid ? '' : 'disabled'}>Importar ${valid} treinamento(s)</button>
        <span class="muted small">Linhas com erro ou já cadastradas não são importadas. Corrija a planilha e importe de novo, se precisar.</span></div></div>`;
    $$('[data-f]').forEach((b) => (b.onclick = () => { filter = b.dataset.f; drawPreview(); }));
    $('#do-import').onclick = async () => {
      if (!confirm(`Importar ${valid} treinamento(s) como aprovados?`)) return;
      const btn = $('#do-import'); btn.disabled = true; btn.textContent = 'Importando…';
      try {
        const r = await api('/api/import', { method: 'POST', body: { rows: records, commit: true } });
        toast(`${r.created} treinamento(s) importado(s).`);
        $('#preview').innerHTML = `<div class="card"><div class="alert info"><b>${r.created} treinamento(s) importado(s) com sucesso.</b> Eles já aparecem no progresso dos funcionários e no painel.</div>
          <div class="row" style="margin-top:14px"><a class="btn primary" href="#/painel">Ver painel geral</a><a class="btn" href="#/treinamentos">Ver todos os treinamentos</a></div></div>`;
        records = null;
        fi.reset(); $('#cols').innerHTML = '';
      } catch (e) { toast(e.message, true); btn.disabled = false; }
    };
  };

  const handle = async (file) => {
    $('#preview').innerHTML = '<div class="card loading">Lendo planilha…</div>';
    try {
      const rows = await readSheet(file);
      const cols = mapColumns(rows);
      if (!cols) throw new Error('Não encontrei a linha de cabeçalho. A planilha precisa ter colunas como "E-mail", "Classificação", "Nome do curso" e "Quantidade de horas".');
      const missing = ['category', 'course', 'hours'].filter((f) => cols.map[f] == null);
      if (cols.map.email == null && cols.map.employee == null) missing.unshift('email');
      $('#cols').innerHTML = `<div class="label" style="margin-bottom:6px">Colunas reconhecidas</div><div class="chips">${Object.entries(FIELD_LABELS).map(([k, l]) => cols.map[k] != null ? `<span class="chip">✓ ${l}: <b>${esc(rows[cols.headerRow][cols.map[k]])}</b></span>` : `<span class="chip ${['category', 'course', 'hours'].includes(k) ? 'miss' : ''}">— ${l}</span>`).join('')}</div>`;
      if (missing.length) throw new Error('Coluna obrigatória não encontrada: ' + missing.map((m) => FIELD_LABELS[m]).join(', ') + '.');
      records = toRecords(rows, cols).filter((r) => Object.entries(r).some(([k, v]) => k !== 'line' && String(v).trim()));
      if (!records.length) throw new Error('A planilha não tem linhas de dados.');
      result = await api('/api/import', { method: 'POST', body: { rows: records, commit: false } });
      filter = 'all';
      drawPreview();
    } catch (e) { $('#preview').innerHTML = `<div class="card"><div class="alert bad">${esc(e.message)}</div></div>`; }
  };

  // área de envio (reaproveita o componente de arquivo, aceitando planilhas)
  const fi = (() => {
    const el = $('#drop');
    const render = () => {
      el.innerHTML = `<div class="drop" tabindex="0" role="button"><b>Clique para escolher</b> ou arraste a planilha aqui<div class="small" style="margin-top:4px">.xlsx ou .csv</div></div>
        <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>`;
      const drop = $('.drop', el), inp = $('input', el);
      drop.onclick = () => inp.click();
      drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
      inp.onchange = () => inp.files[0] && pick(inp.files[0]);
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]); };
    };
    const pick = (f) => {
      el.innerHTML = `<div class="file-chip"><span>📊</span><div style="flex:1;min-width:0"><b style="word-break:break-all">${esc(f.name)}</b><div class="small muted">${(f.size / 1024).toFixed(0)} KB</div></div><button type="button" class="btn sm" data-rm>Trocar arquivo</button></div>`;
      $('[data-rm]', el).onclick = () => { render(); $('#cols').innerHTML = ''; $('#preview').innerHTML = ''; };
      handle(f);
    };
    render();
    return { reset: render };
  })();
}

boot();
