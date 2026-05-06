/* ═══════════════════════════════════════════
   DB — ESTRUTURA SEPARADA
   • db.pecas / db.movimentos  → compartilhado (cond_shared)
   • db.clientes / db.condicionais → por vendedora (cond_db_<id>)
═══════════════════════════════════════════ */
let db = { pecas:[], clientes:[], condicionais:[], movimentos:[] };
let currentPhoto = null;
let pecasCondicional = [];
// scanner de câmera removido — usa leitor USB/HID
let currentTab = 'grid';
let editingPecaId = null;
let pendingBarcode = null;

/* ── AUTH ── */
const _session = JSON.parse(sessionStorage.getItem('cond_session') || 'null');
if (!_session || _session.role !== 'vendedora') { window.location.href = 'index.html'; }
const _userKey   = 'cond_db_'   + (_session ? _session.id : 'guest'); // clientes + condicionais
const _sharedKey = 'cond_shared'; // pecas + movimentos (todos compartilham)

function logout() {
  registrarAuditoria('logout');
  sessionStorage.removeItem('cond_session');
  window.location.href = 'index.html';
}

// Set user display
document.addEventListener('DOMContentLoaded', function() {
  if (_session) {
    const inits = _session.nome.split(' ').filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');
    const avaEl = document.getElementById('app-ava');
    const nomeEl = document.getElementById('app-nome');
    if (avaEl) avaEl.textContent = inits;
    if (nomeEl) nomeEl.textContent = _session.nome;
  }
});

function save(){
  try{
    // salva estoque compartilhado
    const shared = { pecas: db.pecas, movimentos: db.movimentos };
    localStorage.setItem(_sharedKey, JSON.stringify(shared));
    // salva dados da vendedora
    const userData = { clientes: db.clientes, condicionais: db.condicionais };
    localStorage.setItem(_userKey, JSON.stringify(userData));
  }catch(e){}
}

function load(){
  try{
    // carrega estoque compartilhado
    const shared = localStorage.getItem(_sharedKey);
    if(shared){
      const s = JSON.parse(shared);
      db.pecas      = s.pecas      || [];
      db.movimentos = s.movimentos || [];
    }
    // migração: se existia cond_v3 (sistema antigo), importa as peças
    if(!db.pecas.length){
      const legado = localStorage.getItem('cond_v3');
      if(legado){
        const l = JSON.parse(legado);
        if(l.pecas && l.pecas.length){
          db.pecas = l.pecas;
          db.movimentos = l.movimentos || [];
          // salva já no novo local
          localStorage.setItem(_sharedKey, JSON.stringify({pecas:db.pecas, movimentos:db.movimentos}));
        }
      }
    }
    // carrega dados da vendedora
    const userData = localStorage.getItem(_userKey);
    if(userData){
      const u = JSON.parse(userData);
      db.clientes      = u.clientes      || [];
      db.condicionais  = u.condicionais  || [];
    } else {
      // migração: importa clientes/condicionais do legado cond_v3 para esta vendedora (primeiro uso)
      const legado = localStorage.getItem('cond_v3');
      if(legado){
        const l = JSON.parse(legado);
        db.clientes     = l.clientes     || [];
        db.condicionais = l.condicionais || [];
      }
    }
  }catch(e){}
}

/* getDisponivel considera condicionais abertas de TODAS as vendedoras */
function _getAllOpenCondicionais(){
  // começa com as próprias
  let all = db.condicionais.filter(c=>c.status==='aberta');
  // adiciona das outras vendedoras
  try{
    const users = JSON.parse(localStorage.getItem('cond_users')||'[]');
    users.filter(u=>u.role==='vendedora'&&u.ativo&&u.id!==(_session?_session.id:'')).forEach(u=>{
      const raw = localStorage.getItem('cond_db_'+u.id);
      if(raw){
        const udb = JSON.parse(raw);
        (udb.condicionais||[]).filter(c=>c.status==='aberta').forEach(c=>all.push(c));
      }
    });
  }catch(e){}
  return all;
}

/* ═══════════════════════════════════════════
   NAV
═══════════════════════════════════════════ */
function go(id){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('on'));
  document.querySelectorAll('.nb').forEach(b=>b.classList.remove('on'));
  document.getElementById('s-'+id).classList.add('on');
  const map={dashboard:0,clientes:1,condicional:2,gerenciar:3,ia:4};
  if(map[id]!==undefined) document.querySelectorAll('.nb')[map[id]].classList.add('on');
  if(id==='dashboard')    renderDashboard();
  if(id==='clientes')     renderClientes();
  if(id==='condicional'){
    populateSelect('c-cliente'); setHoje();
    pecasCondicional=[]; renderPecasCondicional();
    // Foca leitor automaticamente
    setTimeout(()=>{ const el=document.getElementById('leitor-input'); if(el) el.focus(); }, 200);
  }
  if(id==='gerenciar')    renderGerenciar();
  if(id==='ia'){
    populateSelect('ia-cliente');
    document.getElementById('ia-area').style.display='none';
    document.getElementById('ia-empty').style.display='block';
    document.getElementById('ia-perfil').style.display='none';
  }
}

function tc(el){ el.classList.toggle('on'); }
function chips(parentId){ return [...document.querySelectorAll('#'+parentId+' .chip.on')].map(e=>e.textContent.trim()); }
// getInits → utils.js
function setHoje(){ document.getElementById('c-data').value=new Date().toISOString().split('T')[0]; }
// fmt → utils.js
function populateSelect(id, placeholder='Selecione'){
  const sel=document.getElementById(id); if(!sel)return;
  const cur=sel.value;
  sel.innerHTML=`<option value="">${placeholder}</option>`;
  db.clientes.forEach(c=>{ const o=document.createElement('option'); o.value=c.id; o.textContent=c.nome; if(c.id===cur)o.selected=true; sel.appendChild(o); });
}
function populateEntradaSelect(){ /* removido — estoque gerenciado pelo admin */ }

/* ═══════════════════════════════════════════
   MODAL
═══════════════════════════════════════════ */
function openModal(id){
  const el = document.getElementById(id);
  if(el) el.classList.add('show');
}
function closeModal(id){ const el=document.getElementById(id); if(el) el.classList.remove('show'); }
document.querySelectorAll('.modal-bg').forEach(m=>m.addEventListener('click',e=>{ if(e.target===m){ closeModal(m.id); } }));

/* ═══════════════════════════════════════════
   FOTO
═══════════════════════════════════════════ */
function setCapture(){} // removido
function onPhotoSelect(e){
  const file=e.target.files[0]; if(!file)return;
  const reader=new FileReader();
  reader.onload=ev=>{
    currentPhoto=ev.target.result;
    const pz=document.getElementById('pz');
    pz.innerHTML=`<img src="${currentPhoto}" alt="foto"><div class="photo-overlay"><svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg><span>Trocar</span></div>`;
    document.getElementById('btn-clear-photo').style.display='';
  };
  reader.readAsDataURL(file);
  e.target.value='';
}
function clearPhoto(){
  currentPhoto=null;
  document.getElementById('pz').innerHTML='<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg><span>Adicionar foto</span><div class="photo-overlay"><svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg><span>Trocar foto</span></div>';
  document.getElementById('btn-clear-photo').style.display='none';
}
/* ═══════════════════════════════════════════
   SCANNER — modal (cadastro de peça)
═══════════════════════════════════════════ */
/* ═══════════════════════════════════════════
   SCANNER — condicional
═══════════════════════════════════════════ */
function handleScannedCode(code){
  document.getElementById('scan-notfound').style.display='none';
  const peca=db.pecas.find(p=>p.barcode&&p.barcode===code);
  if(!peca){
    pendingBarcode=code;
    document.getElementById('scan-notfound-code').textContent=code;
    document.getElementById('scan-notfound').style.display='flex';
    // closeScanner removido
    return;
  }
  openAddPecaModal(peca);
  // closeScanner removido
}
function openAddPecaModal(peca){
  const disp=getDisponivel(peca);
  document.getElementById('map-title').textContent='Adicionar à condicional';
  document.getElementById('map-pid').value=peca.id;
  document.getElementById('map-qtd').value=1;
  document.getElementById('map-disp').textContent=`Disponível em estoque: ${disp} un.`;
  const prev=document.getElementById('map-preview');
  prev.innerHTML=`
    ${peca.foto?`<div style="width:64px;height:80px;border-radius:8px;overflow:hidden;flex-shrink:0;"><img src="${peca.foto}" style="width:100%;height:100%;object-fit:cover;"></div>`:`<div style="width:64px;height:80px;border-radius:8px;background:var(--surface2);flex-shrink:0;display:flex;align-items:center;justify-content:center;color:var(--text3);font-size:11px;">Sem foto</div>`}
    <div>
      <div style="font-size:15px;font-weight:500;">${peca.nome}</div>
      <div style="font-size:13px;color:var(--text2);margin-top:3px;">${[peca.cat,peca.tam,peca.cor].filter(Boolean).join(' · ')}</div>
      <div style="font-size:13px;margin-top:4px;font-weight:500;">${fmt(peca.preco)}</div>
      ${peca.barcode?`<div style="margin-top:4px;"><span class="bc-tag">${peca.barcode}</span></div>`:''}
    </div>`;
  document.getElementById('modal-add-peca').classList.add('show');
}

/* ═══════════════════════════════════════════
   LEITOR DE CÓDIGO DE BARRAS (USB/HID)
   O leitor físico funciona como teclado:
   digita o código e pressiona Enter.
   focarLeitor() → coloca o foco no campo.
   processarLeitor() → chamado pelo Enter.
═══════════════════════════════════════════ */
function focarLeitor(){
  const el = document.getElementById('leitor-input');
  if(!el) return;
  el.focus();
  el.select();
  // Feedback visual
  const status = document.getElementById('leitor-status');
  if(status){ status.textContent = '🟢 Aguardando leitura…'; }
}

function processarLeitor(){
  const el    = document.getElementById('leitor-input');
  if(!el) return;
  const code  = el.value.trim();
  el.value    = '';
  if(!code)   { el.focus(); return; }

  const status = document.getElementById('leitor-status');
  document.getElementById('scan-notfound').style.display = 'none';

  // Busca a peça pelo código
  const peca = db.pecas.find(p => p.barcode && p.barcode.trim() === code);
  if(!peca){
    document.getElementById('scan-notfound-code').textContent = code;
    document.getElementById('scan-notfound').style.display = 'block';
    if(status) status.textContent = '⚠️ Código não encontrado: ' + code;
    if(navigator.vibrate) navigator.vibrate([100, 50, 100]);
    el.focus();
    return;
  }

  if(status) status.textContent = '✓ ' + peca.nome;
  if(navigator.vibrate) navigator.vibrate(60);

  // Verifica disponibilidade
  const disp = getDisponivel(peca);
  if(disp <= 0){
    if(status) status.textContent = '⚠️ Sem estoque: ' + peca.nome;
    toast(`"${peca.nome}" sem estoque disponível.`, 'warn');
    el.focus();
    return;
  }

  // Adiciona diretamente à condicional (1 unidade por leitura)
  const existente = pecasCondicional.find(x => x.pecaId === peca.id);
  if(existente){
    if(existente.qtd + 1 > disp){
      toast(`Máximo disponível: ${disp} un. de "${peca.nome}"`, 'warn');
      el.focus();
      return;
    }
    existente.qtd += 1;
    toast(`+1 → "${peca.nome}" (${existente.qtd} total)`, 'ok', 1800);
  } else {
    pecasCondicional.push({ pecaId: peca.id, qtd: 1 });
    toast(`✓ "${peca.nome}" adicionada`, 'ok', 1800);
  }

  renderPecasCondicional();
  el.focus(); // Mantém foco para próxima leitura
}

/* Mantém compatibilidade — handleScannedCode ainda usado pelo catálogo */
function handleScannedCode(code){ processarLeitor(); }

function confirmarAddPeca(){
  const pid=document.getElementById('map-pid').value;
  const qtd=parseInt(document.getElementById('map-qtd').value)||1;
  const peca=db.pecas.find(p=>p.id===pid); if(!peca)return;
  const disp=getDisponivel(peca);
  if(qtd>disp){ alert(`Estoque insuficiente. Disponível: ${disp}.`); return; }
  const existe=pecasCondicional.find(x=>x.pecaId===pid);
  if(existe){ existe.qtd+=qtd; } else { pecasCondicional.push({pecaId:pid,qtd}); }
  closeModal('modal-add-peca'); renderPecasCondicional();
}

/* ═══════════════════════════════════════════
   ESTOQUE — PEÇAS
═══════════════════════════════════════════ */
function getDisponivel(peca){
  const emCond=_getAllOpenCondicionais()
    .reduce((a,c)=>{ const item=c.pecas&&c.pecas.find(x=>x.pecaId===peca.id); return a+(item?item.qtd:0); },0);
  return Math.max(0,(peca.qtd||0)-emCond);
}
/* ═══════════════════════════════════════════
   CLIENTES
═══════════════════════════════════════════ */
function salvarCliente(){
  const nome=document.getElementById('cl-nome').value.trim(); if(!nome){alert('Informe o nome.');return;}
  const estilos=chips('cl-estilos');
  const id=document.getElementById('cl-id').value||Date.now().toString();
  const c={id,nome,tel:document.getElementById('cl-tel').value,end:document.getElementById('cl-end')?document.getElementById('cl-end').value:'',tamanho:document.getElementById('cl-tam').value,modelagem:document.getElementById('cl-model').value,preco:document.getElementById('cl-preco').value,estilos,obs:document.getElementById('cl-obs').value};
  const idx=db.clientes.findIndex(x=>x.id===id);
  if(idx>=0) db.clientes[idx]=c; else db.clientes.push(c);
  save(); closeModal('modal-cliente'); renderClientes();
  ['cl-nome','cl-tel','cl-obs','cl-end'].forEach(i=>{ const el=document.getElementById(i); if(el) el.value=''; });
  ['cl-tam','cl-model','cl-preco'].forEach(i=>document.getElementById(i).value='');
  document.getElementById('cl-id').value='';
  document.querySelectorAll('#cl-estilos .chip').forEach(c=>c.classList.remove('on'));
}
function renderClientes(){
  const q=(document.getElementById('cliente-search').value||'').toLowerCase();
  const lista=db.clientes.filter(c=>!q||c.nome.toLowerCase().includes(q)||(c.tel&&c.tel.includes(q)));
  const el=document.getElementById('lista-clientes');
  if(!lista.length){el.innerHTML=`<div class="empty">Nenhuma cliente${q?' encontrada':' cadastrada'}.</div>`;return;}
  el.innerHTML=lista.map(c=>{
    const conds=db.condicionais.filter(x=>x.clienteId===c.id);
    const total=conds.reduce((a,x)=>a+(x.pecas?x.pecas.reduce((b,p)=>b+p.qtd,0):0),0);
    const comp=conds.reduce((a,x)=>a+(x.ficaram?x.ficaram.split('\n').filter(Boolean).length:0),0);
    const taxa=total>0?Math.round(comp/total*100)+'%':'—';
    return `<div class="row" onclick="verPerfil('${c.id}')">
      <div class="ava">${getInits(c.nome)}</div>
      <div class="row-info"><div class="row-name">${c.nome}</div><div class="row-sub">${[c.tamanho,c.modelagem,c.estilos&&c.estilos.length?c.estilos.slice(0,2).join(', '):null].filter(Boolean).join(' · ')}</div></div>
      <div style="text-align:right;flex-shrink:0;"><div style="font-size:13px;font-weight:500;">${taxa}</div><div style="font-size:12px;color:var(--text2);">${conds.length} cond.</div></div>
    </div>`;
  }).join('');
}
function verPerfil(id){
  const c=db.clientes.find(x=>x.id===id); if(!c)return;
  const conds=db.condicionais.filter(x=>x.clienteId===id);
  const totalPecas=conds.reduce((a,x)=>a+(x.pecas?x.pecas.reduce((b,p)=>b+p.qtd,0):0),0);
  const comp=conds.reduce((a,x)=>a+(x.ficaram?x.ficaram.split('\n').filter(Boolean).length:0),0);
  document.getElementById('perfil-nome').textContent=c.nome;
  let html=`<div class="card">
    <div style="display:flex;gap:14px;align-items:center;margin-bottom:16px;">
      <div class="ava ava-lg">${getInits(c.nome)}</div>
      <div><div style="font-size:18px;font-weight:500;">${c.nome}</div><div style="font-size:13px;color:var(--text2);">${c.tel||'Sem telefone'}</div></div>
      <button class="btn btn-sm" style="margin-left:auto;" onclick="abrirEditCliente('${c.id}')">Editar</button>
    </div>
    <table style="width:100%;font-size:13px;border-collapse:collapse;">
      <tr><td style="color:var(--text2);padding:5px 0;width:130px;">Tamanho</td><td style="font-weight:500;">${c.tamanho||'—'}</td></tr>
      <tr><td style="color:var(--text2);padding:5px 0;">Modelagem</td><td style="font-weight:500;">${c.modelagem||'—'}</td></tr>
      <tr><td style="color:var(--text2);padding:5px 0;">Faixa de preço</td><td style="font-weight:500;">${c.preco||'—'}</td></tr>
      <tr><td style="color:var(--text2);padding:5px 0;">Estilos</td><td>${(c.estilos||[]).map(e=>`<span class="badge bg-blue" style="margin:2px;">${e}</span>`).join('')||'—'}</td></tr>
      <tr><td style="color:var(--text2);padding:5px 0;">Taxa de compra</td><td><strong>${totalPecas>0?Math.round(comp/totalPecas*100)+'%':'—'}</strong><span style="font-size:12px;color:var(--text2);"> (${comp} de ${totalPecas} peças)</span></td></tr>
      ${c.obs?`<tr><td style="color:var(--text2);padding:5px 0;vertical-align:top;">Obs.</td><td>${c.obs}</td></tr>`:''}
    </table>
  </div>`;
  if(conds.length){
    html+=`<p class="sec-label" style="margin-top:4px;">Histórico</p><div class="card-flush" style="padding:0 16px;">`;
    html+=conds.slice().reverse().map(cd=>{
      const env=cd.pecas?cd.pecas.reduce((a,p)=>a+p.qtd,0):0;
      const compradas=cd.ficaram?cd.ficaram.split('\n').filter(Boolean).length:0;
      const sm={aberta:'Aberta',parcial:'Parcial',comprada:'Toda comprada',devolvida:'Devolvida'};
      const bm={aberta:'bg-amber',parcial:'bg-green',comprada:'bg-green',devolvida:'bg-red'};
      return `<div class="hist-item">
        <div><div style="font-size:12px;color:var(--text3);">${cd.data||''}</div>
        <div style="font-size:14px;font-weight:500;">${env} peça${env!==1?'s':''} enviadas</div>
        <div style="font-size:13px;color:var(--text2);">${compradas} compradas · ${env-compradas} devolvidas</div></div>
        <span class="badge ${bm[cd.status]||'bg-amber'}">${sm[cd.status]||cd.status}</span>
      </div>`;
    }).join('');
    html+='</div>';
  }
  html+=`<div style="display:flex;gap:8px;margin-top:16px;">
    <button class="btn btn-p" onclick="irIA('${id}')">Sugestão IA →</button>
    <button class="btn" onclick="go('clientes')">Voltar</button>
  </div>`;
  document.getElementById('perfil-body').innerHTML=html;
  go('perfil');
}
function abrirEditCliente(id){
  const c=db.clientes.find(x=>x.id===id); if(!c)return;
  document.getElementById('cl-id').value=c.id;
  document.getElementById('cl-nome').value=c.nome;
  document.getElementById('cl-tel').value=c.tel||'';
  const endEl=document.getElementById('cl-end'); if(endEl) endEl.value=c.end||'';
  document.getElementById('cl-tam').value=c.tamanho||'';
  document.getElementById('cl-model').value=c.modelagem||'';
  document.getElementById('cl-preco').value=c.preco||'';
  document.getElementById('cl-obs').value=c.obs||'';
  document.querySelectorAll('#cl-estilos .chip').forEach(chip=>{
    chip.classList.toggle('on',(c.estilos||[]).includes(chip.textContent.trim()));
  });
  openModal('modal-cliente');
}

/* ═══════════════════════════════════════════
   CONDICIONAL
═══════════════════════════════════════════ */
function onClienteChange(){
  const id=document.getElementById('c-cliente').value;
  const el=document.getElementById('c-mini');
  if(!id){el.style.display='none';return;}
  const c=db.clientes.find(x=>x.id===id); if(!c){el.style.display='none';return;}
  const conds=db.condicionais.filter(x=>x.clienteId===id);
  const total=conds.reduce((a,x)=>a+(x.pecas?x.pecas.reduce((b,p)=>b+p.qtd,0):0),0);
  const comp=conds.reduce((a,x)=>a+(x.ficaram?x.ficaram.split('\n').filter(Boolean).length:0),0);
  el.style.display='block';
  el.innerHTML=`<div style="background:var(--surface2);border-radius:var(--r);padding:10px 14px;font-size:13px;color:var(--text2);">
    ${[c.tamanho?'Tam. '+c.tamanho:null,c.modelagem,c.preco].filter(Boolean).join(' · ')} · Taxa: <strong style="color:var(--text);">${total>0?Math.round(comp/total*100)+'%':'sem histórico'}</strong>
    ${c.estilos&&c.estilos.length?'<br>Gosta de: '+c.estilos.join(', '):''}
  </div>`;
}
function onStatusChange(){
  const v=document.getElementById('c-status').value;
  document.getElementById('c-retorno').style.display=['parcial','comprada','devolvida'].includes(v)?'block':'none';
}
function renderPecasCondicional(){
  const el=document.getElementById('c-pecas-lista');
  if(!pecasCondicional.length){el.innerHTML='<p style="font-size:13px;color:var(--text3);margin-bottom:10px;">Nenhuma peça adicionada. Use "Escanear" ou adicione pelo catálogo.</p>';return;}
  el.innerHTML=pecasCondicional.map((item,i)=>{
    const p=db.pecas.find(x=>x.id===item.pecaId);
    if(!p)return'';
    return `<div class="peca-item">
      <div class="peca-thumb">${p.foto?`<img src="${p.foto}" alt="${p.nome}">`:`<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24" opacity=".4"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`}</div>
      <div class="peca-item-info">
        <div class="peca-item-name">${p.nome}${p.barcode?`<span class="bc-tag">${p.barcode}</span>`:''}</div>
        <div class="peca-item-sub">${[p.cat,p.tam,p.cor,p.preco?fmt(p.preco):null].filter(Boolean).join(' · ')} · Qtd: ${item.qtd}</div>
      </div>
      <button class="peca-rm" onclick="removerPecaCondicional(${i})">&#x2715;</button>
    </div>`;
  }).join('');
}
function removerPecaCondicional(idx){ pecasCondicional.splice(idx,1); renderPecasCondicional(); }

/* ── CATALOG PICKER ── */
let cpFilter = '';
let cpSel = {}; // { pecaId: qty }

function openCatalogoPicker(){
  if(!db.pecas.length){ alert('Nenhuma peça cadastrada no estoque ainda.'); return; }
  cpSel = {};
  // pre-seed with already added pieces
  pecasCondicional.forEach(item => { cpSel[item.pecaId] = item.qtd; });
  cpFilter = '';
  document.getElementById('cp-search').value = '';
  document.querySelectorAll('.cat-filter').forEach((f,i) => f.classList.toggle('on', i===0));
  renderCatalogoPicker();
  document.getElementById('modal-catalogo').classList.add('show');
}

function setCpFilter(val, el){
  cpFilter = val;
  document.querySelectorAll('.cat-filter').forEach(f => f.classList.remove('on'));
  el.classList.add('on');
  renderCatalogoPicker();
}

function renderCatalogoPicker(){
  const q = (document.getElementById('cp-search').value||'').toLowerCase();
  const pecas = db.pecas.filter(p => {
    if(cpFilter && p.cat !== cpFilter) return false;
    if(q && !p.nome.toLowerCase().includes(q) && !(p.barcode&&p.barcode.includes(q)) && !(p.cat&&p.cat.toLowerCase().includes(q)) && !(p.cor&&p.cor.toLowerCase().includes(q))) return false;
    return true;
  });

  const grid = document.getElementById('cp-grid');
  if(!pecas.length){ grid.innerHTML='<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--text3);font-size:14px;">Nenhuma peça encontrada</div>'; updateCpCount(); return; }

  grid.innerHTML = pecas.map(p => {
    const disp = getDisponivel(p);
    const sel = cpSel[p.id] || 0;
    const dispCls = disp === 0 ? 'zero' : disp <= p.min ? 'low' : 'ok';
    const dispTxt = disp === 0 ? 'Sem estoque' : `${disp} disp.`;
    return `<div class="cat-card${sel>0?' selected':''}${disp===0?' zero-stock':''}" id="cp-card-${p.id}" onclick="toggleCpCard('${p.id}')">
      <div class="cat-check">
        <svg width="12" height="12" fill="none" stroke="#fff" stroke-width="2.5" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>
      </div>
      ${p.foto
        ? `<img class="cat-img" src="${p.foto}" alt="${p.nome}" loading="lazy">`
        : `<div class="cat-img-ph"><svg width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.3" viewBox="0 0 24 24" opacity=".3"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg></div>`}
      <div class="cat-body">
        <div class="cat-name" title="${p.nome}">${p.nome}</div>
        <div class="cat-meta">${[p.tam, p.cor].filter(Boolean).join(' · ') || p.cat || '—'}</div>
        <div class="cat-disp ${dispCls}">${dispTxt}</div>
        ${sel > 0 ? `<div class="cat-qty-row" onclick="event.stopPropagation()">
          <button class="cat-qty-btn" onclick="cpChangeQty('${p.id}',-1)">−</button>
          <span class="cat-qty-val" id="cp-qty-${p.id}">${sel}</span>
          <button class="cat-qty-btn" onclick="cpChangeQty('${p.id}',+1)">+</button>
        </div>` : ''}
      </div>
    </div>`;
  }).join('');
  updateCpCount();
}

function toggleCpCard(pid){
  const p = db.pecas.find(x=>x.id===pid); if(!p) return;
  const disp = getDisponivel(p);
  if(disp === 0) return;
  if(cpSel[pid]){ delete cpSel[pid]; } else { cpSel[pid] = 1; }
  renderCatalogoPicker();
}

function cpChangeQty(pid, delta){
  const p = db.pecas.find(x=>x.id===pid); if(!p) return;
  const disp = getDisponivel(p);
  const cur = cpSel[pid] || 0;
  const nxt = Math.max(0, Math.min(disp, cur + delta));
  if(nxt === 0){ delete cpSel[pid]; } else { cpSel[pid] = nxt; }
  // update inline without full re-render for smoother feel
  const card = document.getElementById('cp-card-'+pid);
  if(card){
    card.classList.toggle('selected', !!cpSel[pid]);
    const qtyEl = document.getElementById('cp-qty-'+pid);
    if(qtyEl) qtyEl.textContent = cpSel[pid]||0;
    if(!cpSel[pid]) renderCatalogoPicker(); // remove qty row
  }
  updateCpCount();
}

function updateCpCount(){
  const n = Object.keys(cpSel).length;
  const total = Object.values(cpSel).reduce((a,v)=>a+v,0);
  document.getElementById('cp-count').textContent = n === 0 ? '0 peças selecionadas' : `${n} peça${n!==1?'s':''} · ${total} un. total`;
}

function confirmarCatalogo(){
  if(!Object.keys(cpSel).length){ alert('Selecione ao menos uma peça.'); return; }
  // merge selections: update existing, add new, keep non-catalog items untouched
  const novos = [];
  Object.entries(cpSel).forEach(([pid, qty]) => {
    const existing = pecasCondicional.find(x=>x.pecaId===pid);
    if(existing){ existing.qtd = qty; } else { novos.push({pecaId:pid, qtd:qty}); }
  });
  pecasCondicional.push(...novos);
  closeModal('modal-catalogo');
  renderPecasCondicional();
}
function salvarCondicional(){
  const clienteId=document.getElementById('c-cliente').value; if(!clienteId){alert('Selecione a cliente.');return;}
  if(!pecasCondicional.length){alert('Adicione pelo menos uma peça.');return;}
  const estilos=chips('c-estilos');
  const status=document.getElementById('c-status').value;
  const ficaram=document.getElementById('c-ficaram').value.trim();
  const cond={id:Date.now().toString(),clienteId,data:document.getElementById('c-data').value,criadoEm:new Date().toISOString(),pecas:pecasCondicional.map(x=>({...x})),estilos,status,ficaram,montagem:null,entregaStatus:null};
  db.condicionais.push(cond);
  // debitar estoque
  pecasCondicional.forEach(item=>{
    const p=db.pecas.find(x=>x.id===item.pecaId); if(!p)return;
    if(status==='aberta'||status==='parcial'){
      db.movimentos.push({id:Date.now().toString(),pecaId:item.pecaId,tipo:'saida',qtd:-item.qtd,data:cond.data,obs:`Condicional - ${db.clientes.find(c=>c.id===clienteId)?.nome||''}`});
    }
    if(status==='comprada'||status==='parcial'){
      // full sale: already debited via condicional out; mark as sold
    }
    if(status==='devolvida'){
      p.qtd=(p.qtd||0)+item.qtd; // volta ao estoque imediatamente
      db.movimentos.push({id:Date.now().toString(),pecaId:item.pecaId,tipo:'devolucao',qtd:item.qtd,data:cond.data,obs:`Devolução - ${db.clientes.find(c=>c.id===clienteId)?.nome||''}`});
    }
    if(status==='comprada'){
      p.qtd=Math.max(0,(p.qtd||0)-item.qtd);
      db.movimentos.push({id:Date.now().toString(),pecaId:item.pecaId,tipo:'venda',qtd:-item.qtd,data:cond.data,obs:`Venda - ${db.clientes.find(c=>c.id===clienteId)?.nome||''}`});
    }
  });
  save(); pecasCondicional=[]; renderPecasCondicional();
  ['c-ficaram'].forEach(i=>document.getElementById(i).value='');
  document.getElementById('c-status').value='aberta';
  document.getElementById('c-retorno').style.display='none';
  document.querySelectorAll('#c-estilos .chip').forEach(c=>c.classList.remove('on'));
  registrarAuditoria('condicional_criada');
  enviarNotificacao('montadora', 'pronta',
    '📦 Nova condicional para montar — ' + (db.clientes.find(c=>c.id===cid)?.nome || 'cliente'));
  toast('Condicional salva com sucesso! ✓');
  go('dashboard');
}

/* ═══════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════ */
function renderDashboard(){
  const abertas=db.condicionais.filter(c=>c.status==='aberta');
  const totalEnv=db.condicionais.reduce((a,c)=>a+(c.pecas?c.pecas.reduce((b,p)=>b+p.qtd,0):0),0);
  const totalComp=db.condicionais.reduce((a,c)=>a+(c.ficaram?c.ficaram.split('\n').filter(Boolean).length:0),0);
  const taxa=totalEnv>0?Math.round(totalComp/totalEnv*100):null;
  const abertas_count=db.condicionais.filter(c=>c.status==='aberta').length;

  document.getElementById('dash-metrics').innerHTML=`
    <div class="met"><div class="met-label">Minhas clientes</div><div class="met-value">${db.clientes.length}</div></div>
    <div class="met"><div class="met-label">Peças no catálogo</div><div class="met-value">${db.pecas.length}</div></div>
    <div class="met"><div class="met-label">Condicionais abertas</div><div class="met-value">${abertas_count}</div></div>
    <div class="met"><div class="met-label">Taxa de compra</div><div class="met-value">${taxa!==null?taxa+'%':'—'}</div></div>`;

  document.getElementById('dash-alerts').innerHTML='';

  // condicionais abertas
  const abEl=document.getElementById('dash-abertas');
  if(!abertas.length){abEl.innerHTML='<div class="empty">Nenhuma</div>';} else {
    abEl.innerHTML=abertas.slice(0,5).map(cd=>{
      const c=db.clientes.find(x=>x.id===cd.clienteId);
      const env=cd.pecas?cd.pecas.reduce((a,p)=>a+p.qtd,0):0;
      return `<div class="row" style="padding:10px 16px;" onclick="verPerfil('${cd.clienteId}')">
        <div class="ava" style="width:34px;height:34px;font-size:12px;">${c?getInits(c.nome):'?'}</div>
        <div class="row-info"><div class="row-name">${c?c.nome:'—'}</div><div class="row-sub">${cd.data||''} · ${env} peça${env!==1?'s':''}</div></div>
        <span class="badge bg-amber">Aberta</span>
      </div>`;
    }).join('')+`</div>`;
  }

  // estoque crítico
  const crEl=document.getElementById('dash-critico');
  if(!pecasBaixas.length){crEl.innerHTML='<div class="empty">Tudo ok</div>';} else {
    crEl.innerHTML=pecasBaixas.slice(0,5).map(p=>{
      const disp=getDisponivel(p);
      return `<div class="row" style="padding:10px 16px;cursor:default;">
        ${p.foto?`<div style="width:34px;height:34px;border-radius:6px;overflow:hidden;flex-shrink:0;"><img src="${p.foto}" style="width:100%;height:100%;object-fit:cover;"></div>`:
        `<div style="width:34px;height:34px;border-radius:6px;background:var(--surface3);flex-shrink:0;"></div>`}
        <div class="row-info"><div class="row-name">${p.nome}</div><div class="row-sub">${p.cat||''} ${p.tam||''}</div></div>
        <span class="badge ${disp===0?'bg-red':'bg-amber'}">${disp} disp.</span>
      </div>`;
    }).join('');
  }
}

/* ═══════════════════════════════════════════
   IA
═══════════════════════════════════════════ */
function irIA(id){ go('ia'); document.getElementById('ia-cliente').value=id; onIACliente(); }
function onIACliente(){
  const id=document.getElementById('ia-cliente').value;
  const aEl=document.getElementById('ia-area'); const eEl=document.getElementById('ia-empty'); const pEl=document.getElementById('ia-perfil');
  if(!id){aEl.style.display='none';eEl.style.display='block';pEl.style.display='none';return;}
  const c=db.clientes.find(x=>x.id===id); if(!c)return;
  pEl.style.display='block';
  pEl.innerHTML=[c.tamanho?'Tam. '+c.tamanho:null,c.modelagem,c.preco,c.estilos&&c.estilos.length?'Gosta de: '+c.estilos.join(', '):null].filter(Boolean).join(' · ');
  aEl.style.display='block'; eEl.style.display='none';
  const conds=db.condicionais.filter(x=>x.clienteId===id&&x.status!=='aberta');
  gerarIA(c,conds);
}
function gerarIA(cliente,conds){
  const prog=document.getElementById('ia-prog');
  const anEl=document.getElementById('ia-analise');
  const sugsEl=document.getElementById('ia-sugs');
  const stEl=document.getElementById('ia-st');
  anEl.innerHTML=''; sugsEl.innerHTML=''; prog.style.width='0%'; stEl.textContent='Analisando histórico…';
  setTimeout(()=>prog.style.width='35%',100);
  setTimeout(()=>prog.style.width='72%',700);

  const historico=conds.map((c,i)=>{
    const pecasDesc=c.pecas?c.pecas.map(item=>{ const p=db.pecas.find(x=>x.id===item.pecaId); return p?`${p.nome}${p.tam?' '+p.tam:''}${p.cat?' '+p.cat:''}`:'?'; }).join(', '):'não detalhado';
    const comp=c.ficaram?c.ficaram.split('\n').filter(Boolean):[];
    const sm={parcial:'comprou parcialmente',comprada:'comprou todas',devolvida:'devolveu tudo'};
    return `Cond.${i+1}(${c.data||'s/d'}): ${sm[c.status]||c.status}. Estilos:[${(c.estilos||[]).join(',')||'-'}]. Peças:[${pecasDesc}]. Comprou:[${comp.join(',')||'nenhuma'}].`;
  }).join('\n');

  // peças disponíveis no estoque
  const disponiveis=db.pecas.filter(p=>getDisponivel(p)>0).map(p=>`${p.nome}(${p.cat||'-'},${p.tam||'-'},${p.preco?'R$'+parseFloat(p.preco).toFixed(0):'-'},disp:${getDisponivel(p)})`).join('; ');

  const prompt=`Você é especialista em moda feminina para loja de roupas com venda sob condicional.

Perfil da cliente:
- Nome: ${cliente.nome}
- Tamanho: ${cliente.tamanho||'não informado'}
- Modelagem: ${cliente.modelagem||'não informada'}
- Faixa de preço: ${cliente.preco||'não informada'}
- Estilos favoritos: ${(cliente.estilos||[]).join(', ')||'não informado'}
- Obs: ${cliente.obs||'nenhuma'}

Histórico de condicionais:
${historico||'Nenhuma condicional anterior.'}

Peças disponíveis no estoque atual:
${disponiveis||'Nenhuma peça cadastrada.'}

Com base no perfil e histórico REAL de compras, selecione as 5 melhores peças DO ESTOQUE DISPONÍVEL acima para enviar na próxima condicional. Priorize peças que combinam com o perfil e estilos que ela já comprou.

Responda APENAS em JSON válido sem texto fora:
{"analise":"2-3 frases sobre perfil de compra","sugestoes":[{"nome":"nome exato da peça do estoque","motivo":"motivo baseado no histórico","confianca":88}]}`;

  fetch('https://api.anthropic.com/v1/messages',{
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({model:'claude-sonnet-4-20250514',max_tokens:1000,messages:[{role:'user',content:prompt}]})
  }).then(r=>r.json()).then(data=>{
    prog.style.width='100%'; setTimeout(()=>{prog.style.width='0%';stEl.textContent='Análise concluída';},600);
    const text=(data.content||[]).map(i=>i.text||'').join('');
    let json; try{json=JSON.parse(text.replace(/```json|```/g,'').trim());}catch(e){anEl.innerHTML='<p style="color:var(--text2);">Erro ao interpretar. Tente novamente.</p>';return;}
    anEl.innerHTML=`<p>${json.analise}</p>`;
    const rks=['rk1','rk2','rk3','rk3','rk3']; const rns=['1°','2°','3°','4°','5°'];
    sugsEl.innerHTML=(json.sugestoes||[]).map((s,i)=>{
      // tenta encontrar a peça no estoque para mostrar foto
      const p=db.pecas.find(x=>x.nome.toLowerCase().includes(s.nome.toLowerCase().split('(')[0].trim())||s.nome.toLowerCase().includes(x.nome.toLowerCase()));
      return `<div class="sug-card">
        ${p&&p.foto?`<div style="width:52px;height:64px;border-radius:8px;overflow:hidden;flex-shrink:0;"><img src="${p.foto}" style="width:100%;height:100%;object-fit:cover;"></div>`:''}
        <div class="sug-rank ${rks[i]||'rk3'}">${rns[i]}</div>
        <div class="sug-info">
          <div class="sug-name">${s.nome}</div>
          <div class="sug-why">${s.motivo}</div>
          <div class="conf-row"><div class="conf-track"><div class="conf-fill" style="width:${Math.min(100,s.confianca||0)}%"></div></div><span class="conf-pct">${s.confianca}%</span></div>
        </div>
      </div>`;
    }).join('');
  }).catch(()=>{ prog.style.width='0%'; stEl.textContent='Erro'; anEl.innerHTML='<p style="color:var(--text2);">Não foi possível conectar à IA.</p>'; });
}

/* ═══════════════════════════════════════════
   GERENCIAR CONDICIONAIS
═══════════════════════════════════════════ */
let gerCurrentTab = 'ativas';

function gerTab(tab, el){
  gerCurrentTab = tab;
  document.querySelectorAll('#ger-tabs .tab').forEach(t => t.classList.remove('on'));
  el.classList.add('on');
  renderGerenciar();
}

function renderGerenciar(){
  // métricas
  const total = db.condicionais.length;
  const ativas = db.condicionais.filter(c => c.status === 'aberta').length;
  const finalizadas = db.condicionais.filter(c => c.status !== 'aberta').length;
  const totalPecasEnv = db.condicionais.reduce((a,c) => a + (c.pecas ? c.pecas.reduce((b,p) => b+p.qtd, 0) : 0), 0);
  const totalVendidas = db.condicionais.reduce((a,c) => a + contarVendidas(c), 0);
  const taxaGeral = totalPecasEnv > 0 ? Math.round(totalVendidas / totalPecasEnv * 100) : null;

  document.getElementById('ger-metrics').innerHTML = `
    <div class="met"><div class="met-label">Total</div><div class="met-value">${total}</div></div>
    <div class="met${ativas ? ' warn' : ''}"><div class="met-label">Ativas</div><div class="met-value">${ativas}</div></div>
    <div class="met"><div class="met-label">Finalizadas</div><div class="met-value">${finalizadas}</div></div>
    <div class="met"><div class="met-label">Taxa de venda</div><div class="met-value">${taxaGeral !== null ? taxaGeral + '%' : '—'}</div></div>`;

  const q = (document.getElementById('ger-search').value || '').toLowerCase();

  let lista = db.condicionais.slice().reverse();
  if(gerCurrentTab === 'ativas')      lista = lista.filter(c => c.status === 'aberta');
  if(gerCurrentTab === 'finalizadas') lista = lista.filter(c => c.status !== 'aberta');
  if(q) lista = lista.filter(c => {
    const cl = db.clientes.find(x => x.id === c.clienteId);
    return (cl && cl.nome.toLowerCase().includes(q)) || (c.data && c.data.includes(q));
  });

  const el = document.getElementById('ger-lista');
  if(!lista.length){
    el.innerHTML = `<div class="empty">${gerCurrentTab === 'ativas' ? 'Nenhuma condicional ativa.' : 'Nenhuma condicional encontrada.'}</div>`;
    return;
  }
  el.innerHTML = lista.map(c => renderCondCard(c)).join('');
}

function contarVendidas(cond){
  // conta peças vendidas com base nos itens marcados
  if(cond.itensVendidos) return cond.itensVendidos.length;
  if(cond.status === 'comprada') return cond.pecas ? cond.pecas.reduce((a,p) => a+p.qtd, 0) : 0;
  if(cond.ficaram) return cond.ficaram.split('\n').filter(Boolean).length;
  return 0;
}

function renderCondCard(c){
  const cl = db.clientes.find(x => x.id === c.clienteId);
  const env = c.pecas ? c.pecas.reduce((a,p) => a+p.qtd, 0) : 0;
  const vendidas = contarVendidas(c);
  const devolvidas = env - vendidas;
  const sm = {aberta:'Aberta', parcial:'Parcial', comprada:'Comprada', devolvida:'Devolvida'};
  const bm = {aberta:'bg-amber', parcial:'bg-green', comprada:'bg-green', devolvida:'bg-red'};
  const taxa = env > 0 ? Math.round(vendidas/env*100) : 0;

  // miniaturas das peças (máx 6)
  const thumbs = (c.pecas || []).slice(0,6).map(item => {
    const p = db.pecas.find(x => x.id === item.pecaId);
    const isVendida = c.itensVendidos ? c.itensVendidos.includes(item.pecaId) :
                      (c.status === 'comprada' ? true : false);
    return `<div class="cond-peca-thumb ${c.status !== 'aberta' ? (isVendida ? 'vendida' : 'devolvida') : ''}">
      ${p && p.foto ? `<img src="${p.foto}" alt="${p ? p.nome : ''}">` :
        `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.3" viewBox="0 0 24 24" opacity=".3"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`}
    </div>`;
  }).join('');
  const extra = (c.pecas||[]).length > 6 ? `<div style="font-size:11px;color:var(--text3);align-self:center;">+${(c.pecas||[]).length-6}</div>` : '';

  return `<div class="cond-card" onclick="verDetalhe('${c.id}')">
    <div class="cond-card-head">
      <div class="ava" style="width:36px;height:36px;font-size:12px;">${cl ? getInits(cl.nome) : '?'}</div>
      <div style="flex:1;min-width:0;">
        <div style="font-size:15px;font-weight:500;">${cl ? cl.nome : '—'}</div>
        <div style="font-size:12px;color:var(--text2);">${c.data || 'Sem data'}</div>
      </div>
      <span class="badge ${bm[c.status] || 'bg-gray'}">${sm[c.status] || c.status}</span>
    </div>
    <div class="cond-card-body">
      <div class="cond-stat"><div class="cond-stat-label">Enviadas</div><div class="cond-stat-val">${env}</div></div>
      <div class="cond-stat"><div class="cond-stat-label">Vendidas</div><div class="cond-stat-val" style="color:var(--green-text);">${vendidas}</div></div>
      <div class="cond-stat"><div class="cond-stat-label">Devolvidas</div><div class="cond-stat-val" style="color:var(--text2);">${devolvidas}</div></div>
      <div class="cond-stat"><div class="cond-stat-label">Conversão</div><div class="cond-stat-val">${env > 0 ? taxa+'%' : '—'}</div></div>
    </div>
    ${c.pecas && c.pecas.length ? `<div style="padding:10px 18px 14px;border-top:0.5px solid var(--border);display:flex;gap:5px;flex-wrap:wrap;align-items:center;">${thumbs}${extra}</div>` : ''}
  </div>`;
}

function verDetalhe(id){
  const c = db.condicionais.find(x => x.id === id); if(!c) return;
  const cl = db.clientes.find(x => x.id === c.clienteId);
  const env = c.pecas ? c.pecas.reduce((a,p) => a+p.qtd, 0) : 0;
  const vendidas = contarVendidas(c);
  const sm = {aberta:'Aberta', parcial:'Parcial', comprada:'Comprada', devolvida:'Devolvida'};
  const bm = {aberta:'bg-amber', parcial:'bg-green', comprada:'bg-green', devolvida:'bg-red'};

  let html = `
  <!-- cabeçalho -->
  <div class="card" style="margin-bottom:12px;">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
      <div class="ava ava-lg">${cl ? getInits(cl.nome) : '?'}</div>
      <div style="flex:1;">
        <div style="font-size:17px;font-weight:500;">${cl ? cl.nome : '—'}</div>
        <div style="font-size:13px;color:var(--text2);">Enviada em ${c.data || 'data não informada'}</div>
      </div>
      <span class="badge ${bm[c.status] || 'bg-gray'}" style="font-size:13px;padding:5px 12px;">${sm[c.status] || c.status}</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;">
      <div class="met" style="padding:10px 12px;"><div class="met-label">Enviadas</div><div class="met-value" style="font-size:20px;">${env}</div></div>
      <div class="met" style="padding:10px 12px;"><div class="met-label">Vendidas</div><div class="met-value" style="font-size:20px;color:var(--green-text);">${vendidas}</div></div>
      <div class="met" style="padding:10px 12px;"><div class="met-label">Devolvidas</div><div class="met-value" style="font-size:20px;color:var(--text2);">${env-vendidas}</div></div>
      <div class="met" style="padding:10px 12px;"><div class="met-label">Conversão</div><div class="met-value" style="font-size:20px;">${env > 0 ? Math.round(vendidas/env*100)+'%' : '—'}</div></div>
    </div>
    ${c.estilos && c.estilos.length ? `<div style="margin-top:12px;font-size:13px;color:var(--text2);">Estilos: ${c.estilos.map(e=>`<span class="badge bg-blue" style="margin:2px;">${e}</span>`).join('')}</div>` : ''}
  </div>

  <!-- lista de peças com status -->
  <div class="det-section">
    <div class="det-section-title">
      <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
      Itens da condicional
    </div>
    <div class="card-flush" style="padding:0 16px;">`;

  (c.pecas || []).forEach(item => {
    const p = db.pecas.find(x => x.id === item.pecaId);
    const isVendida = c.itensVendidos ? c.itensVendidos.includes(item.pecaId) :
                      (c.status === 'comprada') ? true :
                      (c.status === 'devolvida') ? false :
                      (c.ficaram && p && c.ficaram.toLowerCase().includes(p.nome.toLowerCase().substring(0,6)));
    const statusLabel = c.status === 'aberta' ? 'Em condicional' : (isVendida ? 'Vendida' : 'Devolvida');
    const dotCls = c.status === 'aberta' ? 'dot-amber' : (isVendida ? 'dot-green' : 'dot-gray');
    const pNome = p ? p.nome : 'Peça removida';
    html += `<div class="item-row">
      <div class="cond-peca-thumb" style="width:40px;height:50px;border-radius:6px;">
        ${p && p.foto ? `<img src="${p.foto}" alt="${pNome}">` : `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" viewBox="0 0 24 24" opacity=".3"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`}
      </div>
      <div class="item-row-info">
        <div class="item-row-name">${pNome}</div>
        <div class="item-row-sub">${p ? [p.cat, p.tam, p.cor, p.preco ? fmt(p.preco) : null].filter(Boolean).join(' · ') : '—'} · Qtd: ${item.qtd}</div>
      </div>
      <div class="item-status">
        <div class="status-dot ${dotCls}"></div>
        <span style="font-size:13px;color:var(--text2);">${statusLabel}</span>
      </div>
    </div>`;
  });

  html += `</div></div>`;

  // ações
  if(c.status === 'aberta'){
    html += `<div style="display:flex;gap:8px;margin-top:4px;">
      <button class="btn btn-p" onclick="abrirEdicaoCond('${c.id}')">Registrar retorno</button>
      <button class="btn btn-sm" onclick="verPerfil('${c.clienteId}')">Ver cliente</button>
    </div>`;
  } else {
    html += `<div style="display:flex;gap:8px;margin-top:4px;">
      <button class="btn btn-sm" onclick="abrirEdicaoCond('${c.id}')">Editar status</button>
      <button class="btn btn-sm" onclick="verPerfil('${c.clienteId}')">Ver cliente</button>
    </div>`;
  }

  document.getElementById('detalhe-body').innerHTML = html;
  // save current for back navigation
  window._detalheCond = id;

  document.querySelectorAll('.screen').forEach(s => s.classList.remove('on'));
  document.querySelectorAll('.nb').forEach(b => b.classList.remove('on'));
  document.getElementById('s-detalhe-cond').classList.add('on');
  document.querySelectorAll('.nb')[4].classList.add('on'); // Condicionais tab
}

function abrirEdicaoCond(id){
  const c = db.condicionais.find(x => x.id === id); if(!c) return;
  const cl = db.clientes.find(x => x.id === c.clienteId);
  const env = c.pecas ? c.pecas.reduce((a,p) => a+p.qtd, 0) : 0;

  document.getElementById('ec-id').value = id;
  document.getElementById('ec-status').value = c.status;
  document.getElementById('ec-obs').value = '';

  // info header
  document.getElementById('ec-info').innerHTML =
    `<strong>${cl ? cl.nome : '—'}</strong> · ${c.data || 'sem data'} · ${env} peça${env!==1?'s':''} enviadas`;

  // build checkbox list of items
  const listEl = document.getElementById('ec-pecas-list');
  listEl.innerHTML = (c.pecas || []).map(item => {
    const p = db.pecas.find(x => x.id === item.pecaId);
    const isVendida = c.itensVendidos ? c.itensVendidos.includes(item.pecaId) :
                      (c.status === 'comprada') ? true : false;
    return `<div class="ec-peca-row" id="ecrow-${item.pecaId}">
      <div class="ec-check${isVendida ? ' on' : ''}" id="ecck-${item.pecaId}" onclick="toggleEcCheck('${item.pecaId}')">
        ${isVendida ? `<svg width="10" height="10" fill="none" stroke="#fff" stroke-width="3" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>` : ''}
      </div>
      <div class="ec-peca-thumb">
        ${p && p.foto ? `<img src="${p.foto}" alt="${p ? p.nome : ''}">` : `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.3" viewBox="0 0 24 24" opacity=".3"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`}
      </div>
      <div style="flex:1;min-width:0;">
        <div style="font-size:14px;font-weight:500;">${p ? p.nome : 'Peça removida'}</div>
        <div style="font-size:12px;color:var(--text2);">${p ? [p.cat,p.tam,p.preco?fmt(p.preco):null].filter(Boolean).join(' · ') : ''}</div>
      </div>
      <span style="font-size:12px;color:var(--text2);">Qtd: ${item.qtd}</span>
    </div>`;
  }).join('');

  onEcStatusChange();
  document.getElementById('modal-editar-cond').classList.add('show');
}

function toggleEcCheck(pid){
  const el = document.getElementById('ecck-'+pid); if(!el) return;
  const on = el.classList.toggle('on');
  el.innerHTML = on ? `<svg width="10" height="10" fill="none" stroke="#fff" stroke-width="3" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>` : '';
}

function onEcStatusChange(){
  const v = document.getElementById('ec-status').value;
  const area = document.getElementById('ec-pecas-area');
  area.style.display = ['parcial','comprada','devolvida'].includes(v) ? 'block' : 'none';
  // if comprada: check all; if devolvida: uncheck all
  if(v === 'comprada') document.querySelectorAll('#ec-pecas-list .ec-check').forEach(el => {
    el.classList.add('on'); el.innerHTML = `<svg width="10" height="10" fill="none" stroke="#fff" stroke-width="3" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>`;
  });
  if(v === 'devolvida') document.querySelectorAll('#ec-pecas-list .ec-check').forEach(el => {
    el.classList.remove('on'); el.innerHTML = '';
  });
}

function salvarEdicaoCond(){
  const id = document.getElementById('ec-id').value;
  const c = db.condicionais.find(x => x.id === id); if(!c) return;
  const novoStatus = document.getElementById('ec-status').value;
  const oldStatus = c.status;
  const cl = db.clientes.find(x => x.id === c.clienteId);
  const nomeCliente = cl ? cl.nome : '';

  // collect checked items
  const itensVendidos = [];
  document.querySelectorAll('#ec-pecas-list .ec-check.on').forEach(el => {
    const pid = el.id.replace('ecck-','');
    itensVendidos.push(pid);
  });

  c.status = novoStatus;
  c.itensVendidos = itensVendidos;
  c.ficaram = itensVendidos.map(pid => { const p = db.pecas.find(x=>x.id===pid); return p?p.nome:''; }).filter(Boolean).join('\n');

  // adjust stock based on transition
  (c.pecas || []).forEach(item => {
    const p = db.pecas.find(x => x.id === item.pecaId); if(!p) return;
    const eraVendida = false; // always recalculate from fresh
    const ficouVendida = itensVendidos.includes(item.pecaId);
    const ficouDevolvida = !ficouVendida;

    if(oldStatus === 'aberta'){
      // peça estava saída, agora finaliza
      if(ficouDevolvida){
        p.qtd = (p.qtd||0) + item.qtd;
        db.movimentos.push({id:Date.now().toString()+item.pecaId, pecaId:item.pecaId, tipo:'devolucao', qtd:item.qtd, data:new Date().toISOString().split('T')[0], obs:`Devolução — ${nomeCliente}`});
      } else {
        // vendida: já estava debitada na saída, só registra venda
        db.movimentos.push({id:Date.now().toString()+item.pecaId, pecaId:item.pecaId, tipo:'venda', qtd:-item.qtd, data:new Date().toISOString().split('T')[0], obs:`Venda — ${nomeCliente}`});
      }
    }
  });

  if(document.getElementById('ec-obs').value.trim()){
    c.obs = document.getElementById('ec-obs').value.trim();
  }

  save();
  closeModal('modal-editar-cond');
  renderGerenciar();
  renderDashboard();
  // refresh detalhe if open
  if(window._detalheCond === id) verDetalhe(id);
}

/* ═══════════════════════════════════════════
   INIT
═══════════════════════════════════════════ */
load(); renderDashboard();
// Set user info on load
if (_session) {
  const inits = _session.nome.split(' ').filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');
  const avaEl = document.getElementById('app-ava');
  const nomeEl = document.getElementById('app-nome');
  if (avaEl) avaEl.textContent = inits;
  if (nomeEl) nomeEl.textContent = _session.nome;
}

// Notificações
initNotifBadge('vendedora', 'notif-badge');

function closeScanner(){} // stub — câmera removida
