/* ── AUTH — usa utils.js ── */
const session = JSON.parse(sessionStorage.getItem('cond_session') || 'null');
if (!session || session.role !== 'entregador') window.location.href = 'index.html';
document.getElementById('user-nome').textContent = session.nome;
function logout() { registrarAuditoria('logout'); sessionStorage.removeItem('cond_session'); window.location.href = 'index.html'; }


/*
  Lógica de status da entrega:
  - entregaStatus: null / 'entregue' / 'recolhida'
  Uma condicional aberta (status='aberta') que esteja montada (montagem='pronta')
  está "Pendente de entrega".
  Após entregue, se status ainda 'aberta' → fica "Pendente de recolha".
  Quando o cliente devolve → entregaStatus = 'recolhida'.
  Vendas/finalizações são geridas pelo app de vendas.
*/

function getAllCondicionais() {
  const users = getUsers().filter(u => u.role==='vendedora' && u.ativo);
  const all = [];
  users.forEach(u => {
    const db = getUserDb(u.id);
    db.condicionais.forEach(c => {
      if (c.status !== 'aberta' && !c.entregaStatus) return; // só mostra abertas ou com histórico de entrega
      const cl = db.clientes.find(x=>x.id===c.clienteId);
      all.push({
        ...c,
        vendId: u.id,
        vendNome: u.nome,
        clienteNome: cl ? cl.nome : '—',
        clienteTel:  cl ? (cl.tel||'') : '',
        clienteEnd:  cl ? (cl.end||'') : '',
      });
    });
  });
  return all;
}

function categorizarCond(c) {
  // Pendente de entrega: aberta + montada (pronta) + ainda não entregue
  if (c.status === 'aberta' && c.montagem === 'pronta' && !c.entregaStatus) return 'pend-entrega';
  // Pendente de recolha: aberta + já entregue mas não recolhida ainda
  if (c.status === 'aberta' && c.entregaStatus === 'entregue') return 'pend-recolha';
  // Entregue e finalizada (vendida/parcial/devolvida)
  if (c.entregaStatus === 'entregue' && c.status !== 'aberta') return 'entregues';
  // Recolhida
  if (c.entregaStatus === 'recolhida') return 'recolhidas';
  return null; // não mostra (aberta sem montar, etc.)
}

/* ── RENDER ── */
let currentTab = 'pend-entrega';

function showTab(name, el) {
  currentTab = name;
  document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  ['pend-entrega','pend-recolha','entregues','recolhidas'].forEach(t => {
    document.getElementById('tab-'+t).style.display = t===name ? '' : 'none';
  });
}

function renderAll() {
  const all = getAllCondicionais();
  const grupos = { 'pend-entrega':[], 'pend-recolha':[], 'entregues':[], 'recolhidas':[] };
  all.forEach(c => { const cat = categorizarCond(c); if(cat) grupos[cat].push(c); });

  // update counts
  Object.keys(grupos).forEach(k => {
    const el = document.getElementById('cnt-'+k);
    if (el) el.textContent = grupos[k].length;
  });

  renderMetrics(grupos);
  renderLista('pend-entrega',  grupos['pend-entrega']);
  renderLista('pend-recolha',  grupos['pend-recolha']);
  renderLista('entregues',     grupos['entregues']);
  renderLista('recolhidas',    grupos['recolhidas']);
}

function renderMetrics(grupos) {
  document.getElementById('metrics').innerHTML = `
    <div class="met highlight">
      <div class="met-label">Pend. entrega</div>
      <div class="met-value">${grupos['pend-entrega'].length}</div>
    </div>
    <div class="met">
      <div class="met-label">Pend. recolha</div>
      <div class="met-value">${grupos['pend-recolha'].length}</div>
    </div>
    <div class="met">
      <div class="met-label">Entregues</div>
      <div class="met-value">${grupos['entregues'].length}</div>
    </div>
    <div class="met">
      <div class="met-label">Recolhidas</div>
      <div class="met-value">${grupos['recolhidas'].length}</div>
    </div>
  `;
}

function renderLista(tipo, conds) {
  const el = document.getElementById('lista-'+tipo);
  if (!conds.length) {
    const msgs = {
      'pend-entrega': 'Nenhuma condicional aguardando entrega.',
      'pend-recolha': 'Nenhuma condicional aguardando recolha.',
      'entregues':    'Nenhuma condicional entregue e finalizada.',
      'recolhidas':   'Nenhuma condicional recolhida.',
    };
    el.innerHTML = `<div class="empty">${msgs[tipo] || 'Nenhum item.'}</div>`;
    return;
  }

  conds.sort((a,b) => (a.data||'').localeCompare(b.data||''));
  el.innerHTML = conds.map(c => buildCard(c, tipo)).join('');
}

function buildCard(c, tipo) {
  const qtd = (c.pecas||[]).reduce((a,p)=>a+p.qtd,0);
  const tel = fmtTel(c.clienteTel);
  const avatarCls = tipo==='pend-recolha' ? 'recolha' : (tipo==='entregues'||tipo==='recolhidas') ? 'feito' : '';
  const badgeMap = {
    'pend-entrega': '<span class="badge bg-blue">Aguardando entrega</span>',
    'pend-recolha': '<span class="badge bg-amber">Aguardando recolha</span>',
    'entregues':    '<span class="badge bg-green">Entregue</span>',
    'recolhidas':   '<span class="badge bg-gray">Recolhida</span>',
  };
  const cardCls = tipo==='entregues'?'entregue':tipo==='recolhidas'?'recolhida':'';

  const contacts = tel ? `
    <div class="del-contacts">
      ${c.clienteTel ? `<a class="contact-btn" href="tel:${tel}">📞 ${c.clienteTel}</a>` : ''}
      ${tel ? `<a class="contact-btn whatsapp" href="https://wa.me/55${tel}" target="_blank">💬 WhatsApp</a>` : ''}
    </div>
  ` : '';

  let actions = '';
  if (tipo === 'pend-entrega') {
    actions = `
      <div class="del-actions">
        <button class="btn btn-g btn-sm" onclick="abrirAcao('${c.id}','${c.vendId}','confirmar-entrega')">✅ Confirmar entrega</button>
        <button class="btn btn-sm"       onclick="abrirAcao('${c.id}','${c.vendId}','ver-pecas')">Ver peças</button>
      </div>`;
  } else if (tipo === 'pend-recolha') {
    actions = `
      <div class="del-actions">
        <button class="btn btn-amber btn-sm" onclick="abrirAcao('${c.id}','${c.vendId}','confirmar-recolha')">🔁 Confirmar recolha</button>
        <button class="btn btn-sm"           onclick="abrirAcao('${c.id}','${c.vendId}','ver-pecas')">Ver peças</button>
      </div>`;
  } else {
    actions = `
      <div class="del-actions">
        <button class="btn btn-sm" onclick="abrirAcao('${c.id}','${c.vendId}','ver-pecas')">Ver peças</button>
        ${tipo==='entregues'||tipo==='recolhidas' ? `<button class="btn btn-sm" style="color:var(--text3);" onclick="desfazerStatus('${c.id}','${c.vendId}')">Desfazer</button>` : ''}
      </div>`;
  }

  return `
    <div class="del-card ${cardCls}">
      <div class="del-head">
        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div class="del-avatar ${avatarCls}">${getInits(c.clienteNome)}</div>
          <div>
            <div class="del-name">${c.clienteNome}</div>
            <div class="del-meta">Vendedora: ${c.vendNome} · Data: ${c.data||'—'}</div>
            ${c.clienteEnd ? `<div class="del-meta">📍 ${c.clienteEnd}</div>` : ''}
          </div>
        </div>
        ${badgeMap[tipo]||''}
      </div>
      <div class="del-body">
        <div class="del-stat">${qtd} peça${qtd!==1?'s':''}</div>
        ${c.entregaEm ? `<div class="del-stat">Entregue: <strong>${c.entregaEm}</strong></div>` : ''}
        ${c.recolhaEm ? `<div class="del-stat">Recolhida: <strong>${c.recolhaEm}</strong></div>` : ''}
      </div>
      ${contacts}
      ${actions}
    </div>
  `;
}

/* ── AÇÕES ── */
let acaoAtual = null;

function abrirAcao(condId, vendId, tipo) {
  const db = getUserDb(vendId);
  const cond = db.condicionais.find(c=>c.id===condId);
  if (!cond) return;
  const cl = db.clientes.find(c=>c.id===cond.clienteId);
  const qtd = (cond.pecas||[]).reduce((a,p)=>a+p.qtd,0);

  acaoAtual = { condId, vendId };

  const titulosMap = {
    'confirmar-entrega': '📦 Confirmar entrega',
    'confirmar-recolha': '🔁 Confirmar recolha',
    'ver-pecas':         '📋 Peças da condicional',
  };
  document.getElementById('acao-titulo').textContent = titulosMap[tipo]||'Ação';

  document.getElementById('acao-info').innerHTML = `
    <strong>${cl ? cl.nome : '—'}</strong><br>
    Vendedora: ${getUserNome(vendId)} · Data: ${cond.data||'—'} · ${qtd} peça${qtd!==1?'s':''}
    ${cl&&cl.tel ? `<br>📞 ${cl.tel}` : ''}
    ${cl&&cl.end ? `<br>📍 ${cl.end}` : ''}
  `;

  // peças list
  document.getElementById('acao-pecas').innerHTML = (cond.pecas||[]).map(item => {
    const p = db.pecas.find(x=>x.id===item.pecaId);
    return `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:0.5px solid var(--border);">
      <div style="width:34px;height:42px;border-radius:5px;overflow:hidden;background:var(--surface2);flex-shrink:0;display:flex;align-items:center;justify-content:center;">
        ${p&&p.foto?`<img src="${p.foto}" style="width:100%;height:100%;object-fit:cover;" alt="">`:''}
      </div>
      <div style="flex:1;">
        <div style="font-size:14px;font-weight:500;">${p?p.nome:'Peça removida'}</div>
        <div style="font-size:12px;color:var(--text2);">${p?[p.cat,p.tam,p.cor].filter(Boolean).join(' · '):'—'}</div>
      </div>
      <span style="font-size:12px;color:var(--text2);">×${item.qtd}</span>
    </div>`;
  }).join('');

  // botões
  const btnsEl = document.getElementById('acao-btns');
  if (tipo === 'confirmar-entrega') {
    btnsEl.innerHTML = `
      <button class="btn btn-g" onclick="confirmarEntrega()">✅ Confirmar entrega agora</button>
      <button class="btn btn-sm" onclick="closeModal('modal-acao')">Cancelar</button>
    `;
  } else if (tipo === 'confirmar-recolha') {
    btnsEl.innerHTML = `
      <button class="btn btn-amber" onclick="confirmarRecolha()">🔁 Confirmar recolha agora</button>
      <button class="btn btn-sm" onclick="closeModal('modal-acao')">Cancelar</button>
    `;
  } else {
    btnsEl.innerHTML = `<button class="btn btn-sm" onclick="closeModal('modal-acao')">Fechar</button>`;
  }

  openModal('modal-acao');
}

function getUserNome(uid) {
  const users = getUsers();
  const u = users.find(x=>x.id===uid);
  return u ? u.nome : uid;
}

function confirmarEntrega() {
  if (!acaoAtual) return;
  const { condId, vendId } = acaoAtual;
  const db = getUserDb(vendId);
  const cond = db.condicionais.find(c=>c.id===condId);
  if (!cond) return;
  cond.entregaStatus = 'entregue';
  cond.entregaEm = new Date().toISOString().split('T')[0];
  cond.entregaPor = session.nome;
  enviarNotificacao(acaoAtual.vendId, 'entregue', '✅ Condicional entregue ao cliente');
  registrarAuditoria('entrega_confirmada', { condId: acaoAtual.condId });
  saveUserDb(vendId, db);
  closeModal('modal-acao');
  renderAll();
}

function confirmarRecolha() {
  if (!acaoAtual) return;
  const { condId, vendId } = acaoAtual;
  const db = getUserDb(vendId);
  const cond = db.condicionais.find(c=>c.id===condId);
  if (!cond) return;
  cond.entregaStatus = 'recolhida';
  cond.recolhaEm = new Date().toISOString().split('T')[0];
  cond.recolhaPor = session.nome;
  enviarNotificacao(acaoAtual.vendId, 'recolha', '🔁 Condicional recolhida e devolvida');
  registrarAuditoria('recolha_confirmada', { condId: acaoAtual.condId });
  saveUserDb(vendId, db);
  closeModal('modal-acao');
  renderAll();
}

function desfazerStatus(condId, vendId) {
  if (!confirm('Desfazer este status de entrega/recolha?')) return;
  const db = getUserDb(vendId);
  const cond = db.condicionais.find(c=>c.id===condId);
  if (!cond) return;
  cond.entregaStatus = null;
  cond.entregaEm = null;
  cond.recolhaEm = null;
  saveUserDb(vendId, db);
  renderAll();
}

/* ── MODAL ── */
function openModal(id)  { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
window.addEventListener('click', e => { if (e.target.classList.contains('modal-bg')) closeModal(e.target.id); });

/* ── INIT ── */
renderAll();
// Auto-refresh a cada 30s
setInterval(renderAll, 30000);

// Notificações
initNotifBadge('entregador', 'notif-badge');
