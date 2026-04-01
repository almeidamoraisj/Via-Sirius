/* ── AUTH CHECK ── */
const session = JSON.parse(sessionStorage.getItem('cond_session') || 'null');
if (!session || session.role !== 'admin') window.location.href = 'login.html';

document.getElementById('admin-nome').textContent = session ? session.nome : 'Admin';
document.getElementById('admin-ava').textContent = session ? session.nome.split(' ').map(x=>x[0]).slice(0,2).join('') : 'AD';
document.getElementById('dash-date').textContent = new Date().toLocaleDateString('pt-BR', {weekday:'long',day:'numeric',month:'long'});

/* ── STORAGE HELPERS ── */
function getUsers() {
  const DEFAULTS = [
    { id: 'admin', user: 'admin', pass: 'admin123', nome: 'Dono da Loja', role: 'admin', ativo: true },
    { id: 'v1', user: 'ana', pass: 'vend123', nome: 'Ana Paula', role: 'vendedora', ativo: true },
    { id: 'v2', user: 'beatriz', pass: 'vend123', nome: 'Beatriz Santos', role: 'vendedora', ativo: true },
    { id: 'v3', user: 'carla', pass: 'vend123', nome: 'Carla Mendes', role: 'vendedora', ativo: true },
    { id: 'v4', user: 'diana', pass: 'vend123', nome: 'Diana Rocha', role: 'vendedora', ativo: true },
    { id: 'v5', user: 'elaine', pass: 'vend123', nome: 'Elaine Costa', role: 'vendedora', ativo: true },
    { id: 'v6', user: 'fernanda', pass: 'vend123', nome: 'Fernanda Lima', role: 'vendedora', ativo: true },
    { id: 'm1', user: 'montadora1', pass: 'mont123', nome: 'Maria José', role: 'montadora', ativo: true },
    { id: 'm2', user: 'montadora2', pass: 'mont123', nome: 'Rosa Alves', role: 'montadora', ativo: true },
    { id: 'm3', user: 'montadora3', pass: 'mont123', nome: 'Joana Ferreira', role: 'montadora', ativo: true },
    { id: 'fin1', user: 'financeiro', pass: 'fin123', nome: 'Carlos Lima', role: 'financeiro', ativo: true },
    { id: 'ent1', user: 'entregador', pass: 'entr123', nome: 'Paulo Entrega', role: 'entregador', ativo: true },
  ];
  const saved = localStorage.getItem('cond_users');
  if (saved) return JSON.parse(saved);
  localStorage.setItem('cond_users', JSON.stringify(DEFAULTS));
  return DEFAULTS;
}
function saveUsers(u) { localStorage.setItem('cond_users', JSON.stringify(u)); }

// Each vendedora has their own DB key: cond_db_<userId>
function getUserDb(userId) {
  const raw = localStorage.getItem('cond_db_' + userId);
  return raw ? JSON.parse(raw) : { pecas: [], clientes: [], condicionais: [], movimentos: [] };
}

// Shared stock (admin manages, vendedoras read)
function getSharedDb() {
  const raw = localStorage.getItem('cond_shared');
  return raw ? JSON.parse(raw) : { pecas: [], movimentos: [] };
}

/* ── NAV ── */
let currentEqTab = 'todos';

function go(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('on'));
  document.querySelectorAll('.nb').forEach(b => b.classList.remove('on'));
  document.getElementById('s-' + id).classList.add('on');
  const navMap = { dashboard: 0, equipe: 1, relatorios: 2, estoque: 3 };
  if (navMap[id] !== undefined) document.querySelectorAll('.nb')[navMap[id]].classList.add('on');
  if (id === 'dashboard') renderDashboard();
  if (id === 'equipe') renderEquipe();
  if (id === 'relatorios') { initRelDates(); populateRelVend(); }
  if (id === 'estoque') renderAdminEstoque();
}

function logout() {
  sessionStorage.removeItem('cond_session');
  window.location.href = 'login.html';
}

/* ── MODAL ── */
function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
window.addEventListener('click', e => { if (e.target.classList.contains('modal-bg')) closeModal(e.target.id); });

/* ── HELPERS ── */
function fmt(n) { return isNaN(n) ? '—' : 'R$' + parseFloat(n).toFixed(2).replace('.', ','); }
function roleLabel(r) {
  const m = { vendedora: 'Vendedora', montadora: 'Montadora', financeiro: 'Financeiro', entregador: 'Entregador', admin: 'Admin' };
  return m[r] || r;
}
function roleBadge(r) {
  const m = { vendedora: 'bg-green', montadora: 'bg-purple', financeiro: 'bg-amber', entregador: 'bg-blue', admin: 'bg-amber' };
  return m[r] || 'bg-gray';
}
function getInits(n) { return n.split(' ').filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join(''); }

/* ══ DASHBOARD ══ */
function renderDashboard() {
  const users = getUsers().filter(u => u.ativo && u.role !== 'admin');
  const vendedoras = users.filter(u => u.role === 'vendedora');

  // aggregate all condicionais
  let totalAbertas = 0, totalHoje = 0, totalVendas = 0, totalClientes = 0;
  const abertasPorVend = [];
  const hojeStr = new Date().toISOString().split('T')[0];

  vendedoras.forEach(v => {
    const db = getUserDb(v.id);
    const abertas = db.condicionais.filter(c => c.status === 'aberta').length;
    const hoje = db.condicionais.filter(c => c.data === hojeStr).length;
    const vendas = db.condicionais.filter(c => c.status === 'comprada' || c.status === 'parcial').length;
    totalAbertas += abertas;
    totalHoje += hoje;
    totalVendas += vendas;
    totalClientes += db.clientes.length;
    abertasPorVend.push({ nome: v.nome, abertas, hoje, total: db.condicionais.length, id: v.id });
  });

  // metrics
  document.getElementById('dash-metrics').innerHTML = `
    <div class="met"><div class="met-label">Condicionais abertas</div><div class="met-value">${totalAbertas}</div><div class="met-sub">aguardando retorno</div></div>
    <div class="met"><div class="met-label">Criadas hoje</div><div class="met-value">${totalHoje}</div><div class="met-sub">${hojeStr}</div></div>
    <div class="met"><div class="met-label">Convertidas (vendas)</div><div class="met-value">${totalVendas}</div><div class="met-sub">total acumulado</div></div>
    <div class="met"><div class="met-label">Clientes cadastradas</div><div class="met-value">${totalClientes}</div><div class="met-sub">na base de dados</div></div>
  `;

  // abertas por vendedora
  const maxA = Math.max(...abertasPorVend.map(x => x.abertas), 1);
  document.getElementById('dash-abertas').innerHTML = abertasPorVend.length ? abertasPorVend.map(v => `
    <div class="stat-row" style="padding:10px 16px;">
      <div class="ava role-vendedora" style="width:32px;height:32px;font-size:11px;">${getInits(v.nome)}</div>
      <div class="row-info">
        <div style="font-size:13px;font-weight:500;">${v.nome}</div>
        <div style="font-size:12px;color:var(--text2);">${v.total} condicionais · ${v.hoje} hoje</div>
      </div>
      <div style="text-align:right;min-width:60px;">
        <div style="font-size:18px;font-weight:500;">${v.abertas}</div>
        <div style="font-size:11px;color:var(--text3);">abertas</div>
      </div>
    </div>
  `).join('') : '<div class="empty">Nenhuma vendedora ativa.</div>';

  // hoje summary
  const allConds = [];
  vendedoras.forEach(v => {
    const db = getUserDb(v.id);
    db.condicionais.filter(c => c.data === hojeStr).forEach(c => {
      const cl = db.clientes.find(x => x.id === c.clienteId);
      allConds.push({ ...c, vendNome: v.nome, clienteNome: cl ? cl.nome : '—' });
    });
  });
  document.getElementById('dash-hoje').innerHTML = allConds.length ? allConds.slice(0, 8).map(c => `
    <div class="stat-row" style="padding:10px 16px;">
      <div class="row-info">
        <div style="font-size:13px;font-weight:500;">${c.clienteNome}</div>
        <div style="font-size:12px;color:var(--text2);">via ${c.vendNome}</div>
      </div>
      <span class="badge ${c.status === 'aberta' ? 'bg-amber' : c.status === 'comprada' ? 'bg-green' : 'bg-gray'}">${statusLabel(c.status)}</span>
    </div>
  `).join('') : '<div class="empty" style="padding:2rem;">Nenhuma condicional hoje.</div>';

  // recente (últimas 10 de todas)
  const allRecente = [];
  vendedoras.forEach(v => {
    const db = getUserDb(v.id);
    db.condicionais.forEach(c => {
      const cl = db.clientes.find(x => x.id === c.clienteId);
      allRecente.push({ ...c, vendNome: v.nome, clienteNome: cl ? cl.nome : '—' });
    });
  });
  allRecente.sort((a, b) => (b.criadoEm || b.data || '').localeCompare(a.criadoEm || a.data || ''));
  document.getElementById('dash-recente').innerHTML = allRecente.length ? allRecente.slice(0, 10).map(c => `
    <div class="row" style="cursor:default;">
      <div class="row-info">
        <div class="row-name">${c.clienteNome}</div>
        <div class="row-sub">${c.vendNome} · ${c.data || '—'} · ${(c.pecas || []).reduce((a,p)=>a+p.qtd,0)} peça(s)</div>
      </div>
      <span class="badge ${c.status === 'aberta' ? 'bg-amber' : c.status === 'comprada' ? 'bg-green' : c.status === 'parcial' ? 'bg-blue' : 'bg-gray'}">${statusLabel(c.status)}</span>
    </div>
  `).join('') : '<div class="empty">Nenhuma condicional registrada ainda.</div>';
}

function statusLabel(s) {
  const m = { aberta: 'Aberta', parcial: 'Parcial', comprada: 'Comprada', devolvida: 'Devolvida' };
  return m[s] || s;
}

/* ══ EQUIPE ══ */
function eqTab(tab, el) {
  currentEqTab = tab;
  document.querySelectorAll('#eq-tabs .tab').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  renderEquipe();
}

function renderEquipe() {
  const users = getUsers().filter(u => u.id !== 'admin');
  const filtered = currentEqTab === 'todos' ? users : users.filter(u => u.role === currentEqTab);
  const el = document.getElementById('equipe-lista');
  if (!filtered.length) { el.innerHTML = '<div class="empty">Nenhum usuário nesta categoria.</div>'; return; }
  el.innerHTML = filtered.map(u => {
    const db = getUserDb(u.id);
    const stats = u.role === 'vendedora' ? `${db.clientes.length} clientes · ${db.condicionais.filter(c=>c.status==='aberta').length} abertas` : '';
    return `
      <div class="row">
        <div class="ava role-${u.role}">${getInits(u.nome)}</div>
        <div class="row-info">
          <div class="row-name">${u.nome} ${!u.ativo ? '<span class="badge bg-red" style="font-size:10px;">Inativo</span>' : ''}</div>
          <div class="row-sub">@${u.user} · <span class="badge ${roleBadge(u.role)}">${roleLabel(u.role)}</span>${stats ? ' · ' + stats : ''}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-xs btn-sm" onclick="editUser('${u.id}')">Editar</button>
          ${u.id !== session.id ? `<button class="btn btn-xs btn-r" onclick="confirmToggle('${u.id}')">${u.ativo ? 'Desativar' : 'Ativar'}</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function editUser(id) {
  const u = getUsers().find(x => x.id === id);
  if (!u) return;
  document.getElementById('modal-user-title').textContent = 'Editar usuário';
  document.getElementById('u-id').value = u.id;
  document.getElementById('u-nome').value = u.nome;
  document.getElementById('u-user').value = u.user;
  document.getElementById('u-pass').value = '';
  document.getElementById('u-role').value = u.role;
  document.getElementById('u-ativo').value = String(u.ativo);
  openModal('modal-user');
}

function salvarUser() {
  const id = document.getElementById('u-id').value;
  const nome = document.getElementById('u-nome').value.trim();
  const user = document.getElementById('u-user').value.trim().toLowerCase();
  const pass = document.getElementById('u-pass').value;
  const role = document.getElementById('u-role').value;
  const ativo = document.getElementById('u-ativo').value === 'true';
  if (!nome || !user) return alert('Nome e usuário são obrigatórios.');
  const users = getUsers();
  if (id) {
    const u = users.find(x => x.id === id);
    if (!u) return;
    u.nome = nome; u.user = user; u.role = role; u.ativo = ativo;
    if (pass.length >= 6) u.pass = pass;
  } else {
    if (!pass || pass.length < 6) return alert('Senha mínima de 6 caracteres.');
    if (users.find(x => x.user === user)) return alert('Usuário já existe.');
    users.push({ id: 'u_' + Date.now(), user, pass, nome, role, ativo });
  }
  saveUsers(users);
  document.getElementById('u-id').value = '';
  document.getElementById('modal-user-title').textContent = 'Novo usuário';
  closeModal('modal-user');
  renderEquipe();
}

function confirmToggle(id) {
  const u = getUsers().find(x => x.id === id);
  if (!u) return;
  document.getElementById('confirm-title').textContent = u.ativo ? 'Desativar usuário' : 'Ativar usuário';
  document.getElementById('confirm-msg').textContent = `Tem certeza que deseja ${u.ativo ? 'desativar' : 'ativar'} ${u.nome}?`;
  document.getElementById('confirm-ok').onclick = () => {
    const users = getUsers();
    const uu = users.find(x => x.id === id);
    if (uu) uu.ativo = !uu.ativo;
    saveUsers(users);
    closeModal('modal-confirm');
    renderEquipe();
  };
  openModal('modal-confirm');
}

/* ══ RELATÓRIOS ══ */
function initRelDates() {
  const to = new Date();
  const from = new Date(); from.setDate(from.getDate() - 30);
  document.getElementById('rel-to').value = to.toISOString().split('T')[0];
  document.getElementById('rel-from').value = from.toISOString().split('T')[0];
  renderRelatorios();
}

function populateRelVend() {
  const sel = document.getElementById('rel-vend');
  const users = getUsers().filter(u => u.role === 'vendedora' && u.ativo);
  sel.innerHTML = '<option value="">Todas</option>' + users.map(u => `<option value="${u.id}">${u.nome}</option>`).join('');
}

function renderRelatorios() {
  const from = document.getElementById('rel-from').value;
  const to = document.getElementById('rel-to').value;
  const vendId = document.getElementById('rel-vend').value;
  const users = getUsers().filter(u => u.role === 'vendedora' && u.ativo && (!vendId || u.id === vendId));

  const rows = [];
  users.forEach(v => {
    const db = getUserDb(v.id);
    const conds = db.condicionais.filter(c => (!from || c.data >= from) && (!to || c.data <= to));
    const abertas = conds.filter(c => c.status === 'aberta').length;
    const compradas = conds.filter(c => c.status === 'comprada').length;
    const parciais = conds.filter(c => c.status === 'parcial').length;
    const devolvidas = conds.filter(c => c.status === 'devolvida').length;
    const totalPecas = conds.reduce((a, c) => a + (c.pecas || []).reduce((b, p) => b + p.qtd, 0), 0);
    const taxa = conds.length ? Math.round((compradas + parciais) / conds.length * 100) : 0;
    rows.push({ nome: v.nome, total: conds.length, abertas, compradas, parciais, devolvidas, totalPecas, taxa });
  });

  if (!rows.length) {
    document.getElementById('rel-content').innerHTML = '<div class="empty">Nenhum dado no período selecionado.</div>';
    return;
  }

  const sumTotal = rows.reduce((a, r) => a + r.total, 0);
  const sumComp = rows.reduce((a, r) => a + r.compradas, 0);
  const sumAb = rows.reduce((a, r) => a + r.abertas, 0);
  const sumPecas = rows.reduce((a, r) => a + r.totalPecas, 0);
  const taxaGeral = sumTotal ? Math.round((rows.reduce((a, r) => a + r.compradas + r.parciais, 0)) / sumTotal * 100) : 0;

  document.getElementById('rel-content').innerHTML = `
    <div class="mg mg4" style="margin-bottom:16px;">
      <div class="met"><div class="met-label">Total condicionais</div><div class="met-value">${sumTotal}</div></div>
      <div class="met"><div class="met-label">Convertidas</div><div class="met-value">${sumComp}</div></div>
      <div class="met"><div class="met-label">Abertas</div><div class="met-value">${sumAb}</div></div>
      <div class="met"><div class="met-label">Taxa de conversão</div><div class="met-value">${taxaGeral}%</div></div>
    </div>
    <div class="card-flush">
      <table class="rep-table">
        <thead>
          <tr>
            <th>Vendedora</th>
            <th>Total</th>
            <th>Compradas</th>
            <th>Parciais</th>
            <th>Devolvidas</th>
            <th>Abertas</th>
            <th>Peças</th>
            <th>Taxa</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td><strong>${r.nome}</strong></td>
              <td>${r.total}</td>
              <td><span class="badge bg-green">${r.compradas}</span></td>
              <td><span class="badge bg-blue">${r.parciais}</span></td>
              <td><span class="badge bg-gray">${r.devolvidas}</span></td>
              <td><span class="badge bg-amber">${r.abertas}</span></td>
              <td>${r.totalPecas}</td>
              <td><strong>${r.taxa}%</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/* ══ ESTOQUE ADMIN ══ */
function renderAdminEstoque() {
  // show shared stock summary
  const shared = getSharedDb();
  // also aggregate from all vendedoras (legacy data)
  const allPecas = shared.pecas || [];
  if (!allPecas.length) {
    document.getElementById('admin-estoque-content').innerHTML = `
      <div class="empty">Nenhuma peça no estoque compartilhado ainda.<br>Acesse o App de Vendas para cadastrar peças.</div>
    `;
    return;
  }
  const low = allPecas.filter(p => p.qtd <= (p.min || 2) && p.qtd > 0).length;
  const zero = allPecas.filter(p => p.qtd <= 0).length;
  document.getElementById('admin-estoque-content').innerHTML = `
    <div class="mg mg3" style="margin-bottom:16px;">
      <div class="met"><div class="met-label">Total de peças</div><div class="met-value">${allPecas.length}</div></div>
      <div class="met warn"><div class="met-label">Estoque baixo</div><div class="met-value">${low}</div></div>
      <div class="met danger"><div class="met-label">Sem estoque</div><div class="met-value">${zero}</div></div>
    </div>
  `;
}

// init
renderDashboard();