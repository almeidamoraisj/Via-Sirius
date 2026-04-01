const session = JSON.parse(sessionStorage.getItem('cond_session') || 'null');
if (!session || session.role !== 'montadora') window.location.href = 'login.html';
document.getElementById('user-nome').textContent = session.nome;

function logout() { sessionStorage.removeItem('cond_session'); window.location.href = 'login.html'; }

function getUsers() {
  const s = localStorage.getItem('cond_users');
  return s ? JSON.parse(s) : [];
}
function getUserDb(id) {
  const s = localStorage.getItem('cond_db_' + id);
  return s ? JSON.parse(s) : { pecas:[], clientes:[], condicionais:[], movimentos:[] };
}

function showTab(name, el) {
  document.querySelectorAll('.tabs .tab').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  document.getElementById('tab-estoque').style.display = name === 'estoque' ? '' : 'none';
  document.getElementById('tab-condicionais').style.display = name === 'condicionais' ? '' : 'none';
}

function renderMetrics() {
  const users = getUsers().filter(u => u.role === 'vendedora' && u.ativo);
  let totalPecas = 0, totalAbertas = 0, totalClientes = 0;
  users.forEach(u => {
    const db = getUserDb(u.id);
    totalPecas += db.pecas.length;
    totalAbertas += db.condicionais.filter(c => c.status === 'aberta').length;
    totalClientes += db.clientes.length;
  });
  document.getElementById('metrics').innerHTML = `
    <div class="met"><div class="met-label">Peças em estoque</div><div class="met-value">${totalPecas}</div></div>
    <div class="met"><div class="met-label">Condicionais abertas</div><div class="met-value">${totalAbertas}</div></div>
    <div class="met"><div class="met-label">Clientes na base</div><div class="met-value">${totalClientes}</div></div>
  `;
}

function renderEstoque() {
  const users = getUsers().filter(u => u.role === 'vendedora' && u.ativo);
  const allPecas = [];
  users.forEach(u => { getUserDb(u.id).pecas.forEach(p => allPecas.push({...p, vendNome: u.nome})); });
  const tb = document.getElementById('estoque-tbody');
  if (!allPecas.length) { tb.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--text3);">Nenhuma peça cadastrada.</td></tr>'; return; }
  tb.innerHTML = allPecas.map(p => {
    const statusCls = p.qtd <= 0 ? 'bg-red' : p.qtd <= (p.min||2) ? 'bg-amber' : 'bg-green';
    const statusTxt = p.qtd <= 0 ? 'Sem estoque' : p.qtd <= (p.min||2) ? 'Baixo' : 'OK';
    return `<tr>
      <td><strong>${p.nome || '—'}</strong><br><span style="font-size:11px;color:var(--text3);font-family:'DM Mono',monospace;">${p.barcode||''}</span></td>
      <td>${p.cat||'—'}</td>
      <td>${p.tam||'—'}</td>
      <td>${p.cor||'—'}</td>
      <td><strong>${p.qtd||0}</strong></td>
      <td><span class="badge ${statusCls}">${statusTxt}</span></td>
    </tr>`;
  }).join('');
}

function renderCondicionais() {
  const users = getUsers().filter(u => u.role === 'vendedora' && u.ativo);
  const all = [];
  users.forEach(u => {
    const db = getUserDb(u.id);
    db.condicionais.filter(c => c.status === 'aberta').forEach(c => {
      const cl = db.clientes.find(x => x.id === c.clienteId);
      all.push({...c, vendNome: u.nome, clienteNome: cl ? cl.nome : '—'});
    });
  });
  all.sort((a,b) => (a.data||'').localeCompare(b.data||''));
  const el = document.getElementById('cond-lista');
  if (!all.length) { el.innerHTML = '<div class="empty">Nenhuma condicional aberta no momento.</div>'; return; }
  el.innerHTML = all.map(c => `
    <div class="row" style="cursor:default;">
      <div class="row-info">
        <div class="row-name">${c.clienteNome}</div>
        <div class="row-sub">Vendedora: ${c.vendNome} · Data: ${c.data||'—'} · ${(c.pecas||[]).reduce((a,p)=>a+p.qtd,0)} peça(s)</div>
      </div>
      <span class="badge bg-amber">Aberta</span>
    </div>
  `).join('');
}

renderMetrics();
renderEstoque();
renderCondicionais();