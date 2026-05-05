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
  if (navMap[id] !== undefined) document.querySelectorAll('.nb')[navMap[id]]?.classList.add('on');
  if (navMap[id] !== undefined) document.querySelectorAll('.nb')[navMap[id]].classList.add('on');
  if (id === 'dashboard')  renderDashboard();
  if (id === 'equipe')     { renderEquipe(); }
  if (id === 'relatorios') { initRelDates(); populateRelVend(); renderRelatorios(); }
  if (id === 'estoque')    { renderEstoqueAdmin(); }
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
function renderAdminEstoque() { renderEstoqueAdmin(); }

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

/* ═══════════════════════════════════════════════════════════
   GESTÃO DE ESTOQUE — ADMIN
   • CRUD completo de peças (com foto, custo, fornecedor)
   • Entrada de mercadoria
   • Saída manual / ajuste de inventário / devolução
   • Histórico de movimentos com filtros
   • Alertas de estoque baixo/zerado
   • Montadora também pode dar entrada (via montadora.js)
═══════════════════════════════════════════════════════════ */

let stkCurrentTab = 'grid';
let stkCurrentFoto = null;
let stkEditingId   = null;

/* ── helpers estoque ── */
function getShared()       { return getSharedDb(); }
function saveShared(sh)    { saveSharedDb(sh); }
function getPecas()        { return getShared().peca || getShared().pecas || []; }
function getMovimentos()   { return getShared().movimentos || []; }

function getDisponivelAdmin(peca) {
  const movs = getMovimentos();
  // Calcula estoque real pelo histórico de condicionais abertas
  const vendedoras = getUsers().filter(u => u.role === 'vendedora' && u.ativo);
  let emCond = 0;
  vendedoras.forEach(v => {
    const db = getUserDb(v.id);
    db.condicionais.filter(c => c.status === 'aberta').forEach(c => {
      const item = (c.pecas || []).find(x => x.pecaId === peca.id);
      if (item) emCond += item.qtd;
    });
  });
  return Math.max(0, (peca.qtd || 0) - emCond);
}

/* ── nav ── */
function stkTab(tab, el) {
  stkCurrentTab = tab;
  document.querySelectorAll('#stk-tabs .tab').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  ['grid','tabela','historico','alertas'].forEach(t => {
    document.getElementById('stk-' + t).style.display = t === tab ? '' : 'none';
  });
  renderEstoqueAdmin();
}

/* ── RENDER PRINCIPAL ── */
function renderEstoqueAdmin() {
  const shared = getShared();
  const pecas  = shared.pecas || [];
  const movs   = shared.movimentos || [];
  const q      = (document.getElementById('stk-search')?.value || '').toLowerCase();

  const filtradas = pecas.filter(p =>
    !q ||
    p.nome.toLowerCase().includes(q) ||
    (p.barcode && p.barcode.includes(q)) ||
    (p.cat && p.cat.toLowerCase().includes(q)) ||
    (p.fornecedor && p.fornecedor.toLowerCase().includes(q))
  );

  const zeradas  = pecas.filter(p => (p.qtd || 0) <= 0).length;
  const baixas   = pecas.filter(p => (p.qtd || 0) > 0 && (p.qtd || 0) <= (p.min || 2)).length;
  const ok       = pecas.length - zeradas - baixas;
  const totalVal = pecas.reduce((a, p) => a + (parseFloat(p.preco || 0) * (p.qtd || 0)), 0);

  document.getElementById('stk-metrics').innerHTML = `
    <div class="met">
      <div class="met-label">Total de peças</div>
      <div class="met-value">${pecas.length}</div>
      <div class="met-sub">${filtradas.length !== pecas.length ? filtradas.length + ' filtradas' : 'cadastradas'}</div>
    </div>
    <div class="met">
      <div class="met-label">Estoque normal</div>
      <div class="met-value" style="color:var(--green);">${ok}</div>
      <div class="met-sub">acima do mínimo</div>
    </div>
    <div class="met">
      <div class="met-label">Estoque baixo</div>
      <div class="met-value" style="color:#D97706;">${baixas}</div>
      <div class="met-sub">abaixo do mínimo</div>
    </div>
    <div class="met">
      <div class="met-label">Zeradas</div>
      <div class="met-value" style="color:var(--red-text);">${zeradas}</div>
      <div class="met-sub">sem estoque</div>
    </div>
  `;

  if (stkCurrentTab === 'grid')     renderStkGrid(filtradas);
  if (stkCurrentTab === 'tabela')   renderStkTabela(filtradas);
  if (stkCurrentTab === 'historico') renderStkHistorico(movs, pecas, q);
  if (stkCurrentTab === 'alertas')  renderStkAlertas(pecas);
}

/* ── GRADE ── */
function renderStkGrid(pecas) {
  const el = document.getElementById('stk-grid');
  if (!pecas.length) {
    el.innerHTML = '<div class="empty">Nenhuma peça cadastrada ainda. Clique em "+ Nova peça" para começar.</div>';
    return;
  }
  el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:10px;padding:4px 0;">
    ${pecas.map(p => {
      const disp = getDisponivelAdmin(p);
      const st   = disp <= 0 ? 'zero' : disp <= (p.min || 2) ? 'low' : 'ok';
      const stCor = { zero:'var(--red-text)', low:'#D97706', ok:'var(--green-text)' }[st];
      const stBg  = { zero:'var(--red-bg)',  low:'var(--amber-bg)', ok:'var(--green-bg)' }[st];
      const emCond = (p.qtd || 0) - disp;
      return `
        <div onclick="abrirDetalhePeca('${p.id}')" style="
          background:var(--surface);border:0.5px solid var(--border);border-radius:var(--rlg);
          overflow:hidden;cursor:pointer;transition:all .15s;"
          onmouseover="this.style.boxShadow='0 2px 10px rgba(0,0,0,.08)';this.style.borderColor='var(--border2)'"
          onmouseout="this.style.boxShadow='';this.style.borderColor='var(--border)'">
          <div style="height:110px;background:var(--surface2);display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;">
            ${p.foto
              ? `<img src="${p.foto}" style="width:100%;height:100%;object-fit:cover;" loading="lazy">`
              : `<svg width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.3" viewBox="0 0 24 24" opacity=".3"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`}
            ${emCond > 0 ? `<div style="position:absolute;top:6px;right:6px;background:var(--amber-bg);color:var(--amber-text);border-radius:10px;font-size:10px;font-weight:600;padding:2px 6px;">${emCond} em cond.</div>` : ''}
          </div>
          <div style="padding:9px 11px;">
            <div style="font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${p.nome}">${p.nome}</div>
            <div style="font-size:11px;color:var(--text2);margin-top:2px;">${[p.cat, p.tam, p.cor].filter(Boolean).join(' · ') || '—'}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:7px;">
              <span style="font-size:13px;font-weight:600;color:${stCor};background:${stBg};padding:2px 8px;border-radius:20px;">${disp} disp.</span>
              ${p.preco ? `<span style="font-size:12px;color:var(--text2);">R$${parseFloat(p.preco).toFixed(2).replace('.',',')}</span>` : ''}
            </div>
            <div style="height:3px;background:var(--surface3);border-radius:2px;margin-top:7px;overflow:hidden;">
              <div style="height:100%;width:${Math.min(100, Math.round(disp / Math.max(p.qtd || 1, 1) * 100))}%;background:${stCor};border-radius:2px;transition:width .3s;"></div>
            </div>
            <div style="display:flex;gap:4px;margin-top:9px;">
              <button class="btn btn-xs" style="flex:1;font-size:11px;padding:4px 0;" onclick="event.stopPropagation();abrirModalEntrada('${p.id}')">+ Entrada</button>
              <button class="btn btn-xs" style="flex:1;font-size:11px;padding:4px 0;" onclick="event.stopPropagation();abrirModalSaida('${p.id}')">Saída</button>
              <button class="btn btn-xs" style="font-size:11px;padding:4px 7px;" onclick="event.stopPropagation();abrirModalPeca('${p.id}')" title="Editar">✎</button>
            </div>
          </div>
        </div>`;
    }).join('')}
  </div>`;
}

/* ── TABELA ── */
function renderStkTabela(pecas) {
  const el = document.getElementById('stk-tabela');
  if (!pecas.length) { el.innerHTML = '<div class="empty">Nenhuma peça encontrada.</div>'; return; }
  el.innerHTML = `<div class="card-flush">
    <table class="rep-table">
      <thead><tr>
        <th></th><th>Nome</th><th>Barcode</th><th>Cat.</th><th>Tam.</th>
        <th>Custo</th><th>Venda</th><th>Total</th><th>Disp.</th><th>Em cond.</th><th>Mín.</th><th>Fornecedor</th><th></th>
      </tr></thead>
      <tbody>
        ${pecas.map(p => {
          const disp   = getDisponivelAdmin(p);
          const emCond = (p.qtd || 0) - disp;
          const st     = disp <= 0 ? 'color:var(--red-text);font-weight:600'
                       : disp <= (p.min || 2) ? 'color:#D97706;font-weight:600' : '';
          return `<tr>
            <td style="width:36px;">
              <div style="width:34px;height:42px;border-radius:5px;overflow:hidden;background:var(--surface2);display:flex;align-items:center;justify-content:center;">
                ${p.foto ? `<img src="${p.foto}" style="width:100%;height:100%;object-fit:cover;" loading="lazy">` : ''}
              </div>
            </td>
            <td style="font-weight:500;max-width:160px;"><span title="${p.nome}" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${p.nome}</span></td>
            <td style="font-family:'DM Mono',monospace;font-size:12px;">${p.barcode || '—'}</td>
            <td>${p.cat || '—'}</td>
            <td>${p.tam || '—'}</td>
            <td>${p.custo ? 'R$' + parseFloat(p.custo).toFixed(2).replace('.',',') : '—'}</td>
            <td>${p.preco ? 'R$' + parseFloat(p.preco).toFixed(2).replace('.',',') : '—'}</td>
            <td>${p.qtd || 0}</td>
            <td style="${st}">${disp}</td>
            <td>${emCond > 0 ? `<span class="badge bg-amber">${emCond}</span>` : '—'}</td>
            <td>${p.min || 2}</td>
            <td style="font-size:12px;color:var(--text2);">${p.fornecedor || '—'}</td>
            <td>
              <div style="display:flex;gap:4px;">
                <button class="btn btn-xs" onclick="abrirModalEntrada('${p.id}')" title="Entrada">+</button>
                <button class="btn btn-xs" onclick="abrirModalSaida('${p.id}')" title="Saída">−</button>
                <button class="btn btn-xs" onclick="abrirModalPeca('${p.id}')" title="Editar">✎</button>
              </div>
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>`;
}

/* ── HISTÓRICO ── */
function renderStkHistorico(movs, pecas, q) {
  const el = document.getElementById('stk-historico');

  // Filtros de histórico
  const filtro = document.getElementById('hist-filtro-tipo')?.value || '';
  const filtroData = document.getElementById('hist-filtro-data')?.value || '';

  let lista = [...movs].reverse();
  if (q) lista = lista.filter(m => {
    const p = pecas.find(x => x.id === m.pecaId);
    return p && (p.nome.toLowerCase().includes(q) || (p.barcode || '').includes(q));
  });
  if (filtro) lista = lista.filter(m => m.tipo === filtro);
  if (filtroData) lista = lista.filter(m => (m.data || '').startsWith(filtroData.slice(0, 7)));

  const tipoMap  = { entrada:'Entrada', saida:'Saída manual', devolucao:'Dev. fornecedor', ajuste:'Ajuste', venda:'Venda (cond.)', saida_cond:'Saída (cond.)' };
  const clsMap   = { entrada:'bg-green', saida:'bg-red', devolucao:'bg-blue', ajuste:'bg-gray', venda:'bg-green', saida_cond:'bg-amber' };
  const iconeMap = { entrada:'↓', saida:'↑', devolucao:'↩', ajuste:'⇄', venda:'✓', saida_cond:'↑' };

  el.innerHTML = `
    <div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap;align-items:center;">
      <select id="hist-filtro-tipo" style="margin:0;padding:8px 12px;font-size:13px;border:0.5px solid var(--border2);border-radius:var(--r);font-family:'DM Sans',sans-serif;background:var(--surface);color:var(--text);outline:none;"
        onchange="renderEstoqueAdmin()">
        <option value="">Todos os tipos</option>
        <option value="entrada">Entradas</option>
        <option value="saida">Saídas manuais</option>
        <option value="ajuste">Ajustes</option>
        <option value="devolucao">Devoluções</option>
        <option value="saida_cond">Saídas (condicional)</option>
      </select>
      <input type="month" id="hist-filtro-data" style="margin:0;padding:8px 12px;font-size:13px;border:0.5px solid var(--border2);border-radius:var(--r);font-family:'DM Sans',sans-serif;background:var(--surface);color:var(--text);outline:none;"
        onchange="renderEstoqueAdmin()" placeholder="Mês">
      <span style="font-size:13px;color:var(--text2);">${lista.length} registro(s)</span>
      <button class="btn btn-sm" onclick="exportarMovCSV()">⬇ CSV</button>
    </div>
    ${lista.length
      ? `<div class="card-flush">
          <table class="rep-table">
            <thead><tr><th>Data</th><th>Peça</th><th>Tipo</th><th>Qtd</th><th>Custo unit.</th><th>Fornecedor</th><th>Observação</th><th>Responsável</th></tr></thead>
            <tbody>
              ${lista.slice(0, 200).map(m => {
                const p = pecas.find(x => x.id === m.pecaId);
                const sinal = m.qtd > 0 ? '+' : '';
                const cor   = m.qtd > 0 ? 'var(--green-text)' : 'var(--red-text)';
                return `<tr>
                  <td style="font-size:12px;white-space:nowrap;">${fmtData(m.data)}</td>
                  <td style="font-weight:500;">${p ? p.nome : '<span style="color:var(--text3);">Peça removida</span>'}</td>
                  <td><span class="badge ${clsMap[m.tipo] || 'bg-gray'}">${iconeMap[m.tipo] || ''} ${tipoMap[m.tipo] || m.tipo}</span></td>
                  <td style="font-weight:600;color:${cor};">${sinal}${m.qtd}</td>
                  <td style="font-size:12px;">${m.custo ? 'R$' + parseFloat(m.custo).toFixed(2).replace('.',',') : '—'}</td>
                  <td style="font-size:12px;color:var(--text2);">${m.fornecedor || '—'}</td>
                  <td style="font-size:12px;color:var(--text2);">${m.obs || '—'}</td>
                  <td style="font-size:12px;color:var(--text2);">${m.responsavel || '—'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`
      : '<div class="empty">Nenhuma movimentação encontrada.</div>'
    }
  `;
}

/* ── ALERTAS ── */
function renderStkAlertas(pecas) {
  const el     = document.getElementById('stk-alertas');
  const zeradas = pecas.filter(p => (p.qtd || 0) <= 0);
  const baixas  = pecas.filter(p => (p.qtd || 0) > 0 && (p.qtd || 0) <= (p.min || 2));

  const bloco = (titulo, lista, cor, icone) => {
    if (!lista.length) return '';
    return `
      <div style="margin-bottom:20px;">
        <p class="sec-label" style="color:${cor};">${icone} ${titulo} (${lista.length})</p>
        <div class="card-flush">
          ${lista.map(p => {
            const disp   = getDisponivelAdmin(p);
            const emCond = (p.qtd || 0) - disp;
            return `<div class="row">
              <div style="width:38px;height:46px;border-radius:6px;overflow:hidden;background:var(--surface2);flex-shrink:0;display:flex;align-items:center;justify-content:center;">
                ${p.foto ? `<img src="${p.foto}" style="width:100%;height:100%;object-fit:cover;">` : ''}
              </div>
              <div class="row-info">
                <div class="row-name">${p.nome}</div>
                <div class="row-sub">${[p.cat, p.tam, p.cor].filter(Boolean).join(' · ')} · Mín: ${p.min || 2}${p.fornecedor ? ' · ' + p.fornecedor : ''}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <div style="text-align:right;">
                  <div style="font-size:16px;font-weight:600;color:${cor};">${p.qtd || 0} un.</div>
                  ${emCond > 0 ? `<div style="font-size:11px;color:var(--text3);">${emCond} em cond.</div>` : ''}
                </div>
                <button class="btn btn-g btn-sm" onclick="abrirModalEntrada('${p.id}')">+ Entrada</button>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>`;
  };

  el.innerHTML = (!zeradas.length && !baixas.length)
    ? '<div class="empty" style="padding:3rem;">✓ Todos os produtos estão com estoque adequado!</div>'
    : bloco('Estoque ZERADO', zeradas, 'var(--red-text)', '🚨')
    + bloco('Estoque BAIXO', baixas, '#D97706', '⚠️');
}

/* ════════════════════════════════════════════
   MODAL: NOVA PEÇA / EDITAR
════════════════════════════════════════════ */
function abrirModalPeca(id) {
  stkCurrentFoto = null;
  stkEditingId   = id || null;
  const shared   = getShared();
  const pecas    = shared.pecas || [];

  // Reset form
  ['stk-p-id','stk-p-nome','stk-p-barcode','stk-p-cor','stk-p-custo','stk-p-preco','stk-p-fornecedor','stk-p-obs']
    .forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('stk-p-qtd').value = '0';
  document.getElementById('stk-p-min').value = '2';
  document.getElementById('stk-p-cat').value = '';
  document.getElementById('stk-p-tam').value = '';
  stkClearFoto();
  document.getElementById('stk-btn-excluir').style.display = 'none';

  if (id) {
    const p = pecas.find(x => x.id === id);
    if (!p) return;
    document.getElementById('modal-stk-peca-title').textContent = 'Editar peça';
    document.getElementById('stk-p-id').value         = p.id;
    document.getElementById('stk-p-nome').value       = p.nome || '';
    document.getElementById('stk-p-barcode').value    = p.barcode || '';
    document.getElementById('stk-p-cat').value        = p.cat || '';
    document.getElementById('stk-p-tam').value        = p.tam || '';
    document.getElementById('stk-p-cor').value        = p.cor || '';
    document.getElementById('stk-p-custo').value      = p.custo || '';
    document.getElementById('stk-p-preco').value      = p.preco || '';
    document.getElementById('stk-p-qtd').value        = p.qtd || 0;
    document.getElementById('stk-p-min').value        = p.min || 2;
    document.getElementById('stk-p-fornecedor').value = p.fornecedor || '';
    document.getElementById('stk-p-obs').value        = p.obs || '';
    document.getElementById('stk-btn-excluir').style.display = '';
    if (p.foto) {
      stkCurrentFoto = p.foto;
      const pz = document.getElementById('stk-pz');
      pz.innerHTML = `<img src="${p.foto}" style="width:100%;height:100%;object-fit:cover;">`;
      document.getElementById('stk-btn-clear-photo').style.display = '';
    }
  } else {
    document.getElementById('modal-stk-peca-title').textContent = 'Nova peça';
  }
  openModal('modal-stk-peca');
}

function stkFotoChange(input) {
  const file = input.files[0];
  if (!file) return;
  // Redimensiona para max 400px para economizar storage
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const max = 400;
      let w = img.width, h = img.height;
      if (w > max || h > max) {
        if (w > h) { h = Math.round(h * max / w); w = max; }
        else       { w = Math.round(w * max / h); h = max; }
      }
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      stkCurrentFoto = canvas.toDataURL('image/jpeg', 0.80);
      const pz = document.getElementById('stk-pz');
      pz.innerHTML = `<img src="${stkCurrentFoto}" style="width:100%;height:100%;object-fit:cover;">`;
      document.getElementById('stk-btn-clear-photo').style.display = '';
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function stkClearFoto() {
  stkCurrentFoto = null;
  document.getElementById('stk-pz').innerHTML = `
    <svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
    Adicionar foto da peça`;
  document.getElementById('stk-btn-clear-photo').style.display = 'none';
}

function stkGerarCodigo() {
  const cod = 'VS' + Date.now().toString().slice(-8);
  document.getElementById('stk-p-barcode').value = cod;
}

function salvarPecaAdmin() {
  const nome = document.getElementById('stk-p-nome').value.trim();
  if (!nome) { toast('Informe o nome da peça.', 'erro'); return; }

  const barcode = document.getElementById('stk-p-barcode').value.trim();
  const shared  = getShared();
  if (!shared.pecas) shared.pecas = [];

  // Verifica barcode duplicado
  if (barcode) {
    const dup = shared.pecas.find(p => p.barcode === barcode && p.id !== document.getElementById('stk-p-id').value);
    if (dup) { toast(`Código já usado em: ${dup.nome}`, 'erro'); return; }
  }

  const id  = document.getElementById('stk-p-id').value || uid();
  const qtd = parseInt(document.getElementById('stk-p-qtd').value) || 0;

  const peca = {
    id, barcode, nome,
    cat:        document.getElementById('stk-p-cat').value,
    tam:        document.getElementById('stk-p-tam').value,
    cor:        document.getElementById('stk-p-cor').value.trim(),
    custo:      document.getElementById('stk-p-custo').value,
    preco:      document.getElementById('stk-p-preco').value,
    qtd,
    min:        parseInt(document.getElementById('stk-p-min').value) || 2,
    fornecedor: document.getElementById('stk-p-fornecedor').value.trim(),
    obs:        document.getElementById('stk-p-obs').value.trim(),
    foto:       stkCurrentFoto || null,
    criadoEm:   agora(),
  };

  const idx = shared.pecas.findIndex(p => p.id === id);
  if (idx >= 0) {
    const old = shared.pecas[idx];
    peca.criadoEm = old.criadoEm || agora();
    // Registra ajuste se qtd mudou
    if (qtd !== (old.qtd || 0)) {
      if (!shared.movimentos) shared.movimentos = [];
      shared.movimentos.push({
        id:          uid(),
        pecaId:      id,
        tipo:        'ajuste',
        qtd:         qtd - (old.qtd || 0),
        data:        hoje(),
        obs:         'Ajuste via edição de peça',
        responsavel: session.nome,
      });
    }
    shared.pecas[idx] = peca;
  } else {
    shared.pecas.push(peca);
    // Registra entrada inicial
    if (qtd > 0) {
      if (!shared.movimentos) shared.movimentos = [];
      shared.movimentos.push({
        id:          uid(),
        pecaId:      id,
        tipo:        'entrada',
        qtd,
        data:        hoje(),
        obs:         'Cadastro inicial',
        responsavel: session.nome,
      });
    }
  }

  saveShared(shared);
  closeModal('modal-stk-peca');
  renderEstoqueAdmin();
  toast(idx >= 0 ? 'Peça atualizada!' : 'Peça cadastrada!');
  registrarAuditoria('peca_salva', { nome, id });
}

function excluirPecaAdmin() {
  const id = document.getElementById('stk-p-id').value;
  const shared = getShared();
  const peca = (shared.pecas || []).find(p => p.id === id);
  if (!peca) return;

  // Verifica se está em condicionais abertas
  const emUso = getUsers().filter(u => u.role === 'vendedora' && u.ativo).some(v => {
    const db = getUserDb(v.id);
    return db.condicionais.some(c => c.status === 'aberta' && (c.pecas || []).some(x => x.pecaId === id));
  });
  if (emUso) { toast('Esta peça está em condicionais abertas e não pode ser excluída.', 'erro'); return; }

  confirmar('Excluir peça', `Excluir "${peca.nome}" permanentemente?`, () => {
    shared.pecas = (shared.pecas || []).filter(p => p.id !== id);
    saveShared(shared);
    closeModal('modal-stk-peca');
    renderEstoqueAdmin();
    toast('Peça excluída.', 'info');
    registrarAuditoria('peca_excluida', { nome: peca.nome, id });
  });
}

/* ════════════════════════════════════════════
   MODAL: ENTRADA DE MERCADORIA
════════════════════════════════════════════ */
function abrirModalEntrada(pecaId) {
  const shared = getShared();
  const pecas  = shared.pecas || [];

  // Popula select
  const sel = document.getElementById('ent-peca');
  sel.innerHTML = '<option value="">Selecionar peça…</option>' +
    pecas.map(p => `<option value="${p.id}">${p.nome}${p.barcode ? ' · ' + p.barcode : ''}${p.tam ? ' · ' + p.tam : ''}</option>`).join('');

  if (pecaId) {
    sel.value = pecaId;
    mostrarPreviewEntrada(pecaId);
  }

  document.getElementById('ent-qtd').value        = '1';
  document.getElementById('ent-data').value       = hoje();
  document.getElementById('ent-custo').value      = '';
  document.getElementById('ent-fornecedor').value = '';
  document.getElementById('ent-obs').value        = '';

  // Pre-fill custo e fornecedor da peça
  if (pecaId) {
    const p = pecas.find(x => x.id === pecaId);
    if (p) {
      if (p.custo) document.getElementById('ent-custo').value = p.custo;
      if (p.fornecedor) document.getElementById('ent-fornecedor').value = p.fornecedor;
    }
  }

  sel.addEventListener('change', () => mostrarPreviewEntrada(sel.value), { once: false });
  openModal('modal-stk-entrada');
}

function mostrarPreviewEntrada(pecaId) {
  const shared = getShared();
  const p = (shared.pecas || []).find(x => x.id === pecaId);
  const el = document.getElementById('ent-peca-preview');
  if (!p) { el.style.display = 'none'; return; }
  const disp = getDisponivelAdmin(p);
  el.style.display = '';
  el.innerHTML = `
    <div style="display:flex;gap:12px;align-items:center;">
      ${p.foto ? `<div style="width:40px;height:50px;border-radius:5px;overflow:hidden;flex-shrink:0;"><img src="${p.foto}" style="width:100%;height:100%;object-fit:cover;"></div>` : ''}
      <div>
        <div style="font-weight:500;">${p.nome}</div>
        <div style="color:var(--text2);">${[p.cat, p.tam, p.cor].filter(Boolean).join(' · ')}</div>
        <div style="margin-top:3px;">
          Estoque atual: <strong>${p.qtd || 0}</strong> ·
          Disponível: <strong style="color:${disp <= 0 ? 'var(--red-text)' : 'var(--green-text)'};">${disp}</strong>
        </div>
      </div>
    </div>`;
}

function salvarEntradaAdmin() {
  const pecaId = document.getElementById('ent-peca').value;
  const qtd    = parseInt(document.getElementById('ent-qtd').value) || 0;
  const data   = document.getElementById('ent-data').value;

  if (!pecaId) { toast('Selecione a peça.', 'erro'); return; }
  if (qtd <= 0) { toast('Quantidade deve ser maior que zero.', 'erro'); return; }
  if (!data)    { toast('Informe a data.', 'erro'); return; }

  const shared = getShared();
  if (!shared.pecas) shared.pecas = [];
  if (!shared.movimentos) shared.movimentos = [];

  const peca = shared.pecas.find(p => p.id === pecaId);
  if (!peca) { toast('Peça não encontrada.', 'erro'); return; }

  const custo      = document.getElementById('ent-custo').value;
  const fornecedor = document.getElementById('ent-fornecedor').value.trim();
  const obs        = document.getElementById('ent-obs').value.trim();

  // Atualiza estoque da peça
  peca.qtd = (peca.qtd || 0) + qtd;
  // Atualiza custo e fornecedor padrão se informados
  if (custo)      peca.custo      = custo;
  if (fornecedor) peca.fornecedor = fornecedor;

  // Registra movimento
  shared.movimentos.push({
    id:          uid(),
    pecaId,
    tipo:        'entrada',
    qtd,
    data,
    custo:       custo || '',
    fornecedor:  fornecedor || '',
    obs:         obs || '',
    responsavel: session.nome,
  });

  saveShared(shared);
  closeModal('modal-stk-entrada');
  renderEstoqueAdmin();

  // Notifica vendedoras que estoque foi reposto
  const andou = pecas => pecas.filter(p => (p.qtd||0) > 0 && (p.qtd||0) <= (p.min||2));
  enviarNotificacao('vendedora', 'info', `📦 Entrada: +${qtd} un. de "${peca.nome}"`, { pecaId });
  registrarAuditoria('entrada_estoque', { nome: peca.nome, qtd, fornecedor });
  toast(`✓ Entrada de ${qtd} un. registrada!`);
}

/* ════════════════════════════════════════════
   MODAL: SAÍDA / AJUSTE / DEVOLUÇÃO
════════════════════════════════════════════ */
function abrirModalSaida(pecaId) {
  const shared = getShared();
  const peca   = (shared.pecas || []).find(p => p.id === pecaId);
  if (!peca) return;

  document.getElementById('saida-peca-id').value = pecaId;
  document.getElementById('saida-tipo').value    = 'saida';
  document.getElementById('saida-qtd').value     = '1';
  document.getElementById('saida-nova-qtd').value = peca.qtd || 0;
  document.getElementById('saida-data').value    = hoje();
  document.getElementById('saida-obs').value     = '';
  document.getElementById('modal-stk-saida-title').textContent = 'Saída / Ajuste de estoque';

  const disp = getDisponivelAdmin(peca);
  document.getElementById('saida-peca-info').innerHTML = `
    <strong>${peca.nome}</strong><br>
    ${[peca.cat, peca.tam, peca.cor].filter(Boolean).join(' · ')}<br>
    Estoque atual: <strong>${peca.qtd || 0}</strong> · Disponível (fora de condicionais): <strong>${disp}</strong>
  `;

  saidaTipoChange();
  openModal('modal-stk-saida');
}

function saidaTipoChange() {
  const tipo   = document.getElementById('saida-tipo').value;
  const isAdj  = tipo === 'ajuste';
  document.getElementById('saida-qtd-wrap').style.display   = isAdj ? 'none' : '';
  document.getElementById('saida-ajuste-wrap').style.display = isAdj ? '' : 'none';
  document.getElementById('saida-qtd-label').textContent =
    tipo === 'devolucao' ? 'Quantidade a devolver' : 'Quantidade a retirar';
}

function salvarSaidaAdmin() {
  const pecaId = document.getElementById('saida-peca-id').value;
  const tipo   = document.getElementById('saida-tipo').value;
  const data   = document.getElementById('saida-data').value;
  const obs    = document.getElementById('saida-obs').value.trim();

  const shared = getShared();
  if (!shared.pecas) shared.pecas = [];
  if (!shared.movimentos) shared.movimentos = [];

  const peca = shared.pecas.find(p => p.id === pecaId);
  if (!peca) return;

  let qtdDelta, novaQtd;

  if (tipo === 'ajuste') {
    novaQtd  = parseInt(document.getElementById('saida-nova-qtd').value) || 0;
    qtdDelta = novaQtd - (peca.qtd || 0);
    if (qtdDelta === 0) { toast('Quantidade não mudou.', 'info'); return; }
  } else {
    const qtd = parseInt(document.getElementById('saida-qtd').value) || 0;
    if (qtd <= 0)           { toast('Quantidade inválida.', 'erro'); return; }
    if (qtd > (peca.qtd || 0)) { toast(`Estoque insuficiente. Total: ${peca.qtd || 0}`, 'erro'); return; }
    qtdDelta = -qtd;
    novaQtd  = (peca.qtd || 0) - qtd;
  }

  peca.qtd = novaQtd;
  shared.movimentos.push({
    id:          uid(),
    pecaId,
    tipo,
    qtd:         qtdDelta,
    data,
    obs:         obs || '',
    responsavel: session.nome,
  });

  saveShared(shared);
  closeModal('modal-stk-saida');
  renderEstoqueAdmin();
  toast(`✓ ${tipo === 'ajuste' ? 'Ajuste' : 'Saída'} registrado(a)!`);
  registrarAuditoria('saida_estoque', { nome: peca.nome, qtdDelta, tipo });
}

/* ════════════════════════════════════════════
   MODAL: DETALHE DA PEÇA
════════════════════════════════════════════ */
function abrirDetalhePeca(pecaId) {
  const shared = getShared();
  const peca   = (shared.pecas || []).find(p => p.id === pecaId);
  if (!peca) return;

  const movs   = (shared.movimentos || []).filter(m => m.pecaId === pecaId).slice().reverse();
  const disp   = getDisponivelAdmin(peca);
  const emCond = (peca.qtd || 0) - disp;

  const tipoMap = { entrada:'↓ Entrada', saida:'↑ Saída', devolucao:'↩ Dev. forn.', ajuste:'⇄ Ajuste', venda:'✓ Venda', saida_cond:'↑ Cond.' };
  const clsMap  = { entrada:'bg-green', saida:'bg-red', devolucao:'bg-blue', ajuste:'bg-gray', venda:'bg-green', saida_cond:'bg-amber' };

  const markup = `
    <div style="display:flex;gap:16px;margin-bottom:16px;align-items:flex-start;">
      ${peca.foto
        ? `<div style="width:80px;height:100px;border-radius:8px;overflow:hidden;flex-shrink:0;"><img src="${peca.foto}" style="width:100%;height:100%;object-fit:cover;"></div>`
        : `<div style="width:80px;height:100px;border-radius:8px;background:var(--surface2);flex-shrink:0;display:flex;align-items:center;justify-content:center;color:var(--text3);font-size:11px;">Sem foto</div>`}
      <div style="flex:1;">
        <div style="font-size:17px;font-weight:500;letter-spacing:-.3px;margin-bottom:4px;">${peca.nome}</div>
        <div style="font-size:13px;color:var(--text2);">${[peca.cat, peca.tam, peca.cor].filter(Boolean).join(' · ') || '—'}</div>
        ${peca.barcode ? `<div style="font-size:12px;font-family:'DM Mono',monospace;margin-top:4px;color:var(--text3);">${peca.barcode}</div>` : ''}
        ${peca.fornecedor ? `<div style="font-size:12px;color:var(--text2);margin-top:4px;">Fornecedor: ${peca.fornecedor}</div>` : ''}
      </div>
    </div>

    <div class="mg mg4" style="margin-bottom:16px;">
      <div class="met"><div class="met-label">Total estoque</div><div class="met-value">${peca.qtd || 0}</div></div>
      <div class="met"><div class="met-label">Disponível</div><div class="met-value" style="color:${disp<=0?'var(--red-text)':disp<=(peca.min||2)?'#D97706':'var(--green)'};">${disp}</div></div>
      <div class="met"><div class="met-label">Em condicionais</div><div class="met-value">${emCond}</div></div>
      <div class="met"><div class="met-label">Mínimo</div><div class="met-value">${peca.min || 2}</div></div>
    </div>

    <div style="display:flex;gap:6px;margin-bottom:16px;">
      <div style="flex:1;background:var(--surface2);border-radius:var(--r);padding:10px 12px;text-align:center;">
        <div style="font-size:11px;color:var(--text3);">Custo</div>
        <div style="font-weight:500;">${peca.custo ? 'R$' + parseFloat(peca.custo).toFixed(2).replace('.',',') : '—'}</div>
      </div>
      <div style="flex:1;background:var(--surface2);border-radius:var(--r);padding:10px 12px;text-align:center;">
        <div style="font-size:11px;color:var(--text3);">Venda</div>
        <div style="font-weight:500;">${peca.preco ? 'R$' + parseFloat(peca.preco).toFixed(2).replace('.',',') : '—'}</div>
      </div>
      <div style="flex:1;background:var(--surface2);border-radius:var(--r);padding:10px 12px;text-align:center;">
        <div style="font-size:11px;color:var(--text3);">Margem</div>
        <div style="font-weight:500;color:var(--green);">${peca.preco && peca.custo ? Math.round((1 - peca.custo/peca.preco)*100) + '%' : '—'}</div>
      </div>
    </div>

    <p style="font-size:11px;font-weight:500;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">Últimas movimentações</p>
    ${movs.length
      ? movs.slice(0, 10).map(m => `
        <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:.5px solid var(--border);">
          <span class="badge ${clsMap[m.tipo]||'bg-gray'}" style="flex-shrink:0;">${tipoMap[m.tipo]||m.tipo}</span>
          <div style="flex:1;font-size:13px;">${m.obs || '—'} ${m.fornecedor ? '· ' + m.fornecedor : ''}</div>
          <div style="text-align:right;flex-shrink:0;">
            <div style="font-weight:600;color:${m.qtd>0?'var(--green-text)':'var(--red-text)'};">${m.qtd>0?'+':''}${m.qtd}</div>
            <div style="font-size:11px;color:var(--text3);">${fmtData(m.data)}</div>
          </div>
        </div>`).join('')
      : '<div style="color:var(--text3);font-size:13px;padding:8px 0;">Nenhuma movimentação.</div>'}

    <div style="display:flex;gap:8px;margin-top:16px;">
      <button class="btn btn-g btn-sm" onclick="closeModal('modal-stk-detalhe');abrirModalEntrada('${pecaId}')">+ Entrada</button>
      <button class="btn btn-sm" onclick="closeModal('modal-stk-detalhe');abrirModalSaida('${pecaId}')">Saída/Ajuste</button>
      <button class="btn btn-sm" onclick="closeModal('modal-stk-detalhe');abrirModalPeca('${pecaId}')">✎ Editar</button>
      <button class="btn btn-sm" onclick="closeModal('modal-stk-detalhe')">Fechar</button>
    </div>
  `;

  document.getElementById('stk-det-title').textContent = peca.nome;
  document.getElementById('stk-det-body').innerHTML = markup;
  openModal('modal-stk-detalhe');
}

/* ── EXPORTAR MOVIMENTOS CSV ── */
function exportarMovCSV() {
  const shared = getShared();
  const pecas  = shared.pecas || [];
  const movs   = [...(shared.movimentos || [])].reverse();
  const tipoMap = { entrada:'Entrada', saida:'Saída manual', devolucao:'Dev. fornecedor', ajuste:'Ajuste', venda:'Venda', saida_cond:'Saída (cond.)' };

  let csv = '\uFEFFData,Peça,Tipo,Qtd,Custo unit.,Fornecedor,Observação,Responsável\n';
  movs.forEach(m => {
    const p = pecas.find(x => x.id === m.pecaId);
    csv += `"${m.data||''}","${p ? p.nome : 'Peça removida'}","${tipoMap[m.tipo]||m.tipo}",${m.qtd},"${m.custo||''}","${m.fornecedor||''}","${m.obs||''}","${m.responsavel||''}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a'); a.href = url; a.download = `movimentos-${hoje()}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('CSV de movimentos exportado!');
  registrarAuditoria('movimentos_exportados_csv');
}

