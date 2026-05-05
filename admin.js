/* ═══════════════════════════════════════════
   ADMIN.JS — usa utils.js
═══════════════════════════════════════════ */
const session = _getSession();
if (!session || session.role !== 'admin') window.location.href = 'index.html';

document.getElementById('admin-nome').textContent = session ? session.nome : 'Admin';
document.getElementById('admin-ava').textContent  = session ? getInits(session.nome) : 'AD';
document.getElementById('dash-date').textContent  = new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' });

/* ── MODAL ── */
function openModal(id)  { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
window.addEventListener('click', e => { if (e.target.classList.contains('modal-bg')) closeModal(e.target.id); });

/* ── NAV ── */
let currentEqTab = 'todos';
function go(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('on'));
  document.querySelectorAll('.nb').forEach(b => b.classList.remove('on'));
  document.getElementById('s-' + id).classList.add('on');
  const navMap = { dashboard:0, equipe:1, relatorios:2, estoque:3, backup:4, auditoria:5 };
  if (navMap[id] !== undefined) document.querySelectorAll('.nb')[navMap[id]].classList.add('on');
  if (id === 'dashboard')  renderDashboard();
  if (id === 'equipe')     { renderEquipe(); }
  if (id === 'relatorios') { initRelDates(); populateRelVend(); renderRelatorios(); }
  if (id === 'estoque')    renderAdminEstoque();
  if (id === 'backup')     renderBackupPage();
  if (id === 'auditoria')  renderAuditoria();
}

function logout() {
  registrarAuditoria('logout');
  sessionStorage.removeItem('cond_session');
  window.location.href = 'index.html';
}

/* ═══════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════ */
function renderDashboard() {
  const stats = getEstatisticasGerais();
  const { totalAbertas, totalHoje, totalVendas, totalClientes, totalConds, porVend } = stats;
  const taxa = totalConds ? Math.round(totalVendas / totalConds * 100) : 0;

  document.getElementById('dash-metrics').innerHTML = `
    <div class="met"><div class="met-label">Condicionais abertas</div><div class="met-value">${totalAbertas}</div><div class="met-sub">aguardando retorno</div></div>
    <div class="met"><div class="met-label">Criadas hoje</div><div class="met-value">${totalHoje}</div><div class="met-sub">${fmtData(hoje())}</div></div>
    <div class="met"><div class="met-label">Total convertidas</div><div class="met-value">${totalVendas}</div><div class="met-sub">compradas + parciais</div></div>
    <div class="met"><div class="met-label">Taxa de conversão</div><div class="met-value">${taxa}%</div><div class="met-sub">${totalClientes} clientes cadastrados</div></div>
  `;

  // Gráfico de barras — abertas por vendedora
  const maxA = Math.max(...porVend.map(v => v.abertas), 1);
  document.getElementById('dash-abertas').innerHTML = porVend.length ? porVend.map(v => `
    <div style="padding:10px 16px;" onclick="go('relatorios')" style="cursor:pointer;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="ava role-vendedora" style="width:28px;height:28px;font-size:10px;flex-shrink:0;">${getInits(v.nome)}</div>
          <span style="font-size:13px;font-weight:500;">${v.nome}</span>
        </div>
        <div style="text-align:right;">
          <span style="font-size:16px;font-weight:500;">${v.abertas}</span>
          <span style="font-size:11px;color:var(--text3);margin-left:3px;">abertas</span>
        </div>
      </div>
      <div style="height:5px;background:var(--surface3);border-radius:3px;overflow:hidden;">
        <div style="height:100%;width:${maxA > 0 ? Math.round(v.abertas/maxA*100) : 0}%;background:var(--green);border-radius:3px;transition:width 0.4s;"></div>
      </div>
      <div style="font-size:11px;color:var(--text3);margin-top:3px;">${v.total} total · ${v.hoje} hoje · taxa ${v.taxa}%</div>
    </div>
  `).join('') : '<div class="empty">Nenhuma vendedora ativa.</div>';

  // Resumo de hoje
  const hojeStr = hoje();
  const allHoje = [];
  getUsers().filter(u => u.role === 'vendedora' && u.ativo).forEach(v => {
    const db = getUserDb(v.id);
    db.condicionais.filter(c => c.data === hojeStr).forEach(c => {
      const cl = db.clientes.find(x => x.id === c.clienteId);
      allHoje.push({ ...c, vendNome: v.nome, clienteNome: cl ? cl.nome : '—' });
    });
  });
  document.getElementById('dash-hoje').innerHTML = allHoje.length ? allHoje.slice(0, 8).map(c => `
    <div class="row" style="cursor:default;">
      <div class="row-info">
        <div class="row-name">${c.clienteNome}</div>
        <div class="row-sub">via ${c.vendNome} · ${(c.pecas||[]).reduce((a,p)=>a+p.qtd,0)} peças</div>
      </div>
      <span class="badge ${statusBadge(c.status)}">${statusLabel(c.status)}</span>
    </div>
  `).join('') : '<div class="empty" style="padding:2rem;">Nenhuma condicional hoje.</div>';

  // Atividade recente
  const allRec = [];
  getUsers().filter(u => u.role === 'vendedora' && u.ativo).forEach(v => {
    const db = getUserDb(v.id);
    db.condicionais.forEach(c => {
      const cl = db.clientes.find(x => x.id === c.clienteId);
      allRec.push({ ...c, vendNome: v.nome, clienteNome: cl ? cl.nome : '—' });
    });
  });
  allRec.sort((a, b) => (b.criadoEm||b.data||'').localeCompare(a.criadoEm||a.data||''));
  document.getElementById('dash-recente').innerHTML = allRec.length ? allRec.slice(0, 12).map(c => `
    <div class="row" style="cursor:default;">
      <div class="row-info">
        <div class="row-name">${c.clienteNome}</div>
        <div class="row-sub">${c.vendNome} · ${fmtData(c.data)} · ${(c.pecas||[]).reduce((a,p)=>a+p.qtd,0)} peça(s)</div>
      </div>
      <span class="badge ${statusBadge(c.status)}">${statusLabel(c.status)}</span>
    </div>
  `).join('') : '<div class="empty">Nenhuma condicional registrada ainda.</div>';
}

/* ═══════════════════════════════════════════
   EQUIPE
═══════════════════════════════════════════ */
function eqTab(tab, el) {
  currentEqTab = tab;
  document.querySelectorAll('#eq-tabs .tab').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  renderEquipe();
}

function renderEquipe() {
  const users    = getUsers().filter(u => u.id !== 'admin');
  const filtered = currentEqTab === 'todos' ? users : users.filter(u => u.role === currentEqTab);
  const el       = document.getElementById('equipe-lista');
  if (!filtered.length) { el.innerHTML = '<div class="empty">Nenhum usuário nesta categoria.</div>'; return; }
  el.innerHTML = filtered.map(u => {
    const db    = getUserDb(u.id);
    const stats = u.role === 'vendedora'
      ? `${db.clientes.length} clientes · ${db.condicionais.filter(c=>c.status==='aberta').length} abertas`
      : '';
    return `
      <div class="row">
        <div class="ava role-${u.role}">${getInits(u.nome)}</div>
        <div class="row-info">
          <div class="row-name">${u.nome} ${!u.ativo ? '<span class="badge bg-red" style="font-size:10px;">Inativo</span>' : ''}</div>
          <div class="row-sub">@${u.user} · <span class="badge ${roleBadge(u.role)}">${roleLabel(u.role)}</span>${stats ? ' · ' + stats : ''}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-xs btn-sm" onclick="editUser('${u.id}')">Editar</button>
          ${u.id !== session.id ? `<button class="btn btn-xs ${u.ativo ? 'btn-r' : ''}" onclick="confirmToggle('${u.id}')">${u.ativo ? 'Desativar' : 'Ativar'}</button>` : ''}
        </div>
      </div>`;
  }).join('');
}

function editUser(id) {
  const u = getUsers().find(x => x.id === id);
  if (!u) return;
  document.getElementById('modal-user-title').textContent = 'Editar usuário';
  document.getElementById('u-id').value    = u.id;
  document.getElementById('u-nome').value  = u.nome;
  document.getElementById('u-user').value  = u.user;
  document.getElementById('u-pass').value  = '';
  document.getElementById('u-role').value  = u.role;
  document.getElementById('u-ativo').value = String(u.ativo);
  openModal('modal-user');
}

function salvarUser() {
  const id   = document.getElementById('u-id').value;
  const nome = document.getElementById('u-nome').value.trim();
  const user = document.getElementById('u-user').value.trim().toLowerCase();
  const pass = document.getElementById('u-pass').value;
  const role = document.getElementById('u-role').value;
  const ativo = document.getElementById('u-ativo').value === 'true';

  if (!nome || !user) { toast('Nome e usuário são obrigatórios.', 'erro'); return; }
  const erroUser = validarUsuario(user);
  if (erroUser) { toast(erroUser, 'erro'); return; }

  const users = getUsers();
  if (id) {
    const u = users.find(x => x.id === id);
    if (!u) return;
    u.nome = nome; u.user = user; u.role = role; u.ativo = ativo;
    if (pass) {
      const erroPass = validarSenha(pass);
      if (erroPass) { toast(erroPass, 'erro'); return; }
      u.pass = hashSimples(pass);
    }
    registrarAuditoria('usuario_editado', { id, nome });
  } else {
    const erroPass = validarSenha(pass);
    if (erroPass) { toast(erroPass, 'erro'); return; }
    if (users.find(x => x.user === user)) { toast('Usuário já existe.', 'erro'); return; }
    users.push({ id: 'u_' + uid(), user, pass: hashSimples(pass), nome, role, ativo });
    registrarAuditoria('usuario_criado', { nome, role });
  }
  saveUsers(users);
  document.getElementById('u-id').value = '';
  document.getElementById('modal-user-title').textContent = 'Novo usuário';
  closeModal('modal-user');
  renderEquipe();
  toast('Usuário salvo com sucesso!');
}

function confirmToggle(id) {
  const u = getUsers().find(x => x.id === id);
  if (!u) return;
  confirmar(
    u.ativo ? 'Desativar usuário' : 'Ativar usuário',
    `Tem certeza que deseja ${u.ativo ? 'desativar' : 'ativar'} ${u.nome}?`,
    () => {
      const users = getUsers();
      const uu = users.find(x => x.id === id);
      if (uu) { uu.ativo = !uu.ativo; }
      saveUsers(users);
      registrarAuditoria('usuario_toggle', { id, ativo: !u.ativo, nome: u.nome });
      renderEquipe();
      toast(uu.ativo ? 'Usuário ativado.' : 'Usuário desativado.', 'info');
    }
  );
}

/* ═══════════════════════════════════════════
   RELATÓRIOS COM GRÁFICOS
═══════════════════════════════════════════ */
function initRelDates() {
  const to = new Date(); const from = new Date(); from.setDate(from.getDate() - 30);
  document.getElementById('rel-to').value   = to.toISOString().split('T')[0];
  document.getElementById('rel-from').value = from.toISOString().split('T')[0];
}
function populateRelVend() {
  const sel   = document.getElementById('rel-vend');
  const users = getUsers().filter(u => u.role === 'vendedora' && u.ativo);
  sel.innerHTML = '<option value="">Todas</option>' + users.map(u => `<option value="${u.id}">${u.nome}</option>`).join('');
}

function renderRelatorios() {
  const from   = document.getElementById('rel-from').value;
  const to     = document.getElementById('rel-to').value;
  const vendId = document.getElementById('rel-vend').value;
  const users  = getUsers().filter(u => u.role === 'vendedora' && u.ativo && (!vendId || u.id === vendId));

  const rows = [];
  users.forEach(v => {
    const db = getUserDb(v.id);
    const conds = db.condicionais.filter(c => (!from || c.data >= from) && (!to || c.data <= to));
    const compradas  = conds.filter(c => c.status === 'comprada').length;
    const parciais   = conds.filter(c => c.status === 'parcial').length;
    const devolvidas = conds.filter(c => c.status === 'devolvida').length;
    const abertas    = conds.filter(c => c.status === 'aberta').length;
    const totalPecas = conds.reduce((a,c)=>a+(c.pecas||[]).reduce((b,p)=>b+p.qtd,0),0);
    const taxa       = conds.length ? Math.round((compradas + parciais) / conds.length * 100) : 0;
    rows.push({ nome: v.nome, id: v.id, total: conds.length, compradas, parciais, devolvidas, abertas, totalPecas, taxa });
  });

  if (!rows.length) { document.getElementById('rel-content').innerHTML = '<div class="empty">Nenhum dado no período.</div>'; return; }

  const sumTotal = rows.reduce((a,r)=>a+r.total,0);
  const sumComp  = rows.reduce((a,r)=>a+r.compradas,0);
  const sumParcial = rows.reduce((a,r)=>a+r.parciais,0);
  const sumAb    = rows.reduce((a,r)=>a+r.abertas,0);
  const taxaGeral = sumTotal ? Math.round((sumComp + sumParcial) / sumTotal * 100) : 0;
  const maxTotal  = Math.max(...rows.map(r => r.total), 1);

  document.getElementById('rel-content').innerHTML = `
    <div class="mg mg4" style="margin-bottom:16px;">
      <div class="met"><div class="met-label">Total condicionais</div><div class="met-value">${sumTotal}</div></div>
      <div class="met"><div class="met-label">Convertidas</div><div class="met-value">${sumComp + sumParcial}</div></div>
      <div class="met"><div class="met-label">Em aberto</div><div class="met-value">${sumAb}</div></div>
      <div class="met"><div class="met-label">Taxa de conversão</div><div class="met-value">${taxaGeral}%</div></div>
    </div>

    <!-- Gráfico visual por vendedora -->
    <p class="sec-label">Volume por vendedora</p>
    <div class="card" style="margin-bottom:16px;">
      ${rows.map(r => `
        <div style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px;">
            <span style="font-weight:500;">${r.nome}</span>
            <span style="color:var(--text2);">${r.total} condicionais · <strong>${r.taxa}%</strong> conversão</span>
          </div>
          <div style="height:10px;background:var(--surface3);border-radius:5px;overflow:hidden;display:flex;gap:1px;">
            <div style="height:100%;width:${maxTotal>0?Math.round(r.compradas/maxTotal*100):0}%;background:var(--green);border-radius:5px 0 0 5px;transition:width 0.4s;" title="Compradas: ${r.compradas}"></div>
            <div style="height:100%;width:${maxTotal>0?Math.round(r.parciais/maxTotal*100):0}%;background:#185FA5;" title="Parciais: ${r.parciais}"></div>
            <div style="height:100%;width:${maxTotal>0?Math.round(r.devolvidas/maxTotal*100):0}%;background:var(--surface2);border:0.5px solid var(--border2);" title="Devolvidas: ${r.devolvidas}"></div>
          </div>
          <div style="display:flex;gap:12px;margin-top:4px;font-size:11px;color:var(--text3);">
            <span>● Compradas: ${r.compradas}</span>
            <span>● Parciais: ${r.parciais}</span>
            <span>● Devolvidas: ${r.devolvidas}</span>
            <span>● Abertas: ${r.abertas}</span>
          </div>
        </div>
      `).join('')}
    </div>

    <!-- Tabela detalhada -->
    <p class="sec-label">Tabela detalhada</p>
    <div class="card-flush">
      <table class="rep-table">
        <thead><tr>
          <th>Vendedora</th><th>Total</th><th>Compradas</th><th>Parciais</th>
          <th>Devolvidas</th><th>Abertas</th><th>Peças</th><th>Taxa</th>
        </tr></thead>
        <tbody>
          ${rows.map(r => `<tr>
            <td><strong>${r.nome}</strong></td>
            <td>${r.total}</td>
            <td><span class="badge bg-green">${r.compradas}</span></td>
            <td><span class="badge bg-blue">${r.parciais}</span></td>
            <td><span class="badge bg-gray">${r.devolvidas}</span></td>
            <td><span class="badge bg-amber">${r.abertas}</span></td>
            <td>${r.totalPecas}</td>
            <td><strong style="color:${r.taxa >= 50 ? 'var(--green)' : 'var(--text)'};">${r.taxa}%</strong></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>

    <div style="margin-top:12px;display:flex;gap:8px;">
      <button class="btn btn-sm btn-p" onclick="exportarRelatorioCSV()">⬇ Exportar CSV</button>
    </div>
  `;
}

function exportarRelatorioCSV() {
  const from   = document.getElementById('rel-from').value;
  const to     = document.getElementById('rel-to').value;
  const vendId = document.getElementById('rel-vend').value;
  const users  = getUsers().filter(u => u.role === 'vendedora' && u.ativo && (!vendId || u.id === vendId));

  let csv = 'Vendedora,Data,Cliente,Peças,Status\n';
  users.forEach(v => {
    const db = getUserDb(v.id);
    db.condicionais
      .filter(c => (!from || c.data >= from) && (!to || c.data <= to))
      .forEach(c => {
        const cl  = db.clientes.find(x => x.id === c.clienteId);
        const qtd = (c.pecas||[]).reduce((a,p)=>a+p.qtd,0);
        csv += `"${v.nome}","${c.data||''}","${cl ? cl.nome : '—'}",${qtd},"${statusLabel(c.status)}"\n`;
      });
  });

  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a'); a.href = url; a.download = `relatorio-${hoje()}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  registrarAuditoria('relatorio_exportado_csv');
  toast('CSV exportado!');
}

/* ═══════════════════════════════════════════
   ESTOQUE
═══════════════════════════════════════════ */
function renderAdminEstoque() {
  const shared = getSharedDb();
  const pecas  = shared.pecas || [];
  if (!pecas.length) {
    document.getElementById('admin-estoque-content').innerHTML = '<div class="empty">Nenhuma peça no estoque ainda.<br>Acesse o App de Vendas para cadastrar peças.</div>';
    return;
  }
  const low  = pecas.filter(p => p.qtd > 0 && p.qtd <= (p.min || 2)).length;
  const zero = pecas.filter(p => p.qtd <= 0).length;
  const ok   = pecas.length - low - zero;

  document.getElementById('admin-estoque-content').innerHTML = `
    <div class="mg mg4" style="margin-bottom:16px;">
      <div class="met"><div class="met-label">Total de peças</div><div class="met-value">${pecas.length}</div></div>
      <div class="met"><div class="met-label">Em estoque normal</div><div class="met-value" style="color:var(--green);">${ok}</div></div>
      <div class="met"><div class="met-label">Estoque baixo</div><div class="met-value" style="color:#D97706;">${low}</div></div>
      <div class="met"><div class="met-label">Sem estoque</div><div class="met-value" style="color:#E24B4A;">${zero}</div></div>
    </div>
    ${zero > 0 ? `<div class="alert alert-warn" style="margin-bottom:14px;">⚠️ ${zero} peça(s) com estoque zerado. Verifique o App de Vendas.</div>` : ''}
    <div class="card-flush">
      <table class="rep-table">
        <thead><tr><th>Peça</th><th>Cat.</th><th>Tam.</th><th>Qtd</th><th>Mín.</th><th>Status</th></tr></thead>
        <tbody>
          ${pecas.map(p => {
            const st = p.qtd <= 0 ? ['bg-red','Zerado'] : p.qtd <= (p.min||2) ? ['bg-amber','Baixo'] : ['bg-green','OK'];
            return `<tr>
              <td><strong>${p.nome}</strong></td>
              <td>${p.cat||'—'}</td><td>${p.tam||'—'}</td>
              <td>${p.qtd}</td><td>${p.min||2}</td>
              <td><span class="badge ${st[0]}">${st[1]}</span></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/* ═══════════════════════════════════════════
   BACKUP E RESTAURAÇÃO
═══════════════════════════════════════════ */
function renderBackupPage() {
  const backup  = gerarBackup();
  const users   = getUsers();
  const vendedoras = users.filter(u => u.role === 'vendedora');
  let totalConds = 0, totalClientes = 0;
  vendedoras.forEach(v => {
    const db = getUserDb(v.id);
    totalConds   += db.condicionais.length;
    totalClientes += db.clientes.length;
  });
  const shared = getSharedDb();
  const dataSize = (() => {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith('cond_')) total += (localStorage.getItem(key)||'').length;
    }
    return (total / 1024).toFixed(1);
  })();

  document.getElementById('s-backup').innerHTML = `
    <p class="pg-title">Backup e Restauração</p>
    <div class="mg mg4" style="margin-bottom:20px;">
      <div class="met"><div class="met-label">Usuários</div><div class="met-value">${users.length}</div></div>
      <div class="met"><div class="met-label">Clientes</div><div class="met-value">${totalClientes}</div></div>
      <div class="met"><div class="met-label">Condicionais</div><div class="met-value">${totalConds}</div></div>
      <div class="met"><div class="met-label">Uso do storage</div><div class="met-value">${dataSize}kb</div><div class="met-sub">limite ~5.000kb</div></div>
    </div>

    <div class="mg mg2">
      <div class="card">
        <p style="font-size:15px;font-weight:500;margin-bottom:6px;">⬇ Exportar backup</p>
        <p style="font-size:13px;color:var(--text2);margin-bottom:14px;">Baixa um arquivo JSON com todos os dados do sistema: usuários, clientes, condicionais, estoque e histórico.</p>
        <div style="background:var(--surface2);border-radius:var(--r);padding:10px 14px;font-size:12px;color:var(--text2);margin-bottom:14px;">
          <strong>${totalConds}</strong> condicionais · <strong>${totalClientes}</strong> clientes · <strong>${shared.pecas.length}</strong> peças · <strong>${dataSize}kb</strong>
        </div>
        <button class="btn btn-g" onclick="downloadBackup(); toast('Backup baixado com sucesso!')">⬇ Baixar backup agora</button>
      </div>

      <div class="card">
        <p style="font-size:15px;font-weight:500;margin-bottom:6px;">⬆ Restaurar backup</p>
        <p style="font-size:13px;color:var(--text2);margin-bottom:14px;">Carrega um arquivo de backup gerado anteriormente. <strong>Atenção:</strong> substitui todos os dados atuais.</p>
        <div class="alert alert-warn" style="margin-bottom:14px;font-size:12px;">⚠️ Esta ação não pode ser desfeita. Faça um backup antes de restaurar.</div>
        <input type="file" id="backup-file" accept=".json" style="margin-bottom:10px;" onchange="previewBackup(this)">
        <div id="backup-preview" style="display:none;background:var(--surface2);border-radius:var(--r);padding:10px 14px;font-size:12px;color:var(--text2);margin-bottom:12px;"></div>
        <button class="btn btn-r" id="btn-restaurar" style="display:none;" onclick="confirmarRestauro()">⬆ Restaurar</button>
      </div>
    </div>

    <p class="sec-label" style="margin-top:8px;">Backups automáticos — dica</p>
    <div class="card" style="font-size:13px;color:var(--text2);">
      Faça um backup a cada semana e guarde os arquivos em local seguro (Google Drive, pendrive). O localStorage do navegador pode ser limpo pelo usuário a qualquer momento.
    </div>
  `;
}

let _backupFileData = null;
function previewBackup(input) {
  const file = input.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      _backupFileData = e.target.result;
      const vends = Object.keys(data.dados.vendedoras || {}).length;
      document.getElementById('backup-preview').style.display = 'block';
      document.getElementById('backup-preview').innerHTML = `
        <strong>Arquivo válido ✓</strong><br>
        Gerado em: ${fmtDataHora(data.geradoEm)} por ${data.geradoPor}<br>
        Versão: ${data.versao} · ${data.dados.users?.length||0} usuários · ${vends} vendedoras
      `;
      document.getElementById('btn-restaurar').style.display = '';
    } catch(err) {
      document.getElementById('backup-preview').style.display = 'block';
      document.getElementById('backup-preview').textContent = 'Arquivo inválido.';
      document.getElementById('btn-restaurar').style.display = 'none';
    }
  };
  reader.readAsText(file);
}
function confirmarRestauro() {
  if (!_backupFileData) return;
  confirmar(
    'Restaurar backup',
    'Esta ação irá substituir TODOS os dados atuais do sistema. Tem certeza?',
    () => {
      const res = restaurarBackup(_backupFileData);
      if (res.ok) { toast(res.msg); setTimeout(() => location.reload(), 1500); }
      else toast(res.msg, 'erro');
    }
  );
}

/* ═══════════════════════════════════════════
   AUDITORIA
═══════════════════════════════════════════ */
function renderAuditoria() {
  const logs  = getAudit();
  const acaoLabels = {
    login_ok: 'Login', login_falhou: 'Tentativa de login inválida',
    logout: 'Logout', usuario_criado: 'Usuário criado', usuario_editado: 'Usuário editado',
    usuario_toggle: 'Ativação/desativação', backup_gerado: 'Backup gerado',
    backup_restaurado: 'Backup restaurado', relatorio_exportado_csv: 'Relatório exportado',
  };
  document.getElementById('s-auditoria').innerHTML = `
    <div class="hrow">
      <p class="pg-title">Log de auditoria</p>
      <button class="btn btn-sm" onclick="confirmar('Limpar log','Apagar todos os registros de auditoria?',() => { localStorage.removeItem('cond_audit'); renderAuditoria(); toast('Log limpo.'); })">Limpar log</button>
    </div>
    ${logs.length ? `
    <div class="card-flush">
      <table class="rep-table">
        <thead><tr><th>Data/hora</th><th>Usuário</th><th>Perfil</th><th>Ação</th></tr></thead>
        <tbody>
          ${logs.slice(0, 100).map(l => `
            <tr>
              <td style="font-size:12px;color:var(--text2);">${fmtDataHora(l.ts)}</td>
              <td><strong>${l.user}</strong></td>
              <td><span class="badge ${roleBadge(l.role)}">${roleLabel(l.role)}</span></td>
              <td>${acaoLabels[l.acao] || l.acao}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : '<div class="empty">Nenhum registro ainda.</div>'}
  `;
}

/* ── INIT ── */
initNotifBadge('admin', 'notif-badge');
renderDashboard();
