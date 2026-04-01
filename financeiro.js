const session = JSON.parse(sessionStorage.getItem('cond_session') || 'null');
if (!session || session.role !== 'financeiro') window.location.href = 'login.html';
document.getElementById('user-nome').textContent = session.nome;
document.getElementById('fin-date').textContent = new Date().toLocaleDateString('pt-BR', {weekday:'long',day:'numeric',month:'long'});

function logout() { sessionStorage.removeItem('cond_session'); window.location.href = 'login.html'; }

function getUsers() { const s = localStorage.getItem('cond_users'); return s ? JSON.parse(s) : []; }
function getUserDb(id) { const s = localStorage.getItem('cond_db_'+id); return s ? JSON.parse(s) : {pecas:[],clientes:[],condicionais:[],movimentos:[]}; }
function fmt(n) { return isNaN(n)?'—':'R$'+parseFloat(n).toFixed(2).replace('.',','); }

function initDates() {
  const to = new Date(); const from = new Date(); from.setDate(from.getDate()-30);
  document.getElementById('fin-to').value = to.toISOString().split('T')[0];
  document.getElementById('fin-from').value = from.toISOString().split('T')[0];
  const users = getUsers().filter(u => u.role==='vendedora'&&u.ativo);
  const sel = document.getElementById('fin-vend');
  sel.innerHTML = '<option value="">Todas</option>' + users.map(u=>`<option value="${u.id}">${u.nome}</option>`).join('');
}

function renderRelatorio() {
  const from = document.getElementById('fin-from').value;
  const to = document.getElementById('fin-to').value;
  const vendId = document.getElementById('fin-vend').value;
  const users = getUsers().filter(u => u.role==='vendedora'&&u.ativo&&(!vendId||u.id===vendId));

  let totalConds=0, totalVendidas=0, totalPecasVendidas=0, totalPecasEnviadas=0;
  const rows=[];
  const allConds=[];

  users.forEach(u => {
    const db = getUserDb(u.id);
    const conds = db.condicionais.filter(c=>(!from||c.data>=from)&&(!to||c.data<=to));
    const compradas = conds.filter(c=>c.status==='comprada').length;
    const parciais = conds.filter(c=>c.status==='parcial').length;
    const devolvidas = conds.filter(c=>c.status==='devolvida').length;
    const abertas = conds.filter(c=>c.status==='aberta').length;
    const pecasEnv = conds.reduce((a,c)=>a+(c.pecas||[]).reduce((b,p)=>b+p.qtd,0),0);
    const pecasVend = conds.reduce((a,c)=>a+(c.itensVendidos||[]).length,0);
    // estimate revenue from sold items
    const receita = conds.reduce((a,c) => {
      return a + (c.itensVendidos||[]).reduce((b,pid) => {
        const p = db.pecas.find(x=>x.id===pid);
        return b + (p&&p.preco?parseFloat(p.preco):0);
      },0);
    },0);
    const taxa = conds.length ? Math.round((compradas+parciais)/conds.length*100) : 0;
    totalConds += conds.length;
    totalVendidas += compradas+parciais;
    totalPecasVendidas += pecasVend;
    totalPecasEnviadas += pecasEnv;
    rows.push({nome:u.nome, total:conds.length, compradas, parciais, devolvidas, abertas, pecasEnv, pecasVend, receita, taxa});
    conds.forEach(c => {
      const cl = db.clientes.find(x=>x.id===c.clienteId);
      allConds.push({...c, vendNome:u.nome, clienteNome:cl?cl.nome:'—', db});
    });
  });

  const taxaGeral = totalConds ? Math.round(totalVendidas/totalConds*100) : 0;

  document.getElementById('fin-metrics').innerHTML = `
    <div class="met"><div class="met-label">Total condicionais</div><div class="met-value">${totalConds}</div></div>
    <div class="met good"><div class="met-label">Convertidas</div><div class="met-value">${totalVendidas}</div></div>
    <div class="met"><div class="met-label">Peças vendidas</div><div class="met-value">${totalPecasVendidas}</div></div>
    <div class="met"><div class="met-label">Taxa de conversão</div><div class="met-value">${taxaGeral}%</div></div>
  `;

  document.getElementById('vend-report').innerHTML = rows.length ? `
    <table class="rep-table">
      <thead><tr>
        <th>Vendedora</th><th>Total</th><th>Compradas</th><th>Parciais</th><th>Devolvidas</th><th>Abertas</th><th>Peças env.</th><th>Peças vend.</th><th>Taxa</th>
      </tr></thead>
      <tbody>${rows.map(r=>`
        <tr>
          <td><strong>${r.nome}</strong></td>
          <td>${r.total}</td>
          <td><span class="badge bg-green">${r.compradas}</span></td>
          <td><span class="badge bg-blue">${r.parciais}</span></td>
          <td><span class="badge bg-gray">${r.devolvidas}</span></td>
          <td><span class="badge bg-amber">${r.abertas}</span></td>
          <td>${r.pecasEnv}</td>
          <td>${r.pecasVend}</td>
          <td><strong>${r.taxa}%</strong></td>
        </tr>
      `).join('')}</tbody>
    </table>
  ` : '<div class="empty">Nenhum dado no período.</div>';

  allConds.sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  document.getElementById('cond-report').innerHTML = allConds.length ? `
    <table class="rep-table">
      <thead><tr><th>Data</th><th>Cliente</th><th>Vendedora</th><th>Peças</th><th>Status</th></tr></thead>
      <tbody>${allConds.slice(0,50).map(c=>{
        const qtd=(c.pecas||[]).reduce((a,p)=>a+p.qtd,0);
        const smap={aberta:'bg-amber',comprada:'bg-green',parcial:'bg-blue',devolvida:'bg-gray'};
        const slabel={aberta:'Aberta',comprada:'Comprada',parcial:'Parcial',devolvida:'Devolvida'};
        return `<tr>
          <td>${c.data||'—'}</td>
          <td>${c.clienteNome}</td>
          <td>${c.vendNome}</td>
          <td>${qtd}</td>
          <td><span class="badge ${smap[c.status]||'bg-gray'}">${slabel[c.status]||c.status}</span></td>
        </tr>`;
      }).join('')}</tbody>
    </table>
  ` : '<div class="empty">Nenhuma condicional no período.</div>';
}

initDates();
renderRelatorio();