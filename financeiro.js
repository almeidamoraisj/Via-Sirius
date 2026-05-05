/* ═══════════════════════════════════════════════════
   FINANCEIRO.JS — usa utils.js
   Módulos: Dashboard · A Receber · A Pagar ·
            Despesas · Histórico Clientes · Relatório
═══════════════════════════════════════════════════ */

/* ── AUTH ── */
const session = _getSession();
if (!session || session.role !== 'financeiro') window.location.href = 'index.html';
document.getElementById('user-nome').textContent = session.nome;
document.getElementById('fin-date').textContent =
  new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' });

function logout() {
  registrarAuditoria('logout');
  sessionStorage.removeItem('cond_session');
  window.location.href = 'index.html';
}

/* ── MODAL ── */
function openModal(id)  { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
window.addEventListener('click', e => {
  if (e.target.classList.contains('modal-bg')) closeModal(e.target.id);
});

/* ── NAVEGAÇÃO ── */
const SCREENS = ['dashboard','receber','pagar','despesas','clientes','relatorio'];
function go(id) {
  SCREENS.forEach(s => {
    document.getElementById('s-' + s).classList.toggle('on', s === id);
  });
  document.querySelectorAll('.nb').forEach((b, i) => {
    b.classList.toggle('on', SCREENS[i] === id);
  });
  if (id === 'dashboard')  renderDashboard();
  if (id === 'receber')    { renderRecMetrics(); renderReceber(); }
  if (id === 'pagar')      { renderPagMetrics(); renderPagar(); }
  if (id === 'despesas')   { initDespDates(); renderDespesas(); }
  if (id === 'clientes')   renderClientesFinanceiro();
  if (id === 'relatorio')  { initRelDates(); renderRelatorio(); }
}

/* ═══════════════════════════════════════════
   STORAGE FINANCEIRO
   Chave: fin_data  →  { receber:[], pagar:[], despesas:[] }
═══════════════════════════════════════════ */
function getFinDb() {
  const raw = localStorage.getItem('fin_data');
  return raw ? JSON.parse(raw) : { receber: [], pagar: [], despesas: [] };
}
function saveFinDb(db) {
  localStorage.setItem('fin_data', JSON.stringify(db));
}

/* ── HELPERS ── */
function isVencido(venc) {
  if (!venc) return false;
  return venc < hoje();
}
function statusContaRec(c) {
  if (c.status === 'recebido') return 'recebido';
  if (isVencido(c.vencimento)) return 'vencido';
  return 'pendente';
}
function statusContaPag(c) {
  if (c.status === 'pago') return 'pago';
  if (isVencido(c.vencimento)) return 'vencido';
  return 'pendente';
}
function fmtValor(v) {
  return 'R$ ' + parseFloat(v || 0).toFixed(2).replace('.', ',');
}
function parseFlt(v) { return parseFloat(v) || 0; }

/* Popula select de clientes nos modais */
function populateClienteSelect(selId) {
  const sel = document.getElementById(selId);
  if (!sel) return;
  const todos = [];
  getUsers().filter(u => u.role === 'vendedora' && u.ativo).forEach(v => {
    const db = getUserDb(v.id);
    db.clientes.forEach(c => todos.push({ id: c.id, nome: c.nome, vend: v.nome }));
  });
  todos.sort((a, b) => a.nome.localeCompare(b.nome));
  sel.innerHTML = '<option value="">— Nenhum —</option>' +
    todos.map(c => `<option value="${c.id}">${c.nome} (via ${c.vend})</option>`).join('');
}

/* ═══════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════ */
function renderDashboard() {
  const db = getFinDb();
  const hj = hoje();
  const em7 = new Date(); em7.setDate(em7.getDate() + 7);
  const em7str = em7.toISOString().split('T')[0];

  const recPend  = db.receber.filter(c => statusContaRec(c) === 'pendente');
  const recVenc  = db.receber.filter(c => statusContaRec(c) === 'vencido');
  const pagPend  = db.pagar.filter(c => statusContaPag(c) === 'pendente');
  const pagVenc  = db.pagar.filter(c => statusContaPag(c) === 'vencido');

  const totalReceber  = recPend.reduce((a, c) => a + parseFlt(c.valor), 0);
  const totalPagar    = pagPend.reduce((a, c) => a + parseFlt(c.valor), 0);
  const totalVencRec  = recVenc.reduce((a, c) => a + parseFlt(c.valor), 0);
  const totalVencPag  = pagVenc.reduce((a, c) => a + parseFlt(c.valor), 0);
  const saldo         = totalReceber - totalPagar;

  document.getElementById('dash-metrics').innerHTML = `
    <div class="met good">
      <div class="met-label">A receber (pendente)</div>
      <div class="met-value">${fmtValor(totalReceber)}</div>
      <div class="met-sub">${recPend.length} conta(s)</div>
    </div>
    <div class="met bad">
      <div class="met-label">A pagar (pendente)</div>
      <div class="met-value">${fmtValor(totalPagar)}</div>
      <div class="met-sub">${pagPend.length} conta(s)</div>
    </div>
    <div class="met ${saldo >= 0 ? 'good' : 'bad'}">
      <div class="met-label">Saldo previsto</div>
      <div class="met-value">${fmtValor(saldo)}</div>
      <div class="met-sub">${saldo >= 0 ? '✓ Positivo' : '⚠ Negativo'}</div>
    </div>
    <div class="met ${(totalVencRec + totalVencPag) > 0 ? 'bad' : ''}">
      <div class="met-label">Vencidos (total)</div>
      <div class="met-value">${fmtValor(totalVencRec + totalVencPag)}</div>
      <div class="met-sub">${recVenc.length + pagVenc.length} item(s)</div>
    </div>
  `;

  // Próximos vencimentos (7 dias)
  const proximos = [
    ...recPend.filter(c => c.vencimento >= hj && c.vencimento <= em7str).map(c => ({ ...c, _tipo: 'receber' })),
    ...pagPend.filter(c => c.vencimento >= hj && c.vencimento <= em7str).map(c => ({ ...c, _tipo: 'pagar' })),
    ...recVenc.map(c => ({ ...c, _tipo: 'receber' })),
    ...pagVenc.map(c => ({ ...c, _tipo: 'pagar' })),
  ].sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || ''));

  document.getElementById('dash-vencimentos').innerHTML = proximos.length
    ? proximos.slice(0, 8).map(c => {
        const venc = statusContaRec(c) === 'vencido' || statusContaPag(c) === 'vencido';
        const cor  = venc ? 'var(--red-text)' : 'var(--amber-text)';
        const icone = c._tipo === 'receber' ? '↓' : '↑';
        return `<div class="row">
          <div style="width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;
            background:${c._tipo === 'receber' ? 'var(--green-bg)' : 'var(--red-bg)'};
            color:${c._tipo === 'receber' ? 'var(--green-text)' : 'var(--red-text)'};">${icone}</div>
          <div class="row-info">
            <div class="row-name">${c.descricao}</div>
            <div class="row-sub">Venc. ${fmtData(c.vencimento)} · ${c.forma || '—'}</div>
          </div>
          <span style="font-weight:600;font-size:14px;color:${cor};">${fmtValor(c.valor)}</span>
        </div>`;
      }).join('')
    : '<div class="empty" style="padding:1.5rem;">Nenhum vencimento nos próximos 7 dias. ✓</div>';

  // Últimas movimentações (recebimentos e pagamentos baixados)
  const movs = [
    ...db.receber.filter(c => c.status === 'recebido').map(c => ({ ...c, _tipo: 'receber' })),
    ...db.pagar.filter(c => c.status === 'pago').map(c => ({ ...c, _tipo: 'pagar' })),
    ...db.despesas.map(c => ({ ...c, _tipo: 'despesa' })),
  ].sort((a, b) => (b.baixaEm || b.data || '').localeCompare(a.baixaEm || a.data || ''));

  document.getElementById('dash-movs').innerHTML = movs.length
    ? movs.slice(0, 8).map(c => {
        const label = c._tipo === 'receber' ? '↓ Recebido' : c._tipo === 'pagar' ? '↑ Pago' : '↑ Despesa';
        const cor   = c._tipo === 'receber' ? 'var(--green-text)' : 'var(--red-text)';
        return `<div class="row">
          <div class="row-info">
            <div class="row-name">${c.descricao}</div>
            <div class="row-sub">${label} · ${fmtData(c.baixaEm || c.data)}</div>
          </div>
          <span style="font-weight:600;font-size:14px;color:${cor};">${fmtValor(c.valor)}</span>
        </div>`;
      }).join('')
    : '<div class="empty" style="padding:1.5rem;">Nenhuma movimentação ainda.</div>';

  // Condicionais 30 dias
  const from30 = new Date(); from30.setDate(from30.getDate() - 30);
  const from30str = from30.toISOString().split('T')[0];
  renderCondResumo('dash-conds', from30str, hj, '');
}

/* ═══════════════════════════════════════════
   A RECEBER
═══════════════════════════════════════════ */
let recTabAtual = 'pendente';

function recTab(tab, el) {
  recTabAtual = tab;
  document.querySelectorAll('#s-receber .tab').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  renderReceber();
}

function renderRecMetrics() {
  const db = getFinDb();
  const pend  = db.receber.filter(c => statusContaRec(c) === 'pendente');
  const rec   = db.receber.filter(c => c.status === 'recebido');
  const venc  = db.receber.filter(c => statusContaRec(c) === 'vencido');
  document.getElementById('rec-metrics').innerHTML = `
    <div class="met"><div class="met-label">Pendente</div>
      <div class="met-value good">${fmtValor(pend.reduce((a,c)=>a+parseFlt(c.valor),0))}</div>
      <div class="met-sub">${pend.length} conta(s)</div></div>
    <div class="met"><div class="met-label">Já recebido</div>
      <div class="met-value">${fmtValor(rec.reduce((a,c)=>a+parseFlt(c.valor),0))}</div>
      <div class="met-sub">${rec.length} conta(s)</div></div>
    <div class="met"><div class="met-label">Vencido</div>
      <div class="met-value bad">${fmtValor(venc.reduce((a,c)=>a+parseFlt(c.valor),0))}</div>
      <div class="met-sub">${venc.length} conta(s)</div></div>
  `;
}

function renderReceber() {
  const db   = getFinDb();
  let lista  = recTabAtual === 'todos'
    ? db.receber
    : db.receber.filter(c => statusContaRec(c) === recTabAtual);
  lista = [...lista].sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || ''));

  document.getElementById('rec-lista').innerHTML = lista.length
    ? lista.map(c => contaRow(c, 'receber')).join('')
    : '<div class="empty">Nenhuma conta aqui.</div>';
}

function salvarReceber() {
  const db   = getFinDb();
  const id   = document.getElementById('rec-id').value;
  const obj  = {
    id:          id || uid(),
    descricao:   document.getElementById('rec-desc').value.trim(),
    valor:       document.getElementById('rec-valor').value,
    vencimento:  document.getElementById('rec-venc').value,
    clienteId:   document.getElementById('rec-cliente').value,
    forma:       document.getElementById('rec-forma').value,
    obs:         document.getElementById('rec-obs').value.trim(),
    criadoEm:    id ? (db.receber.find(x=>x.id===id)?.criadoEm || agora()) : agora(),
    status:      id ? (db.receber.find(x=>x.id===id)?.status || 'pendente') : 'pendente',
  };
  if (!obj.descricao || !obj.valor || !obj.vencimento) { toast('Preencha descrição, valor e vencimento.', 'erro'); return; }
  if (id) {
    const idx = db.receber.findIndex(x => x.id === id);
    if (idx >= 0) db.receber[idx] = obj;
  } else {
    db.receber.push(obj);
  }
  saveFinDb(db);
  closeModal('modal-receber');
  limparModalReceber();
  renderRecMetrics(); renderReceber();
  toast('Conta a receber salva!');
  registrarAuditoria('receber_salvo', { descricao: obj.descricao, valor: obj.valor });
}

function limparModalReceber() {
  ['rec-id','rec-desc','rec-valor','rec-venc','rec-obs'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('modal-rec-title').textContent = 'Nova conta a receber';
}

function editarReceber(id) {
  const db = getFinDb();
  const c  = db.receber.find(x => x.id === id);
  if (!c) return;
  populateClienteSelect('rec-cliente');
  document.getElementById('modal-rec-title').textContent = 'Editar conta a receber';
  document.getElementById('rec-id').value      = c.id;
  document.getElementById('rec-desc').value    = c.descricao;
  document.getElementById('rec-valor').value   = c.valor;
  document.getElementById('rec-venc').value    = c.vencimento;
  document.getElementById('rec-cliente').value = c.clienteId || '';
  document.getElementById('rec-forma').value   = c.forma || 'PIX';
  document.getElementById('rec-obs').value     = c.obs || '';
  openModal('modal-receber');
}

function abrirBaixa(id, tipo) {
  document.getElementById('baixa-id').value   = id;
  document.getElementById('baixa-tipo').value = tipo;
  document.getElementById('baixa-data').value = hoje();
  document.getElementById('baixa-obs').value  = '';
  document.getElementById('baixa-title').textContent =
    tipo === 'receber' ? 'Confirmar recebimento' : 'Confirmar pagamento';
  openModal('modal-baixa');
}

function confirmarBaixa() {
  const id   = document.getElementById('baixa-id').value;
  const tipo = document.getElementById('baixa-tipo').value;
  const data = document.getElementById('baixa-data').value;
  const obs  = document.getElementById('baixa-obs').value;
  const db   = getFinDb();
  const lista = tipo === 'receber' ? db.receber : db.pagar;
  const c = lista.find(x => x.id === id);
  if (!c) return;
  c.status  = tipo === 'receber' ? 'recebido' : 'pago';
  c.baixaEm = data;
  c.baixaObs = obs;
  saveFinDb(db);
  closeModal('modal-baixa');
  if (tipo === 'receber') { renderRecMetrics(); renderReceber(); }
  else { renderPagMetrics(); renderPagar(); }
  toast(tipo === 'receber' ? '✓ Recebimento confirmado!' : '✓ Pagamento confirmado!');
  registrarAuditoria('baixa_' + tipo, { id, valor: c.valor });
}

function excluirConta(id, tipo) {
  confirmar('Excluir conta', 'Tem certeza que deseja excluir esta conta?', () => {
    const db = getFinDb();
    if (tipo === 'receber') db.receber = db.receber.filter(x => x.id !== id);
    else if (tipo === 'pagar') db.pagar = db.pagar.filter(x => x.id !== id);
    else if (tipo === 'despesa') db.despesas = db.despesas.filter(x => x.id !== id);
    saveFinDb(db);
    if (tipo === 'receber') { renderRecMetrics(); renderReceber(); }
    else if (tipo === 'pagar') { renderPagMetrics(); renderPagar(); }
    else renderDespesas();
    toast('Excluído.', 'info');
  });
}

function contaRow(c, tipo) {
  const st     = tipo === 'receber' ? statusContaRec(c) : statusContaPag(c);
  const stMap  = { pendente: ['bg-amber','Pendente'], recebido: ['bg-green','Recebido'],
                   pago: ['bg-green','Pago'], vencido: ['bg-red','Vencido'] };
  const [badgeCls, stLabel] = stMap[st] || ['bg-gray', st];
  const baixaLabel = tipo === 'receber' ? '✓ Receber' : '✓ Pagar';

  return `<div class="row">
    <div class="row-info">
      <div class="row-name">${c.descricao}</div>
      <div class="row-sub">
        Venc. ${fmtData(c.vencimento)} · ${c.forma || '—'}
        ${c.obs ? ' · ' + c.obs : ''}
        ${c.baixaEm ? ' · Baixado em ' + fmtData(c.baixaEm) : ''}
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
      <span style="font-weight:600;font-size:15px;">${fmtValor(c.valor)}</span>
      <span class="badge ${badgeCls}">${stLabel}</span>
      ${st === 'pendente' || st === 'vencido'
        ? `<button class="btn btn-g btn-xs" onclick="abrirBaixa('${c.id}','${tipo}')">${baixaLabel}</button>`
        : ''}
      <button class="btn btn-xs" onclick="editarConta('${c.id}','${tipo}')">✎</button>
      <button class="btn btn-xs btn-r" onclick="excluirConta('${c.id}','${tipo}')">✕</button>
    </div>
  </div>`;
}

/* ═══════════════════════════════════════════
   A PAGAR
═══════════════════════════════════════════ */
let pagTabAtual = 'pendente';

function pagTab(tab, el) {
  pagTabAtual = tab;
  document.querySelectorAll('#s-pagar .tab').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  renderPagar();
}

function renderPagMetrics() {
  const db   = getFinDb();
  const pend = db.pagar.filter(c => statusContaPag(c) === 'pendente');
  const pago = db.pagar.filter(c => c.status === 'pago');
  const venc = db.pagar.filter(c => statusContaPag(c) === 'vencido');
  document.getElementById('pag-metrics').innerHTML = `
    <div class="met"><div class="met-label">Pendente</div>
      <div class="met-value bad">${fmtValor(pend.reduce((a,c)=>a+parseFlt(c.valor),0))}</div>
      <div class="met-sub">${pend.length} conta(s)</div></div>
    <div class="met"><div class="met-label">Já pago</div>
      <div class="met-value">${fmtValor(pago.reduce((a,c)=>a+parseFlt(c.valor),0))}</div>
      <div class="met-sub">${pago.length} conta(s)</div></div>
    <div class="met"><div class="met-label">Vencido</div>
      <div class="met-value bad">${fmtValor(venc.reduce((a,c)=>a+parseFlt(c.valor),0))}</div>
      <div class="met-sub">${venc.length} conta(s)</div></div>
  `;
}

function renderPagar() {
  const db   = getFinDb();
  let lista  = pagTabAtual === 'todos'
    ? db.pagar
    : db.pagar.filter(c => statusContaPag(c) === pagTabAtual);
  lista = [...lista].sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || ''));
  document.getElementById('pag-lista').innerHTML = lista.length
    ? lista.map(c => contaRow(c, 'pagar')).join('')
    : '<div class="empty">Nenhuma conta aqui.</div>';
}

function salvarPagar() {
  const db  = getFinDb();
  const id  = document.getElementById('pag-id').value;
  const obj = {
    id:         id || uid(),
    descricao:  document.getElementById('pag-desc').value.trim(),
    valor:      document.getElementById('pag-valor').value,
    vencimento: document.getElementById('pag-venc').value,
    categoria:  document.getElementById('pag-cat').value,
    forma:      document.getElementById('pag-forma').value,
    obs:        document.getElementById('pag-obs').value.trim(),
    criadoEm:   id ? (db.pagar.find(x=>x.id===id)?.criadoEm || agora()) : agora(),
    status:     id ? (db.pagar.find(x=>x.id===id)?.status || 'pendente') : 'pendente',
  };
  if (!obj.descricao || !obj.valor || !obj.vencimento) { toast('Preencha descrição, valor e vencimento.', 'erro'); return; }
  if (id) {
    const idx = db.pagar.findIndex(x => x.id === id);
    if (idx >= 0) db.pagar[idx] = obj;
  } else {
    db.pagar.push(obj);
  }
  saveFinDb(db);
  closeModal('modal-pagar');
  limparModalPagar();
  renderPagMetrics(); renderPagar();
  toast('Conta a pagar salva!');
  registrarAuditoria('pagar_salvo', { descricao: obj.descricao, valor: obj.valor });
}

function limparModalPagar() {
  ['pag-id','pag-desc','pag-valor','pag-venc','pag-obs'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('modal-pag-title').textContent = 'Nova conta a pagar';
}

function editarConta(id, tipo) {
  const db = getFinDb();
  if (tipo === 'receber') {
    editarReceber(id);
  } else if (tipo === 'pagar') {
    const c = db.pagar.find(x => x.id === id);
    if (!c) return;
    document.getElementById('modal-pag-title').textContent = 'Editar conta a pagar';
    document.getElementById('pag-id').value      = c.id;
    document.getElementById('pag-desc').value    = c.descricao;
    document.getElementById('pag-valor').value   = c.valor;
    document.getElementById('pag-venc').value    = c.vencimento;
    document.getElementById('pag-cat').value     = c.categoria || 'Outros';
    document.getElementById('pag-forma').value   = c.forma || 'PIX';
    document.getElementById('pag-obs').value     = c.obs || '';
    openModal('modal-pagar');
  } else if (tipo === 'despesa') {
    editarDespesa(id);
  }
}

/* ═══════════════════════════════════════════
   DESPESAS
═══════════════════════════════════════════ */
function initDespDates() {
  if (document.getElementById('desp-from').value) return;
  const to = new Date(); const from = new Date(); from.setDate(from.getDate() - 30);
  document.getElementById('desp-to').value   = to.toISOString().split('T')[0];
  document.getElementById('desp-from').value = from.toISOString().split('T')[0];
}

function renderDespesas() {
  const db   = getFinDb();
  const from = document.getElementById('desp-from').value;
  const to   = document.getElementById('desp-to').value;
  const cat  = document.getElementById('desp-cat').value;

  let lista = db.despesas.filter(d =>
    (!from || d.data >= from) &&
    (!to   || d.data <= to)   &&
    (!cat  || d.categoria === cat)
  ).sort((a, b) => (b.data || '').localeCompare(a.data || ''));

  const total = lista.reduce((a, d) => a + parseFlt(d.valor), 0);

  // Agrupa por categoria
  const porCat = {};
  lista.forEach(d => {
    porCat[d.categoria] = (porCat[d.categoria] || 0) + parseFlt(d.valor);
  });
  const maxCat = Math.max(...Object.values(porCat), 1);

  document.getElementById('desp-metrics').innerHTML = `
    <div class="met bad"><div class="met-label">Total no período</div>
      <div class="met-value">${fmtValor(total)}</div>
      <div class="met-sub">${lista.length} lançamento(s)</div></div>
    <div class="met"><div class="met-label">Maior categoria</div>
      <div class="met-value" style="font-size:16px;">${Object.entries(porCat).sort((a,b)=>b[1]-a[1])[0]?.[0] || '—'}</div></div>
    <div class="met"><div class="met-label">Média por lançamento</div>
      <div class="met-value">${fmtValor(lista.length ? total / lista.length : 0)}</div></div>
    <div class="met"><div class="met-label">Categorias distintas</div>
      <div class="met-value">${Object.keys(porCat).length}</div></div>
  `;

  const catColors = {
    Fornecedor:'var(--blue-text)', Aluguel:'var(--amber-text)', Salário:'var(--purple-text)',
    Transporte:'var(--green)', Marketing:'var(--teal-text)', Manutenção:'var(--red-text)', Outros:'var(--text2)'
  };

  // Gráfico por categoria
  const grafico = Object.entries(porCat).length ? `
    <div style="padding:16px 18px;border-bottom:0.5px solid var(--border);">
      <p style="font-size:11px;font-weight:500;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:12px;">Por categoria</p>
      ${Object.entries(porCat).sort((a,b)=>b[1]-a[1]).map(([cat, val]) => `
        <div style="margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:3px;">
            <span style="font-weight:500;color:${catColors[cat]||'var(--text2)'};">${cat}</span>
            <span>${fmtValor(val)} <span style="color:var(--text3);">(${Math.round(val/total*100)}%)</span></span>
          </div>
          <div style="height:6px;background:var(--surface3);border-radius:3px;overflow:hidden;">
            <div style="height:100%;width:${Math.round(val/maxCat*100)}%;background:${catColors[cat]||'var(--text3)'};border-radius:3px;transition:width .4s;"></div>
          </div>
        </div>
      `).join('')}
    </div>` : '';

  document.getElementById('desp-lista').innerHTML = `
    ${grafico}
    ${lista.length
      ? lista.map(d => `
        <div class="row">
          <div class="row-info">
            <div class="row-name">${d.descricao}</div>
            <div class="row-sub">${fmtData(d.data)} · ${d.categoria} · ${d.forma || '—'}${d.obs ? ' · ' + d.obs : ''}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
            <span style="font-weight:600;font-size:15px;color:var(--red-text);">${fmtValor(d.valor)}</span>
            <button class="btn btn-xs" onclick="editarDespesa('${d.id}')">✎</button>
            <button class="btn btn-xs btn-r" onclick="excluirConta('${d.id}','despesa')">✕</button>
          </div>
        </div>`).join('')
      : '<div class="empty">Nenhuma despesa no período.</div>'
    }
  `;
}

function salvarDespesa() {
  const db  = getFinDb();
  const id  = document.getElementById('desp-id').value;
  const obj = {
    id:        id || uid(),
    descricao: document.getElementById('desp-desc').value.trim(),
    valor:     document.getElementById('desp-valor').value,
    data:      document.getElementById('desp-data').value,
    categoria: document.getElementById('desp-cat-modal').value,
    forma:     document.getElementById('desp-forma').value,
    obs:       document.getElementById('desp-obs').value.trim(),
    criadoEm:  id ? (db.despesas.find(x=>x.id===id)?.criadoEm || agora()) : agora(),
  };
  if (!obj.descricao || !obj.valor || !obj.data) { toast('Preencha descrição, valor e data.', 'erro'); return; }
  if (id) {
    const idx = db.despesas.findIndex(x => x.id === id);
    if (idx >= 0) db.despesas[idx] = obj;
  } else {
    db.despesas.push(obj);
  }
  saveFinDb(db);
  closeModal('modal-despesa');
  limparModalDespesa();
  renderDespesas();
  toast('Despesa salva!');
  registrarAuditoria('despesa_salva', { descricao: obj.descricao, valor: obj.valor });
}

function editarDespesa(id) {
  const db = getFinDb();
  const d  = db.despesas.find(x => x.id === id);
  if (!d) return;
  document.getElementById('modal-desp-title').textContent = 'Editar despesa';
  document.getElementById('desp-id').value         = d.id;
  document.getElementById('desp-desc').value       = d.descricao;
  document.getElementById('desp-valor').value      = d.valor;
  document.getElementById('desp-data').value       = d.data;
  document.getElementById('desp-cat-modal').value  = d.categoria || 'Outros';
  document.getElementById('desp-forma').value      = d.forma || 'PIX';
  document.getElementById('desp-obs').value        = d.obs || '';
  openModal('modal-despesa');
}

function limparModalDespesa() {
  ['desp-id','desp-desc','desp-valor','desp-data','desp-obs'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('modal-desp-title').textContent = 'Nova despesa';
}

/* ═══════════════════════════════════════════
   HISTÓRICO DE CLIENTES
═══════════════════════════════════════════ */
function renderClientesFinanceiro() {
  const busca = (document.getElementById('cli-busca')?.value || '').toLowerCase();
  const todos = [];

  getUsers().filter(u => u.role === 'vendedora' && u.ativo).forEach(v => {
    const db = getUserDb(v.id);
    db.clientes.forEach(cl => {
      const conds = db.condicionais.filter(c => c.clienteId === cl.id);
      const compradas = conds.filter(c => c.status === 'comprada' || c.status === 'parcial');
      const abertas   = conds.filter(c => c.status === 'aberta');
      const totalGasto = compradas.reduce((a, c) => {
        return a + (c.itensVendidos || []).reduce((b, pid) => {
          const p = db.pecas.find(x => x.id === pid);
          return b + parseFlt(p?.preco);
        }, 0);
      }, 0);
      todos.push({ cl, v, conds, compradas, abertas, totalGasto, db });
    });
  });

  const filtrados = busca
    ? todos.filter(x => x.cl.nome.toLowerCase().includes(busca) || (x.cl.tel||'').includes(busca))
    : todos;

  filtrados.sort((a, b) => b.compradas.length - a.compradas.length);

  document.getElementById('cli-lista').innerHTML = filtrados.length
    ? filtrados.map(({ cl, v, conds, compradas, abertas, totalGasto }) => `
      <div class="row" style="cursor:pointer;" onclick="abrirHistCliente('${cl.id}','${v.id}')">
        <div class="ava">${getInits(cl.nome)}</div>
        <div class="row-info">
          <div class="row-name">${cl.nome}</div>
          <div class="row-sub">
            via ${v.nome}${cl.tel ? ' · ' + cl.tel : ''}
            · ${conds.length} condicional(is) · ${abertas.length} aberta(s)
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div style="font-size:14px;font-weight:600;color:var(--green-text);">${fmtValor(totalGasto)}</div>
          <div style="font-size:11px;color:var(--text3);">${compradas.length} compra(s)</div>
        </div>
      </div>`).join('')
    : '<div class="empty">Nenhum cliente encontrado.</div>';
}

function abrirHistCliente(clienteId, vendId) {
  const db  = getUserDb(vendId);
  const cl  = db.clientes.find(x => x.id === clienteId);
  const fin = getFinDb();
  if (!cl) return;

  const conds = db.condicionais.filter(c => c.clienteId === clienteId);
  conds.sort((a, b) => (b.data || '').localeCompare(a.data || ''));

  // Contas a receber vinculadas
  const contasRec = fin.receber.filter(c => c.clienteId === clienteId);

  const totalGasto = conds.filter(c => c.status === 'comprada' || c.status === 'parcial')
    .reduce((a, c) => a + (c.itensVendidos||[]).reduce((b, pid) => {
      const p = db.pecas.find(x => x.id === pid);
      return b + parseFlt(p?.preco);
    }, 0), 0);

  const stMap = { aberta:'bg-amber', comprada:'bg-green', parcial:'bg-blue', devolvida:'bg-gray' };
  const stLabel = { aberta:'Aberta', comprada:'Comprada', parcial:'Parcial', devolvida:'Devolvida' };

  document.getElementById('cli-hist-title').textContent = cl.nome;
  document.getElementById('cli-hist-body').innerHTML = `
    <!-- Resumo -->
    <div class="mg mg3" style="margin-bottom:16px;">
      <div class="met"><div class="met-label">Total condicionais</div><div class="met-value">${conds.length}</div></div>
      <div class="met good"><div class="met-label">Total comprado</div><div class="met-value">${fmtValor(totalGasto)}</div></div>
      <div class="met"><div class="met-label">Em aberto</div><div class="met-value">${conds.filter(c=>c.status==='aberta').length}</div></div>
    </div>

    ${cl.tel || cl.end ? `
    <div style="background:var(--surface2);border-radius:var(--r);padding:10px 14px;font-size:13px;color:var(--text2);margin-bottom:14px;">
      ${cl.tel ? `📞 ${cl.tel}` : ''}${cl.tel && cl.end ? '  ·  ' : ''}${cl.end ? `📍 ${cl.end}` : ''}
    </div>` : ''}

    <!-- Histórico de condicionais -->
    <p style="font-size:11px;font-weight:500;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">Histórico de condicionais</p>
    ${conds.length ? conds.map(c => {
      const qtd = (c.pecas||[]).reduce((a,p)=>a+p.qtd, 0);
      const vendidas = (c.itensVendidos||[]).reduce((a, pid) => {
        const p = db.pecas.find(x => x.id === pid);
        return a + parseFlt(p?.preco);
      }, 0);
      return `<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:.5px solid var(--border);">
        <div style="flex:1;">
          <div style="font-size:13px;font-weight:500;">${fmtData(c.data)} — ${qtd} peça(s)</div>
          <div style="font-size:12px;color:var(--text2);">
            ${c.entregaStatus ? `Entrega: ${c.entregaStatus}` : 'Sem entrega registrada'}
            ${vendidas > 0 ? ' · ' + fmtValor(vendidas) + ' vendido(s)' : ''}
          </div>
        </div>
        <span class="badge ${stMap[c.status]||'bg-gray'}">${stLabel[c.status]||c.status}</span>
      </div>`;
    }).join('') : '<div style="color:var(--text3);font-size:13px;padding:8px 0;">Nenhuma condicional.</div>'}

    <!-- Contas a receber vinculadas -->
    ${contasRec.length ? `
    <p style="font-size:11px;font-weight:500;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin:14px 0 8px;">Contas a receber</p>
    ${contasRec.map(c => {
      const st = statusContaRec(c);
      const stM = { pendente:['bg-amber','Pendente'], recebido:['bg-green','Recebido'], vencido:['bg-red','Vencido'] };
      return `<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:.5px solid var(--border);">
        <div style="flex:1;">
          <div style="font-size:13px;font-weight:500;">${c.descricao}</div>
          <div style="font-size:12px;color:var(--text2);">Venc. ${fmtData(c.vencimento)} · ${c.forma||'—'}</div>
        </div>
        <span style="font-weight:600;">${fmtValor(c.valor)}</span>
        <span class="badge ${stM[st]?.[0]||'bg-gray'}">${stM[st]?.[1]||st}</span>
      </div>`;
    }).join('')}` : ''}

    <div style="margin-top:16px;display:flex;gap:8px;">
      <button class="btn btn-g btn-sm" onclick="
        closeModal('modal-cli-hist');
        populateClienteSelect('rec-cliente');
        document.getElementById('rec-cliente').value='${clienteId}';
        openModal('modal-receber');
      ">+ Conta a receber</button>
      <button class="btn btn-sm" onclick="closeModal('modal-cli-hist')">Fechar</button>
    </div>
  `;
  openModal('modal-cli-hist');
}

/* ═══════════════════════════════════════════
   RELATÓRIO GERAL
═══════════════════════════════════════════ */
function initRelDates() {
  if (document.getElementById('rel-from').value) return;
  const to = new Date(); const from = new Date(); from.setDate(from.getDate() - 30);
  document.getElementById('rel-to').value   = to.toISOString().split('T')[0];
  document.getElementById('rel-from').value = from.toISOString().split('T')[0];
  const sel = document.getElementById('rel-vend');
  sel.innerHTML = '<option value="">Todas</option>' +
    getUsers().filter(u => u.role === 'vendedora' && u.ativo)
      .map(u => `<option value="${u.id}">${u.nome}</option>`).join('');
}

function renderRelatorio() {
  const from   = document.getElementById('rel-from').value;
  const to     = document.getElementById('rel-to').value;
  const vendId = document.getElementById('rel-vend').value;
  const db     = getFinDb();

  // Recebimentos no período
  const recPeriodo = db.receber.filter(c =>
    c.status === 'recebido' &&
    (!from || (c.baixaEm||c.vencimento) >= from) &&
    (!to   || (c.baixaEm||c.vencimento) <= to)
  );
  const totalRec = recPeriodo.reduce((a, c) => a + parseFlt(c.valor), 0);

  // Pagamentos no período
  const pagPeriodo = db.pagar.filter(c =>
    c.status === 'pago' &&
    (!from || (c.baixaEm||c.vencimento) >= from) &&
    (!to   || (c.baixaEm||c.vencimento) <= to)
  );
  const totalPag = pagPeriodo.reduce((a, c) => a + parseFlt(c.valor), 0);

  // Despesas no período
  const despPeriodo = db.despesas.filter(d =>
    (!from || d.data >= from) && (!to || d.data <= to)
  );
  const totalDesp = despPeriodo.reduce((a, d) => a + parseFlt(d.valor), 0);

  const saldo = totalRec - totalPag - totalDesp;

  // Condicionais
  renderCondResumo('rel-cond-content', from, to, vendId);

  document.getElementById('rel-content').innerHTML = `
    <div class="mg mg4" style="margin-bottom:20px;">
      <div class="met good"><div class="met-label">Entradas (recebido)</div><div class="met-value">${fmtValor(totalRec)}</div><div class="met-sub">${recPeriodo.length} lançamento(s)</div></div>
      <div class="met bad"><div class="met-label">Saídas (pago)</div><div class="met-value">${fmtValor(totalPag + totalDesp)}</div><div class="met-sub">${pagPeriodo.length + despPeriodo.length} lançamento(s)</div></div>
      <div class="met bad"><div class="met-label">Despesas</div><div class="met-value">${fmtValor(totalDesp)}</div><div class="met-sub">${despPeriodo.length} lançamento(s)</div></div>
      <div class="met ${saldo >= 0 ? 'good' : 'bad'}"><div class="met-label">Resultado líquido</div><div class="met-value">${fmtValor(saldo)}</div><div class="met-sub">${saldo >= 0 ? '✓ Positivo' : '⚠ Negativo'}</div></div>
    </div>

    <!-- Entradas -->
    ${recPeriodo.length ? `
    <p class="sec-label">Entradas no período</p>
    <div class="card-flush" style="margin-bottom:16px;">
      <table class="rep-table"><thead><tr><th>Descrição</th><th>Vencimento</th><th>Baixado em</th><th>Forma</th><th>Valor</th></tr></thead>
      <tbody>${recPeriodo.map(c => `<tr>
        <td>${c.descricao}</td><td>${fmtData(c.vencimento)}</td><td>${fmtData(c.baixaEm)}</td><td>${c.forma||'—'}</td>
        <td><strong style="color:var(--green-text);">${fmtValor(c.valor)}</strong></td>
      </tr>`).join('')}
      <tr style="background:var(--surface2);"><td colspan="4"><strong>Total</strong></td><td><strong>${fmtValor(totalRec)}</strong></td></tr>
      </tbody></table>
    </div>` : ''}

    <!-- Saídas -->
    ${(pagPeriodo.length + despPeriodo.length) ? `
    <p class="sec-label">Saídas no período</p>
    <div class="card-flush" style="margin-bottom:16px;">
      <table class="rep-table"><thead><tr><th>Descrição</th><th>Tipo</th><th>Data</th><th>Categoria/Forma</th><th>Valor</th></tr></thead>
      <tbody>
        ${pagPeriodo.map(c => `<tr>
          <td>${c.descricao}</td><td><span class="badge bg-red">A pagar</span></td>
          <td>${fmtData(c.baixaEm||c.vencimento)}</td><td>${c.categoria||c.forma||'—'}</td>
          <td><strong style="color:var(--red-text);">${fmtValor(c.valor)}</strong></td>
        </tr>`).join('')}
        ${despPeriodo.map(d => `<tr>
          <td>${d.descricao}</td><td><span class="badge bg-amber">Despesa</span></td>
          <td>${fmtData(d.data)}</td><td>${d.categoria||'—'}</td>
          <td><strong style="color:var(--red-text);">${fmtValor(d.valor)}</strong></td>
        </tr>`).join('')}
        <tr style="background:var(--surface2);"><td colspan="4"><strong>Total saídas</strong></td><td><strong>${fmtValor(totalPag + totalDesp)}</strong></td></tr>
      </tbody></table>
    </div>` : ''}

    <p class="sec-label">Desempenho de condicionais</p>
    <div class="card-flush" id="rel-cond-content"></div>
  `;

  // Renderiza condicionais depois que o elemento existir
  requestAnimationFrame(() => renderCondResumo('rel-cond-content', from, to, vendId));
}

/* ═══════════════════════════════════════════
   CONDICIONAIS — resumo reutilizável
═══════════════════════════════════════════ */
function renderCondResumo(elId, from, to, vendId) {
  const el = document.getElementById(elId);
  if (!el) return;
  const users = getUsers().filter(u => u.role === 'vendedora' && u.ativo && (!vendId || u.id === vendId));
  const rows  = [];
  let sumTotal=0, sumConv=0;

  users.forEach(v => {
    const db    = getUserDb(v.id);
    const conds = db.condicionais.filter(c => (!from||c.data>=from) && (!to||c.data<=to));
    const conv  = conds.filter(c => c.status==='comprada'||c.status==='parcial').length;
    const taxa  = conds.length ? Math.round(conv/conds.length*100) : 0;
    sumTotal += conds.length; sumConv += conv;
    rows.push({ nome:v.nome, total:conds.length, conv, taxa,
      abertas:conds.filter(c=>c.status==='aberta').length,
      devolvidas:conds.filter(c=>c.status==='devolvida').length });
  });

  const taxaG = sumTotal ? Math.round(sumConv/sumTotal*100) : 0;
  const maxT  = Math.max(...rows.map(r=>r.total), 1);

  el.innerHTML = rows.length ? `
    <table class="rep-table">
      <thead><tr><th>Vendedora</th><th>Total</th><th>Convertidas</th><th>Abertas</th><th>Dev.</th><th>Taxa</th><th></th></tr></thead>
      <tbody>
        ${rows.map(r => `<tr>
          <td><strong>${r.nome}</strong></td><td>${r.total}</td>
          <td><span class="badge bg-green">${r.conv}</span></td>
          <td><span class="badge bg-amber">${r.abertas}</span></td>
          <td><span class="badge bg-gray">${r.devolvidas}</span></td>
          <td><strong>${r.taxa}%</strong></td>
          <td style="width:120px;">
            <div style="height:5px;background:var(--surface3);border-radius:3px;overflow:hidden;">
              <div style="height:100%;width:${Math.round(r.total/maxT*100)}%;background:var(--green);border-radius:3px;"></div>
            </div>
          </td>
        </tr>`).join('')}
        <tr style="background:var(--surface2);font-weight:600;">
          <td>TOTAL</td><td>${sumTotal}</td><td>${sumConv}</td><td>—</td><td>—</td><td>${taxaG}%</td><td></td>
        </tr>
      </tbody>
    </table>
  ` : '<div class="empty">Nenhuma condicional no período.</div>';
}

/* ── INIT ── */
// Popula selects de clientes nos modais ao abrir
document.getElementById('modal-receber').addEventListener('click', () => {});
document.querySelector('[onclick="openModal(\'modal-receber\')"]')?.addEventListener('click', () => {
  populateClienteSelect('rec-cliente');
  document.getElementById('rec-venc').value = hoje();
});

// Atalho: abrir modal com cliente pré-populado
document.querySelectorAll('[onclick*="openModal(\'modal-receber\')"]').forEach(btn => {
  btn.addEventListener('click', () => {
    populateClienteSelect('rec-cliente');
    if (!document.getElementById('rec-venc').value)
      document.getElementById('rec-venc').value = hoje();
  });
});

document.querySelectorAll('[onclick*="openModal(\'modal-pagar\')"]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!document.getElementById('pag-venc').value)
      document.getElementById('pag-venc').value = hoje();
  });
});

document.querySelectorAll('[onclick*="openModal(\'modal-despesa\')"]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!document.getElementById('desp-data').value)
      document.getElementById('desp-data').value = hoje();
  });
});

initNotifBadge('financeiro', 'notif-badge');
renderDashboard();
