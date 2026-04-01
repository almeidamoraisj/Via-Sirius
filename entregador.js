const session = JSON.parse(sessionStorage.getItem('cond_session') || 'null');
if (!session || session.role !== 'entregador') window.location.href = 'login.html';
document.getElementById('user-nome').textContent = session.nome;
function logout() { sessionStorage.removeItem('cond_session'); window.location.href = 'login.html'; }
function getUsers() { const s = localStorage.getItem('cond_users'); return s ? JSON.parse(s) : []; }
function getUserDb(id) { const s = localStorage.getItem('cond_db_'+id); return s ? JSON.parse(s) : {pecas:[],clientes:[],condicionais:[],movimentos:[]}; }

function render() {
  const users = getUsers().filter(u => u.role==='vendedora'&&u.ativo);
  const hojeStr = new Date().toISOString().split('T')[0];
  let totalAbertas=0, totalHoje=0;
  const all=[];

  users.forEach(u => {
    const db = getUserDb(u.id);
    db.condicionais.filter(c=>c.status==='aberta').forEach(c=>{
      const cl = db.clientes.find(x=>x.id===c.clienteId);
      if(c.data===hojeStr) totalHoje++;
      totalAbertas++;
      all.push({...c, vendNome:u.nome, cliente: cl||{nome:'—',tel:''}});
    });
  });

  document.getElementById('metrics').innerHTML = `
    <div class="met"><div class="met-label">Abertas (total)</div><div class="met-value">${totalAbertas}</div></div>
    <div class="met"><div class="met-label">Criadas hoje</div><div class="met-value">${totalHoje}</div></div>
    <div class="met"><div class="met-label">Vendedoras ativas</div><div class="met-value">${users.length}</div></div>
  `;

  all.sort((a,b)=>(a.data||'').localeCompare(b.data||''));

  const el = document.getElementById('delivery-list');
  if(!all.length){el.innerHTML='<div class="empty">Nenhuma entrega pendente no momento.</div>';return;}

  el.innerHTML = all.map(c => {
    const qtd = (c.pecas||[]).reduce((a,p)=>a+p.qtd,0);
    const isHoje = c.data===hojeStr;
    return `
      <div class="delivery-card">
        <div class="del-head">
          <div>
            <div class="del-name">${c.cliente.nome}</div>
            <div class="del-info">Vendedora: ${c.vendNome}</div>
          </div>
          <span class="badge ${isHoje?'bg-amber':'bg-blue'}">${isHoje?'Hoje':c.data||'—'}</span>
        </div>
        <div class="del-pecas">${qtd} peça(s) enviada(s)</div>
        ${c.cliente.tel ? `<div class="del-tel" style="margin-top:8px;">📱 <a href="tel:${c.cliente.tel.replace(/\D/g,'')}">${c.cliente.tel}</a></div>` : ''}
        ${c.cliente.tel ? `<div style="margin-top:6px;"><a href="https://wa.me/55${c.cliente.tel.replace(/\D/g,'')}" target="_blank" style="color:var(--green);font-size:13px;text-decoration:none;">💬 WhatsApp</a></div>` : ''}
      </div>
    `;
  }).join('');
}

render();