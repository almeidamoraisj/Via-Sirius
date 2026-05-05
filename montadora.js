/* ── AUTH — usa utils.js ── */
const session = JSON.parse(sessionStorage.getItem('cond_session') || 'null');
if (!session || session.role !== 'montadora') window.location.href = 'index.html';
document.getElementById('user-nome').textContent = session.nome;
function logout() { registrarAuditoria('logout'); sessionStorage.removeItem('cond_session'); window.location.href = 'index.html'; }

/* Montadora state: { condId, vendId, bipadas: [pecaId,...] } */
function getMontState(condId, vendId) {
  const key = 'mont_state_' + condId;
  const s = localStorage.getItem(key);
  return s ? JSON.parse(s) : { condId, vendId, bipadas: [] };
}
function saveMontState(condId, state) {
  localStorage.setItem('mont_state_' + condId, JSON.stringify(state));
}
function clearMontState(condId) {
  localStorage.removeItem('mont_state_' + condId);
}

/* ── HELPERS ── */
function getInits(n) { return n.split(' ').filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join(''); }

function getAllCondicionais() {
  const users = getUsers().filter(u => u.role === 'vendedora' && u.ativo);
  const all = [];
  users.forEach(u => {
    const db = getUserDb(u.id);
    db.condicionais.forEach(c => {
      const cl = db.clientes.find(x => x.id === c.clienteId);
      all.push({ ...c, vendId: u.id, vendNome: u.nome, clienteNome: cl ? cl.nome : '—', clienteTel: cl ? (cl.tel||'') : '', db });
    });
  });
  return all;
}

/* ── RENDER ── */
let currentTab = 'pendentes';

function showTab(name, el) {
  currentTab = name;
  document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  document.getElementById('tab-pendentes').style.display = name === 'pendentes' ? '' : 'none';
  document.getElementById('tab-montadas').style.display  = name === 'montadas'  ? '' : 'none';
}

function renderAll() {
  renderMetrics();
  renderPendentes();
  renderMontadas();
}

function renderMetrics() {
  const all = getAllCondicionais();
  const pendentes  = all.filter(c => c.status === 'aberta' && c.montagem !== 'pronta');
  const montadas   = all.filter(c => c.montagem === 'pronta');
  const emMontagem = all.filter(c => c.status === 'aberta' && c.montagem === 'em_montagem');

  document.getElementById('count-pendentes').textContent = pendentes.length;
  document.getElementById('count-montadas').textContent  = montadas.length;

  document.getElementById('metrics').innerHTML = `
    <div class="met"><div class="met-label">Pendentes</div><div class="met-value">${pendentes.length}</div></div>
    <div class="met"><div class="met-label">Em montagem</div><div class="met-value">${emMontagem.length}</div></div>
    <div class="met"><div class="met-label">Prontas</div><div class="met-value">${montadas.length}</div></div>
    <div class="met"><div class="met-label">Total abertas</div><div class="met-value">${all.filter(c=>c.status==='aberta').length}</div></div>
  `;
}

function buildPecasMiniHTML(cond, bipadas) {
  if (!cond.pecas || !cond.pecas.length) return '';
  return cond.pecas.map(item => {
    const db = getUserDb(cond.vendId);
    const p = db.pecas.find(x => x.id === item.pecaId);
    const isBipada = bipadas.includes(item.pecaId);
    const cls = isBipada ? 'bipada' : 'pendente';
    const img = p && p.foto ? `<img src="${p.foto}" alt="">` : `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" viewBox="0 0 24 24" opacity=".35"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`;
    return `<div class="peca-mini ${cls}">${img}</div>`;
  }).join('');
}

function renderPendentes() {
  const all = getAllCondicionais().filter(c => c.status === 'aberta' && c.montagem !== 'pronta');
  all.sort((a,b) => (a.data||'').localeCompare(b.data||''));
  const el = document.getElementById('pendentes-lista');
  if (!all.length) { el.innerHTML = '<div class="empty">Nenhuma condicional pendente de montagem. 🎉</div>'; return; }

  el.innerHTML = all.map(c => {
    const state = getMontState(c.id, c.vendId);
    const bipadas = state.bipadas || [];
    const total = (c.pecas||[]).reduce((a,p)=>a+p.qtd,0);
    const pct = total > 0 ? Math.round(bipadas.length / total * 100) : 0;
    const isEmMontagem = c.montagem === 'em_montagem' || bipadas.length > 0;
    const progCls = pct === 100 ? '' : 'partial';

    return `
      <div class="cond-card" onclick="abrirMontagem('${c.id}','${c.vendId}')">
        <div class="cond-card-head">
          <div class="cond-avatar ${isEmMontagem?'':''}">
            ${getInits(c.clienteNome)}
          </div>
          <div class="cond-info">
            <div class="cond-name">${c.clienteNome}</div>
            <div class="cond-sub">Vendedora: ${c.vendNome} · ${c.data||'—'} · ${total} peça${total!==1?'s':''}</div>
            ${isEmMontagem ? `
            <div class="prog-inline">
              <div class="prog-track"><div class="prog-fill ${progCls}" style="width:${pct}%"></div></div>
              <span class="prog-label">${bipadas.length}/${total} peças</span>
            </div>` : ''}
          </div>
          <span class="badge ${isEmMontagem ? 'bg-amber' : 'bg-purple'}">
            ${isEmMontagem ? 'Em montagem' : 'Pendente'}
          </span>
        </div>
        ${isEmMontagem ? `
        <div class="cond-card-body">
          <div class="pecas-preview">${buildPecasMiniHTML(c, bipadas)}</div>
        </div>` : ''}
      </div>
    `;
  }).join('');
}

function renderMontadas() {
  const all = getAllCondicionais().filter(c => c.montagem === 'pronta');
  all.sort((a,b) => (b.montagemEm||b.data||'').localeCompare(a.montagemEm||a.data||''));
  const el = document.getElementById('montadas-lista');
  if (!all.length) { el.innerHTML = '<div class="empty">Nenhuma condicional montada ainda.</div>'; return; }

  el.innerHTML = all.map(c => {
    const total = (c.pecas||[]).reduce((a,p)=>a+p.qtd,0);
    return `
      <div class="cond-card" onclick="abrirDetalhe('${c.id}','${c.vendId}')">
        <div class="cond-card-head">
          <div class="cond-avatar done">✓</div>
          <div class="cond-info">
            <div class="cond-name">${c.clienteNome}</div>
            <div class="cond-sub">Vendedora: ${c.vendNome} · ${c.data||'—'} · ${total} peça${total!==1?'s':''}</div>
          </div>
          <span class="badge bg-green">Pronta</span>
        </div>
      </div>
    `;
  }).join('');
}

/* ── MONTAGEM ── */
let montAtual = null; // { condId, vendId, cond, db, state }
let montScannerStream = null;
let montScannerActive = false;
let montScannerReader = null;

function abrirMontagem(condId, vendId) {
  const db = getUserDb(vendId);
  const cond = db.condicionais.find(c => c.id === condId);
  if (!cond) return;
  const cl = db.clientes.find(c => c.id === cond.clienteId);
  const state = getMontState(condId, vendId);

  montAtual = { condId, vendId, cond, db, state };

  document.getElementById('mont-titulo').textContent = `Montar — ${cl ? cl.nome : '—'}`;
  document.getElementById('mont-info').innerHTML = `
    <strong>${cl ? cl.nome : '—'}</strong> · Vendedora: <strong>${getUserNome(vendId)}</strong><br>
    Data: ${cond.data||'—'} · ${(cond.pecas||[]).reduce((a,p)=>a+p.qtd,0)} peças a montar
  `;
  document.getElementById('mont-bc-input').value = '';
  document.getElementById('mont-feedback').style.display = 'none';

  renderMontPecas();
  openModal('modal-montagem');
}

function getUserNome(uid) {
  const users = getUsers();
  const u = users.find(x => x.id === uid);
  return u ? u.nome : uid;
}

function renderMontPecas() {
  if (!montAtual) return;
  const { cond, db, state } = montAtual;
  const bipadas = state.bipadas || [];
  const total = (cond.pecas||[]).reduce((a,p)=>a+p.qtd,0);
  const pct = total > 0 ? Math.round(bipadas.length / total * 100) : 0;

  // peça list
  const listEl = document.getElementById('mont-pecas-lista');
  listEl.innerHTML = (cond.pecas||[]).map(item => {
    const p = db.pecas.find(x => x.id === item.pecaId);
    const isBipada = bipadas.includes(item.pecaId);
    return `
      <div class="peca-row-mont ${isBipada?'confirmada':''}" id="prow-${item.pecaId}">
        <div class="check-circle ${isBipada?'on':''}" id="pcheck-${item.pecaId}" onclick="toggleBipePeca('${item.pecaId}')">
          ${isBipada ? `<svg width="10" height="10" fill="none" stroke="#fff" stroke-width="3" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>` : ''}
        </div>
        <div class="peca-thumb-sm">
          ${p && p.foto ? `<img src="${p.foto}" alt="">` : `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" viewBox="0 0 24 24" opacity=".3"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`}
        </div>
        <div class="peca-row-info">
          <div class="peca-row-nome">${p ? p.nome : 'Peça removida'}</div>
          <div class="peca-row-sub">${p ? [p.cat,p.tam,p.cor].filter(Boolean).join(' · ') : '—'} ${p&&p.barcode?`· ${p.barcode}`:''}</div>
        </div>
        <span style="font-size:12px;color:var(--text2);">×${item.qtd}</span>
      </div>
    `;
  }).join('');

  // progresso
  document.getElementById('mont-prog-txt').textContent = `${bipadas.length} de ${total} peças`;
  document.getElementById('mont-prog-bar').style.width = pct + '%';

  // actions
  const actEl = document.getElementById('mont-actions');
  if (pct === 100) {
    actEl.innerHTML = `
      <div class="done-banner">
        <div class="done-banner-icon">🎉</div>
        <div class="done-banner-title">Todas as peças confirmadas!</div>
        <div class="done-banner-sub">Clique abaixo para marcar como pronta</div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-g" style="flex:1;" onclick="confirmarPronta()">✅ Marcar como PRONTA</button>
        <button class="btn btn-sm" onclick="closeModal('modal-montagem')">Fechar</button>
      </div>
    `;
  } else {
    actEl.innerHTML = `
      <div style="display:flex;gap:8px;">
        <button class="btn btn-p btn-sm" onclick="closeModal('modal-montagem')">Salvar e fechar</button>
        ${bipadas.length > 0 ? `<button class="btn btn-sm" style="color:var(--red-text);" onclick="resetarMontagem()">Reiniciar</button>` : ''}
      </div>
    `;
  }
}

function bipePeca() {
  if (!montAtual) return;
  const input = document.getElementById('mont-bc-input');
  const val = input.value.trim();
  if (!val) return;
  input.value = '';

  const { cond, db, state } = montAtual;
  const pecasIds = (cond.pecas||[]).map(x => x.pecaId);

  // match by barcode or name
  let match = db.pecas.find(p => pecasIds.includes(p.id) && p.barcode && p.barcode.toLowerCase() === val.toLowerCase());
  if (!match) match = db.pecas.find(p => pecasIds.includes(p.id) && p.nome && p.nome.toLowerCase().includes(val.toLowerCase()));

  const feedEl = document.getElementById('mont-feedback');
  feedEl.style.display = 'block';

  if (!match) {
    feedEl.className = 'feedback feedback-err';
    feedEl.textContent = `⚠️ Peça "${val}" não encontrada na lista desta condicional.`;
    setTimeout(() => { feedEl.style.display = 'none'; }, 3000);
    return;
  }

  if (state.bipadas.includes(match.id)) {
    feedEl.className = 'feedback feedback-warn';
    feedEl.textContent = `ℹ️ "${match.nome}" já foi confirmada.`;
    setTimeout(() => { feedEl.style.display = 'none'; }, 2000);
    return;
  }

  state.bipadas.push(match.id);
  saveMontState(montAtual.condId, state);

  // mark condicional as em_montagem
  const dbFresh = getUserDb(montAtual.vendId);
  const condFresh = dbFresh.condicionais.find(c => c.id === montAtual.condId);
  if (condFresh && condFresh.montagem !== 'pronta') {
    condFresh.montagem = 'em_montagem';
    saveUserDb(montAtual.vendId, dbFresh);
  }

  feedEl.className = 'feedback feedback-ok';
  feedEl.textContent = `✅ "${match.nome}" confirmada!`;
  setTimeout(() => { feedEl.style.display = 'none'; }, 2000);

  if (navigator.vibrate) navigator.vibrate(60);
  renderMontPecas();
  renderAll(); // update background counts
}

function toggleBipePeca(pecaId) {
  if (!montAtual) return;
  const { state, db, cond } = montAtual;
  const pecasIds = (cond.pecas||[]).map(x => x.pecaId);
  if (!pecasIds.includes(pecaId)) return;

  const idx = state.bipadas.indexOf(pecaId);
  if (idx >= 0) {
    state.bipadas.splice(idx, 1);
  } else {
    state.bipadas.push(pecaId);
  }
  saveMontState(montAtual.condId, state);
  renderMontPecas();
}

function confirmarPronta() {
  if (!montAtual) return;
  const dbFresh = getUserDb(montAtual.vendId);
  const condFresh = dbFresh.condicionais.find(c => c.id === montAtual.condId);
  if (!condFresh) return;

  condFresh.montagem = 'pronta';
  condFresh.montagemEm = new Date().toISOString().split('T')[0];
  // Notifica entregadores que há uma condicional pronta
  enviarNotificacao('entregador', 'pronta', '📦 Condicional pronta para entrega — ' + (montAtual?.clienteNome || 'cliente'));
  registrarAuditoria('montagem_concluida', { condId: condFresh.id });
  condFresh.montagemPor = session.nome;
  saveUserDb(montAtual.vendId, dbFresh);
  clearMontState(montAtual.condId);

  closeModal('modal-montagem');
  closeMontScanner();
  renderAll();
  alert(`✅ Condicional de ${montAtual.cond && dbFresh.clientes.find(c=>c.id===condFresh.clienteId)?.nome || '—'} marcada como PRONTA!`);
}

function resetarMontagem() {
  if (!montAtual) return;
  if (!confirm('Reiniciar a montagem desta condicional?')) return;
  montAtual.state.bipadas = [];
  saveMontState(montAtual.condId, montAtual.state);

  const dbFresh = getUserDb(montAtual.vendId);
  const condFresh = dbFresh.condicionais.find(c => c.id === montAtual.condId);
  if (condFresh) { condFresh.montagem = null; saveUserDb(montAtual.vendId, dbFresh); }

  renderMontPecas();
  renderAll();
}

/* ── SCANNER ── */
function toggleMontScanner() {
  const box = document.getElementById('mont-scanner-box');
  if (montScannerActive) {
    closeMontScanner();
  } else {
    box.style.display = 'block';
    startMontScanner();
    document.getElementById('btn-scanner').textContent = '⬛ Parar scanner';
  }
}

function closeMontScanner() {
  document.getElementById('mont-scanner-box').style.display = 'none';
  if (montScannerStream) { montScannerStream.getTracks().forEach(t=>t.stop()); montScannerStream = null; }
  if (montScannerReader) { try { montScannerReader.reset(); } catch(e){} montScannerReader = null; }
  montScannerActive = false;
  const btn = document.getElementById('btn-scanner');
  if (btn) { btn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><path d="M21 16h-3v3M18 21h3M12 3v3M12 9v3M12 15v3M3 12h3M9 12h3"/></svg> Scanner'; }
}

function startMontScanner() {
  const st = document.getElementById('mont-scan-st');
  const video = document.getElementById('mont-scan-video');
  st.textContent = 'Solicitando câmera…';
  if (!navigator.mediaDevices) { st.textContent = 'Câmera indisponível'; return; }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } })
    .then(stream => {
      montScannerStream = stream;
      video.srcObject = stream;
      video.play();
      montScannerActive = true;
      st.textContent = 'Aponte para o código';
      runMontDecode(video);
    })
    .catch(() => { st.textContent = 'Câmera indisponível — use o campo manual'; });
}

function runMontDecode(video) {
  if (!window.ZXing) return;
  montScannerReader = new ZXing.BrowserMultiFormatReader();
  const canvas = document.createElement('canvas');
  let last = '', lastTs = 0;
  function tick() {
    if (!montScannerActive) return;
    if (video.readyState >= video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      montScannerReader.decodeFromCanvas(canvas).then(r => {
        const c = r.getText(); const now = Date.now();
        if (c && (c !== last || now - lastTs > 2000)) {
          last = c; lastTs = now;
          document.getElementById('mont-bc-input').value = c;
          document.getElementById('mont-scan-st').textContent = '✓ ' + c;
          if (navigator.vibrate) navigator.vibrate(80);
          bipePeca();
        }
      }).catch(() => {});
    }
    if (montScannerActive) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ── DETALHE MONTADA ── */
function abrirDetalhe(condId, vendId) {
  const db = getUserDb(vendId);
  const cond = db.condicionais.find(c => c.id === condId);
  if (!cond) return;
  const cl = db.clientes.find(c => c.id === cond.clienteId);
  const total = (cond.pecas||[]).reduce((a,p)=>a+p.qtd,0);
  document.getElementById('det-titulo').textContent = cl ? cl.nome : 'Condicional';
  document.getElementById('det-body').innerHTML = `
    <div class="info-box" style="margin-bottom:14px;">
      <strong>${cl ? cl.nome : '—'}</strong><br>
      Vendedora: ${getUserNome(vendId)} · Data: ${cond.data||'—'}<br>
      Montada em: ${cond.montagemEm||'—'} por ${cond.montagemPor||'—'}
    </div>
    <p style="font-size:13px;font-weight:500;color:var(--text2);margin-bottom:10px;">Peças montadas</p>
    ${(cond.pecas||[]).map(item => {
      const p = db.pecas.find(x=>x.id===item.pecaId);
      return `<div class="peca-row-mont">
        <div class="check-circle on"><svg width="10" height="10" fill="none" stroke="#fff" stroke-width="3" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></div>
        <div class="peca-thumb-sm">${p&&p.foto?`<img src="${p.foto}" alt="">`:''}</div>
        <div class="peca-row-info">
          <div class="peca-row-nome">${p?p.nome:'Peça removida'}</div>
          <div class="peca-row-sub">${p?[p.cat,p.tam,p.cor].filter(Boolean).join(' · '):'—'}</div>
        </div>
        <span style="font-size:12px;color:var(--text2);">×${item.qtd}</span>
      </div>`;
    }).join('')}
    <div style="margin-top:14px;">
      <button class="btn btn-sm" style="color:var(--red-text);" onclick="desfazerPronta('${condId}','${vendId}')">Desfazer "Pronta"</button>
    </div>
  `;
  openModal('modal-detalhe-mont');
}

function desfazerPronta(condId, vendId) {
  if (!confirm('Desfazer e mover de volta para pendentes?')) return;
  const db = getUserDb(vendId);
  const cond = db.condicionais.find(c => c.id === condId);
  if (!cond) return;
  cond.montagem = null;
  cond.montagemEm = null;
  saveUserDb(vendId, db);
  closeModal('modal-detalhe-mont');
  renderAll();
}

/* ── MODAL ── */
function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) {
  document.getElementById(id).classList.remove('show');
  if (id === 'modal-montagem') closeMontScanner();
}
window.addEventListener('click', e => { if (e.target.classList.contains('modal-bg')) closeModal(e.target.id); });

/* ── INIT ── */
renderAll();

// Notificações
initNotifBadge('montadora', 'notif-badge');

/* ═══════════════════════════════════════════════════════
   ENTRADA DE ESTOQUE — MONTADORA
   A montadora pode dar entrada de mercadorias ao receber
   uma remessa física. O dono valida depois no admin.
═══════════════════════════════════════════════════════ */

let _entradaTab = false;

function toggleEntradaEstoque() {
  _entradaTab = !_entradaTab;
  const el = document.getElementById('mont-entrada-section');
  if (!el) { renderEntradaSection(); return; }
  el.style.display = _entradaTab ? '' : 'none';
}

function renderEntradaSection() {
  const shared = getSharedDb();
  const pecas  = (shared.pecas || []).sort((a, b) => a.nome.localeCompare(b.nome));

  // Cria seção se não existe
  let section = document.getElementById('mont-entrada-section');
  if (!section) {
    section = document.createElement('div');
    section.id = 'mont-entrada-section';
    section.style.marginTop = '24px';
    document.querySelector('.main').appendChild(section);
  }

  section.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
      <p class="pg-title" style="margin:0;">📦 Dar entrada de mercadoria</p>
      <button class="btn btn-sm" onclick="toggleEntradaEstoque()">Fechar ×</button>
    </div>

    <div class="card" style="margin-bottom:0;">
      <label>Peça *</label>
      <select id="mont-ent-peca" style="margin-bottom:12px;" onchange="montPreviewPeca()">
        <option value="">Selecionar peça…</option>
        ${pecas.map(p => `<option value="${p.id}">${p.nome}${p.barcode ? ' · ' + p.barcode : ''}${p.tam ? ' (' + p.tam + ')' : ''}</option>`).join('')}
      </select>

      <div id="mont-ent-preview" style="display:none;background:var(--surface2);border-radius:var(--r);padding:10px 14px;font-size:13px;margin-bottom:12px;"></div>

      <div class="frow3" style="margin-top:4px;">
        <div>
          <label>Quantidade *</label>
          <input type="number" id="mont-ent-qtd" value="1" min="1" step="1" style="margin-bottom:0;">
        </div>
        <div>
          <label>Data *</label>
          <input type="date" id="mont-ent-data" style="margin-bottom:0;">
        </div>
        <div>
          <label>Fornecedor</label>
          <input type="text" id="mont-ent-forn" placeholder="Opcional" style="margin-bottom:0;">
        </div>
      </div>

      <div style="margin-top:12px;">
        <label>Observação / Nota Fiscal</label>
        <input type="text" id="mont-ent-obs" placeholder="Ex: NF 00123, Remessa de novembro…" style="margin-bottom:0;">
      </div>

      <div style="margin-top:14px;display:flex;gap:8px;">
        <button class="btn btn-g" onclick="salvarEntradaMontadora()">✓ Confirmar entrada</button>
        <button class="btn btn-sm" onclick="toggleEntradaEstoque()">Cancelar</button>
      </div>
    </div>
  `;

  document.getElementById('mont-ent-data').value = hoje();
}

function montPreviewPeca() {
  const pecaId = document.getElementById('mont-ent-peca').value;
  const shared = getSharedDb();
  const p = (shared.pecas || []).find(x => x.id === pecaId);
  const el = document.getElementById('mont-ent-preview');
  if (!p) { el.style.display = 'none'; return; }
  el.style.display = '';
  el.innerHTML = `
    <strong>${p.nome}</strong>
    ${[p.cat, p.tam, p.cor].filter(Boolean).map(x => ` · ${x}`).join('')}
    · Estoque atual: <strong>${p.qtd || 0}</strong>
    ${p.fornecedor ? ` · Forn. habitual: ${p.fornecedor}` : ''}
  `;
  // Pré-preenche fornecedor
  if (p.fornecedor) document.getElementById('mont-ent-forn').value = p.fornecedor;
}

function salvarEntradaMontadora() {
  const pecaId = document.getElementById('mont-ent-peca').value;
  const qtd    = parseInt(document.getElementById('mont-ent-qtd').value) || 0;
  const data   = document.getElementById('mont-ent-data').value;
  const forn   = document.getElementById('mont-ent-forn').value.trim();
  const obs    = document.getElementById('mont-ent-obs').value.trim();

  if (!pecaId) { toast('Selecione a peça.', 'erro'); return; }
  if (qtd <= 0) { toast('Quantidade deve ser maior que zero.', 'erro'); return; }
  if (!data)    { toast('Informe a data.', 'erro'); return; }

  const shared = getSharedDb();
  if (!shared.pecas) shared.pecas = [];
  if (!shared.movimentos) shared.movimentos = [];

  const peca = shared.pecas.find(p => p.id === pecaId);
  if (!peca) { toast('Peça não encontrada.', 'erro'); return; }

  peca.qtd = (peca.qtd || 0) + qtd;
  if (forn) peca.fornecedor = forn;

  shared.movimentos.push({
    id:          uid(),
    pecaId,
    tipo:        'entrada',
    qtd,
    data,
    fornecedor:  forn || '',
    obs:         obs || '',
    responsavel: session.nome + ' (montadora)',
  });

  saveSharedDb(shared);

  // Notifica o admin
  enviarNotificacao('admin', 'info', `📦 Entrada registrada pela montadora: +${qtd} un. de "${peca.nome}"`, { pecaId });
  registrarAuditoria('entrada_estoque_montadora', { nome: peca.nome, qtd, responsavel: session.nome });

  toast(`✓ +${qtd} un. de "${peca.nome}" registradas!`);

  // Reset form
  document.getElementById('mont-ent-peca').value = '';
  document.getElementById('mont-ent-qtd').value  = '1';
  document.getElementById('mont-ent-forn').value = '';
  document.getElementById('mont-ent-obs').value  = '';
  document.getElementById('mont-ent-preview').style.display = 'none';
}
