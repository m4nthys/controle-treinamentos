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
const ICONS = { dashboard: '◧', treinamentos: '☰', enviar: '⇪', aprovacoes: '✓', lancar: '＋', funcionarios: '👥', categorias: '⚙' };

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
  if (S.me) S.cats = await api('/api/categories');
  window.addEventListener('hashchange', route);
  route();
}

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
    S.cats = await api('/api/categories');
    location.hash = S.me.role === 'hr' ? '#/aprovacoes' : '#/dashboard';
    route();
  };
  $$('.opt').forEach((b) => b.addEventListener('click', () => enter(b.dataset.uid)));
  $('#emp-go').addEventListener('click', () => enter($('#emp-sel').value));
}

function navItems() {
  if (S.me.role === 'hr') return [
    ['aprovacoes', 'Aprovações', S.me.pendingCount],
    ['lancar', 'Lançar treinamento'],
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
    ? { aprovacoes: vApprovals, lancar: vLaunch, treinamentos: vAllTrainings, funcionarios: vEmployees, funcionario: vEmployee, categorias: vCategories }
    : { dashboard: vDashboard, treinamentos: vMyTrainings, enviar: vSubmit };
  const v = views[parts[0]];
  if (!v) { location.hash = S.me.role === 'hr' ? '#/aprovacoes' : '#/dashboard'; return; }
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

async function renderProgress(el, userId) {
  const p = await api(`/api/progress?year=${S.year}${userId ? `&userId=${userId}` : ''}`);
  const t = p.totals;
  const below = p.categories.filter((c) => c.status === 'below');
  el.innerHTML = `
    <div class="grid tiles">
      <div class="card tile"><div class="lbl">MDUs válidos em ${p.year}</div><div class="val">${fmtH(t.counted)}${t.maxPossible ? `<small> / ${fmtH(t.maxPossible)}</small>` : ''}</div>
        <div class="sub">${t.approved > t.counted ? `${fmtH(t.approved)} aprovados · ${fmtH(t.approved - t.counted)} acima do máximo` : 'Horas aprovadas que contam para a pontuação'}</div></div>
      <div class="card tile"><div class="lbl">Meta mínima</div><div class="val">${t.goalPct}%</div>
        <div class="meter"><span style="width:${t.goalPct}%;background:${t.goalPct >= 100 ? 'var(--good)' : 'var(--primary)'}"></span></div></div>
      <div class="card tile"><div class="lbl">Categorias com mínimo atingido</div><div class="val">${t.catsMet}<small> / ${t.catsWithMin}</small></div>
        <div class="sub">${below.length ? 'Pendente: ' + below.map((c) => esc(c.short)).join(', ') : 'Todos os mínimos atingidos 🎉'}</div></div>
      <div class="card tile"><div class="lbl">Em análise pelo RH</div><div class="val">${fmtH(t.pending)}<small> MDUs</small></div>
        <div class="sub">Contam após aprovação</div></div>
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
    <td>${compact ? `<div class="small" style="margin-bottom:2px">${catTag(t)}</div>` : ''}<a href="javascript:void 0" data-detail="${t.id}"><b>${esc(t.name)}</b></a><div class="small muted">${esc(t.institution || '')}${t.source === 'hr' ? `${t.institution ? ' · ' : ''}Lançado pelo RH` : ''}</div>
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
      <dt>Origem</dt><dd>${t.source === 'hr' ? `Lançado pelo RH (${esc(t.creator_name || '')})` : 'Enviado pelo funcionário'} em ${fmtDT(t.created_at)}</dd>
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
  main.innerHTML = `<div class="page-head"><div><h1>Funcionários</h1><p>Situação de cada funcionário em relação ao mínimo e máximo de cada categoria.</p></div><span id="ysel"></span></div>
    <div class="filters"><input type="search" id="f-emp" placeholder="Buscar funcionário…">
      <select id="f-sit"><option value="">Todas as situações</option><option value="below">Com mínimo pendente</option><option value="ok">Todos os mínimos atingidos</option></select>
      <span class="spacer"></span>
      <span class="legend"><span class="cell-v below">abaixo do mín.</span><span class="cell-v ok">mín. atingido</span><span class="cell-v max">máx. atingido</span><span class="cell-v none">sem regra</span></span></div>
    <div id="list"></div>`;
  let data;
  const draw = () => {
    const q = $('#f-emp').value.toLowerCase(), sit = $('#f-sit').value;
    const rows = data.employees.filter((e) => (!q || e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q))
      && (!sit || (sit === 'below' ? e.totals.catsMet < e.totals.catsWithMin : e.totals.catsMet === e.totals.catsWithMin)));
    $('#list').innerHTML = `<div class="table-wrap"><table class="matrix"><thead><tr><th>Funcionário</th>
      ${data.categories.map((c) => `<th class="cell" title="${esc(c.name)} — ${ruleText(c)}"><span class="tag"><span class="dot" style="background:${c.color}"></span>${esc(c.short)}</span><div class="small" style="text-transform:none;font-weight:400">${c.min_hours != null ? 'mín ' + fmtH(c.min_hours) : '—'} / ${c.max_hours != null ? 'máx ' + fmtH(c.max_hours) : '—'}</div></th>`).join('')}
      <th class="num">MDUs válidos</th><th class="num">Meta</th><th class="num">Em análise</th></tr></thead><tbody>
      ${rows.map((e) => `<tr class="clickable" data-go="${e.id}"><td><div class="row" style="flex-wrap:nowrap"><span class="avatar">${initials(e.name)}</span><div><b>${esc(e.name)}</b><div class="small muted">${esc(e.area || '')}</div></div></div></td>
        ${e.categories.map((c) => `<td class="cell"><span class="cell-v ${c.status}" title="${esc(c.name)}: ${fmtH(c.approved)} aprovadas">${fmtH(c.approved)}</span></td>`).join('')}
        <td class="num"><b>${fmtH(e.totals.counted)}</b></td>
        <td class="num"><span class="pill ${e.totals.goalPct >= 100 ? 'good' : 'warn'}">${e.totals.goalPct}%</span></td>
        <td class="num">${e.totals.pending ? fmtH(e.totals.pending) : '<span class="muted">—</span>'}</td></tr>`).join('') || `<tr><td colspan="99" class="empty">Nenhum funcionário encontrado.</td></tr>`}
      </tbody></table></div>
      <div class="table-foot"><span>${rows.length} funcionário(s) · ${rows.filter((e) => e.totals.catsMet === e.totals.catsWithMin).length} com todos os mínimos atingidos</span><span>Clique em um funcionário para ver o detalhe</span></div>`;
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
  S.cats = await api('/api/categories');
  main.innerHTML = `<div class="page-head"><div><h1>Categorias e regras</h1><p>Mínimo e máximo de MDUs (horas) por categoria, por ano. Horas acima do máximo não são contabilizadas.</p></div></div>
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
}

boot();
