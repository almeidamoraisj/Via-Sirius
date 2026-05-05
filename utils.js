/* ═══════════════════════════════════════════════════════
   ViaSirius — utils.js  (biblioteca compartilhada)
   Centraliza tudo que antes estava duplicado em 4+ arquivos:
   • Autenticação / sessão
   • Acesso ao localStorage
   • Notificações entre perfis
   • Backup e restauração completa
   • Utilitários de formatação
   • Auditoria de ações
═══════════════════════════════════════════════════════ */

/* ── USUÁRIOS PADRÃO ── */
const USERS_DEFAULT = [
  { id: 'admin',  user: 'admin',      pass: 'admin123', nome: 'Dono da Loja',      role: 'admin',      ativo: true },
  { id: 'v1',     user: 'ana',        pass: 'vend123',  nome: 'Ana Paula',          role: 'vendedora',  ativo: true },
  { id: 'v2',     user: 'beatriz',    pass: 'vend123',  nome: 'Beatriz Santos',     role: 'vendedora',  ativo: true },
  { id: 'v3',     user: 'carla',      pass: 'vend123',  nome: 'Carla Mendes',       role: 'vendedora',  ativo: true },
  { id: 'v4',     user: 'diana',      pass: 'vend123',  nome: 'Diana Rocha',        role: 'vendedora',  ativo: true },
  { id: 'v5',     user: 'elaine',     pass: 'vend123',  nome: 'Elaine Costa',       role: 'vendedora',  ativo: true },
  { id: 'v6',     user: 'fernanda',   pass: 'vend123',  nome: 'Fernanda Lima',      role: 'vendedora',  ativo: true },
  { id: 'm1',     user: 'montadora1', pass: 'mont123',  nome: 'Maria José',         role: 'montadora',  ativo: true },
  { id: 'm2',     user: 'montadora2', pass: 'mont123',  nome: 'Rosa Alves',         role: 'montadora',  ativo: true },
  { id: 'm3',     user: 'montadora3', pass: 'mont123',  nome: 'Joana Ferreira',     role: 'montadora',  ativo: true },
  { id: 'fin1',   user: 'financeiro', pass: 'fin123',   nome: 'Carlos Lima',        role: 'financeiro', ativo: true },
  { id: 'ent1',   user: 'entregador', pass: 'entr123',  nome: 'Paulo Entrega',      role: 'entregador', ativo: true },
];

/* ── CHAVES DO LOCALSTORAGE ── */
const KEYS = {
  users:    'cond_users',
  shared:   'cond_shared',
  notifs:   'cond_notifs',
  audit:    'cond_audit',
  userDb:   uid => 'cond_db_' + uid,
};

/* ── USUÁRIOS ── */
function getUsers() {
  const saved = localStorage.getItem(KEYS.users);
  if (saved) return JSON.parse(saved);
  localStorage.setItem(KEYS.users, JSON.stringify(USERS_DEFAULT));
  return JSON.parse(JSON.stringify(USERS_DEFAULT));
}
function saveUsers(users) {
  localStorage.setItem(KEYS.users, JSON.stringify(users));
}

/* ── BANCO COMPARTILHADO (peças + movimentos) ── */
function getSharedDb() {
  const raw = localStorage.getItem(KEYS.shared);
  return raw ? JSON.parse(raw) : { pecas: [], movimentos: [] };
}
function saveSharedDb(shared) {
  localStorage.setItem(KEYS.shared, JSON.stringify(shared));
}

/* ── BANCO POR VENDEDORA (clientes + condicionais) ── */
function getUserDb(uid) {
  const shared = getSharedDb();
  const raw    = localStorage.getItem(KEYS.userDb(uid));
  const user   = raw ? JSON.parse(raw) : { clientes: [], condicionais: [] };
  return {
    pecas:        shared.pecas        || [],
    movimentos:   shared.movimentos   || [],
    clientes:     user.clientes       || [],
    condicionais: user.condicionais   || [],
  };
}
function saveUserDb(uid, db) {
  // Clientes e condicionais por vendedora
  localStorage.setItem(KEYS.userDb(uid), JSON.stringify({
    clientes:     db.clientes,
    condicionais: db.condicionais,
  }));
  // Peças e movimentos são compartilhados
  if (db.pecas !== undefined) {
    const shared = getSharedDb();
    shared.pecas      = db.pecas;
    shared.movimentos = db.movimentos || shared.movimentos;
    saveSharedDb(shared);
  }
}

/* ── FORMATAÇÃO ── */
function fmt(n)       { return isNaN(n) ? '—' : 'R$' + parseFloat(n).toFixed(2).replace('.', ','); }
function getInits(n)  { return n.split(' ').filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join(''); }
function hoje()       { return new Date().toISOString().split('T')[0]; }
function agora()      { return new Date().toISOString(); }
function fmtData(d)   { if (!d) return '—'; const [y,m,dd] = d.split('-'); return `${dd}/${m}/${y}`; }
function fmtDataHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
}

function roleLabel(r) {
  return { vendedora:'Vendedora', montadora:'Montadora', financeiro:'Financeiro', entregador:'Entregador', admin:'Admin' }[r] || r;
}
function roleBadge(r) {
  return { vendedora:'bg-green', montadora:'bg-purple', financeiro:'bg-amber', entregador:'bg-blue', admin:'bg-amber' }[r] || 'bg-gray';
}
function statusLabel(s) {
  return { aberta:'Aberta', comprada:'Comprada', parcial:'Parcial', devolvida:'Devolvida' }[s] || s;
}
function statusBadge(s) {
  return { aberta:'bg-amber', comprada:'bg-green', parcial:'bg-blue', devolvida:'bg-gray' }[s] || 'bg-gray';
}

/* ── HELPERS ── */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/* ── AUDITORIA ── */
// Registra todas as ações importantes para o admin ver
function registrarAuditoria(acao, detalhes = {}) {
  try {
    const sess = _getSession();
    const audit = JSON.parse(localStorage.getItem(KEYS.audit) || '[]');
    audit.unshift({
      id:      uid(),
      ts:      agora(),
      user:    sess ? sess.nome : '?',
      userId:  sess ? sess.id   : '?',
      role:    sess ? sess.role : '?',
      acao,
      detalhes,
    });
    // Mantém no máximo 500 entradas
    if (audit.length > 500) audit.splice(500);
    localStorage.setItem(KEYS.audit, JSON.stringify(audit));
  } catch (e) {}
}
function getAudit() {
  return JSON.parse(localStorage.getItem(KEYS.audit) || '[]');
}

/* ── NOTIFICAÇÕES ── */
/*
  Estrutura de uma notificação:
  { id, ts, de, deNome, para (role ou userId), tipo, msg, condId?, vendId?, lida }
*/
function enviarNotificacao(para, tipo, msg, extra = {}) {
  try {
    const sess = _getSession();
    const notifs = JSON.parse(localStorage.getItem(KEYS.notifs) || '[]');
    notifs.unshift({
      id:      uid(),
      ts:      agora(),
      de:      sess ? sess.id   : 'sistema',
      deNome:  sess ? sess.nome : 'Sistema',
      para,   // role (ex: 'entregador') ou userId específico
      tipo,   // 'pronta', 'urgente', 'info', etc.
      msg,
      lida:   false,
      ...extra,
    });
    // Máximo 200 notificações
    if (notifs.length > 200) notifs.splice(200);
    localStorage.setItem(KEYS.notifs, JSON.stringify(notifs));
  } catch (e) {}
}
function getNotificacoes(para) {
  // para = role ou userId específico
  const notifs = JSON.parse(localStorage.getItem(KEYS.notifs) || '[]');
  const sess   = _getSession();
  return notifs.filter(n =>
    n.para === para ||
    (sess && n.para === sess.id) ||
    (sess && n.para === sess.role)
  );
}
function marcarLida(id) {
  const notifs = JSON.parse(localStorage.getItem(KEYS.notifs) || '[]');
  const n = notifs.find(x => x.id === id);
  if (n) n.lida = true;
  localStorage.setItem(KEYS.notifs, JSON.stringify(notifs));
}
function marcarTodasLidas(para) {
  const notifs = JSON.parse(localStorage.getItem(KEYS.notifs) || '[]');
  const sess   = _getSession();
  notifs.forEach(n => {
    if (n.para === para || (sess && (n.para === sess.id || n.para === sess.role))) n.lida = true;
  });
  localStorage.setItem(KEYS.notifs, JSON.stringify(notifs));
}
function contarNaoLidas(para) {
  return getNotificacoes(para).filter(n => !n.lida).length;
}

/* ── SESSÃO (helper interno) ── */
function _getSession() {
  try { return JSON.parse(sessionStorage.getItem('cond_session') || 'null'); } catch(e){ return null; }
}

/* ── BACKUP COMPLETO ── */
function gerarBackup() {
  const backup = {
    versao:    '2.0',
    geradoEm:  agora(),
    geradoPor: _getSession() ? _getSession().nome : '—',
    dados: {
      users:   getUsers(),
      shared:  getSharedDb(),
      audit:   getAudit(),
      notifs:  JSON.parse(localStorage.getItem(KEYS.notifs) || '[]'),
      vendedoras: {},
    },
  };
  // Exporta dados de cada vendedora
  getUsers().filter(u => u.role === 'vendedora').forEach(u => {
    const raw = localStorage.getItem(KEYS.userDb(u.id));
    if (raw) backup.dados.vendedoras[u.id] = JSON.parse(raw);
  });
  return backup;
}

function downloadBackup() {
  const backup  = gerarBackup();
  const json    = JSON.stringify(backup, null, 2);
  const blob    = new Blob([json], { type: 'application/json' });
  const url     = URL.createObjectURL(blob);
  const a       = document.createElement('a');
  const data    = new Date().toISOString().split('T')[0];
  a.href        = url;
  a.download    = `viasirius-backup-${data}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  registrarAuditoria('backup_gerado');
  return backup;
}

function restaurarBackup(jsonStr) {
  try {
    const backup = JSON.parse(jsonStr);
    if (!backup.dados || !backup.dados.users) throw new Error('Arquivo inválido');

    const { users, shared, audit, notifs, vendedoras } = backup.dados;

    localStorage.setItem(KEYS.users,  JSON.stringify(users));
    localStorage.setItem(KEYS.shared, JSON.stringify(shared));
    if (audit)  localStorage.setItem(KEYS.audit,  JSON.stringify(audit));
    if (notifs) localStorage.setItem(KEYS.notifs, JSON.stringify(notifs));

    Object.entries(vendedoras || {}).forEach(([id, data]) => {
      localStorage.setItem(KEYS.userDb(id), JSON.stringify(data));
    });

    registrarAuditoria('backup_restaurado', { versao: backup.versao, geradoEm: backup.geradoEm });
    return { ok: true, msg: `Backup restaurado com sucesso! (gerado em ${fmtDataHora(backup.geradoEm)})` };
  } catch (e) {
    return { ok: false, msg: 'Erro ao restaurar: ' + e.message };
  }
}

/* ── ESTATÍSTICAS GERAIS (para admin) ── */
function getEstatisticasGerais() {
  const vendedoras = getUsers().filter(u => u.role === 'vendedora' && u.ativo);
  let totalAbertas = 0, totalHoje = 0, totalVendas = 0, totalClientes = 0, totalConds = 0;
  const porVend = [];
  const hojeStr = hoje();

  vendedoras.forEach(v => {
    const db       = getUserDb(v.id);
    const abertas  = db.condicionais.filter(c => c.status === 'aberta').length;
    const hojeN    = db.condicionais.filter(c => c.data === hojeStr).length;
    const vendas   = db.condicionais.filter(c => c.status === 'comprada' || c.status === 'parcial').length;
    const taxa     = db.condicionais.length ? Math.round(vendas / db.condicionais.length * 100) : 0;
    totalAbertas  += abertas;
    totalHoje     += hojeN;
    totalVendas   += vendas;
    totalClientes += db.clientes.length;
    totalConds    += db.condicionais.length;
    porVend.push({ id: v.id, nome: v.nome, abertas, hoje: hojeN, vendas, total: db.condicionais.length, clientes: db.clientes.length, taxa });
  });

  return { totalAbertas, totalHoje, totalVendas, totalClientes, totalConds, porVend };
}

/* ── WIDGET DE NOTIFICAÇÕES (injeta badge no topbar) ── */
function initNotifBadge(role, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  function render() {
    const naoLidas = contarNaoLidas(role);
    container.innerHTML = `
      <div style="position:relative;cursor:pointer;" onclick="abrirPainelNotifs('${role}')" title="Notificações">
        <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
          <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
        </svg>
        ${naoLidas > 0 ? `<span style="position:absolute;top:-4px;right:-4px;background:#E24B4A;color:#fff;border-radius:50%;width:16px;height:16px;font-size:10px;font-weight:600;display:flex;align-items:center;justify-content:center;">${naoLidas > 9 ? '9+' : naoLidas}</span>` : ''}
      </div>
    `;
  }
  render();
  setInterval(render, 10000); // atualiza a cada 10s
  return render;
}

/* ── PAINEL DE NOTIFICAÇÕES (modal flutuante) ── */
function abrirPainelNotifs(role) {
  // Remove painel existente se houver
  const existing = document.getElementById('notif-painel');
  if (existing) { existing.remove(); return; }

  const sess    = _getSession();
  const notifs  = getNotificacoes(role);
  marcarTodasLidas(role);
  // Atualiza badge após marcar como lidas
  setTimeout(() => {
    const badge = document.querySelector('[onclick*="abrirPainelNotifs"] span');
    if (badge) badge.remove();
  }, 100);

  const painel = document.createElement('div');
  painel.id = 'notif-painel';
  painel.style.cssText = `
    position:fixed;top:58px;right:16px;width:340px;max-height:440px;
    background:var(--surface,#fff);border:0.5px solid rgba(0,0,0,0.16);
    border-radius:14px;box-shadow:0 8px 32px rgba(0,0,0,0.12);
    z-index:999;overflow:hidden;display:flex;flex-direction:column;
    font-family:'DM Sans',sans-serif;
  `;

  const tipoIcon = { pronta:'📦', urgente:'🚨', info:'ℹ️', recolha:'🔁', entregue:'✅' };

  painel.innerHTML = `
    <div style="padding:14px 16px 10px;display:flex;justify-content:space-between;align-items:center;border-bottom:0.5px solid rgba(0,0,0,0.09);">
      <span style="font-size:14px;font-weight:500;">Notificações</span>
      <button onclick="document.getElementById('notif-painel').remove()" style="background:none;border:none;cursor:pointer;font-size:20px;color:#A8A79F;line-height:1;">×</button>
    </div>
    <div style="overflow-y:auto;flex:1;">
      ${notifs.length === 0
        ? `<div style="text-align:center;padding:2rem;color:#A8A79F;font-size:14px;">Nenhuma notificação</div>`
        : notifs.slice(0, 30).map(n => `
          <div style="padding:11px 16px;border-bottom:0.5px solid rgba(0,0,0,0.07);${!n.lida ? 'background:rgba(26,140,101,0.04);' : ''}">
            <div style="display:flex;align-items:flex-start;gap:10px;">
              <span style="font-size:16px;margin-top:1px;">${tipoIcon[n.tipo] || '📣'}</span>
              <div style="flex:1;min-width:0;">
                <div style="font-size:13px;font-weight:${n.lida ? '400' : '500'};line-height:1.4;">${n.msg}</div>
                <div style="font-size:11px;color:#A8A79F;margin-top:3px;">${n.deNome} · ${fmtDataHora(n.ts)}</div>
              </div>
            </div>
          </div>
        `).join('')
      }
    </div>
  `;

  document.body.appendChild(painel);
  // Fecha ao clicar fora
  setTimeout(() => {
    document.addEventListener('click', function handler(e) {
      if (!painel.contains(e.target)) { painel.remove(); document.removeEventListener('click', handler); }
    });
  }, 100);
}

/* ── TOAST (feedback visual rápido) ── */
function toast(msg, tipo = 'ok', duracao = 3000) {
  const cores = { ok: '#1A8C65', erro: '#E24B4A', warn: '#D97706', info: '#185FA5' };
  const t = document.createElement('div');
  t.style.cssText = `
    position:fixed;bottom:24px;left:50%;transform:translateX(-50%);
    background:${cores[tipo] || cores.ok};color:#fff;padding:11px 20px;
    border-radius:10px;font-size:14px;font-family:'DM Sans',sans-serif;
    z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,0.15);
    animation:toastIn 0.2s ease;pointer-events:none;white-space:nowrap;
  `;
  t.textContent = msg;
  if (!document.getElementById('toast-style')) {
    const s = document.createElement('style');
    s.id = 'toast-style';
    s.textContent = '@keyframes toastIn{from{opacity:0;transform:translateX(-50%) translateY(8px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}';
    document.head.appendChild(s);
  }
  document.body.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.3s'; setTimeout(() => t.remove(), 300); }, duracao);
}

/* ── CONFIRMAR (substitui alert/confirm nativos) ── */
function confirmar(titulo, msg, onOk, onCancel) {
  const existing = document.getElementById('util-confirm-bg');
  if (existing) existing.remove();

  const bg = document.createElement('div');
  bg.id = 'util-confirm-bg';
  bg.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;font-family:"DM Sans",sans-serif;';
  bg.innerHTML = `
    <div style="background:var(--surface,#fff);border-radius:18px;padding:24px;max-width:360px;width:100%;text-align:center;">
      <div style="font-size:32px;margin-bottom:12px;">⚠️</div>
      <div style="font-size:17px;font-weight:500;margin-bottom:10px;">${titulo}</div>
      <p style="font-size:14px;color:#6A6960;margin-bottom:20px;">${msg}</p>
      <div style="display:flex;gap:8px;justify-content:center;">
        <button id="util-confirm-ok" style="padding:9px 20px;border-radius:10px;border:none;background:#18180F;color:#fff;font-size:14px;font-family:'DM Sans',sans-serif;cursor:pointer;font-weight:500;">Confirmar</button>
        <button id="util-confirm-cancel" style="padding:9px 20px;border-radius:10px;border:0.5px solid rgba(0,0,0,0.16);background:transparent;font-size:14px;font-family:'DM Sans',sans-serif;cursor:pointer;">Cancelar</button>
      </div>
    </div>
  `;
  document.body.appendChild(bg);

  document.getElementById('util-confirm-ok').onclick = () => { bg.remove(); if (onOk) onOk(); };
  document.getElementById('util-confirm-cancel').onclick = () => { bg.remove(); if (onCancel) onCancel(); };
  bg.addEventListener('click', e => { if (e.target === bg) { bg.remove(); if (onCancel) onCancel(); } });
}

/* ── VALIDAÇÃO ── */
function validarSenha(pass) {
  if (!pass || pass.length < 6) return 'Senha deve ter no mínimo 6 caracteres.';
  return null;
}
function validarUsuario(user) {
  if (!user || user.length < 3) return 'Usuário deve ter no mínimo 3 caracteres.';
  if (!/^[a-z0-9._]+$/.test(user)) return 'Usuário só pode ter letras minúsculas, números, ponto e underscore.';
  return null;
}

/* ── HASH SIMPLES (ofusca senhas no storage) ── */
// Não é criptografia real — é ofuscação para evitar senhas legíveis no localStorage.
// Para produção real, use backend + bcrypt.
function hashSimples(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
  return 'h:' + (h >>> 0).toString(16);
}
function verificarSenha(plain, stored) {
  // Compatível com senhas antigas (texto puro) e novas (hash)
  if (stored.startsWith('h:')) return hashSimples(plain) === stored;
  return plain === stored; // legado
}

/* ── TELEFONE ── */
function fmtTel(t) { return t ? t.replace(/\D/g, '') : ''; }
