/* ── USUÁRIOS PADRÃO DO SISTEMA ── */
const USERS_DEFAULT = [
  { id: 'admin', user: 'admin', pass: 'admin123', nome: 'Dono da Loja', role: 'admin', ativo: true },

  { id: 'v1', user: 'ana', pass: 'vend123', nome: 'Ana Paula', role: 'vendedora', ativo: true },
  { id: 'v2', user: 'beatriz', pass: 'vend123', nome: 'Beatriz Santos', role: 'vendedora', ativo: true },
  { id: 'v3', user: 'carla', pass: 'vend123', nome: 'Carla Mendes', role: 'vendedora', ativo: true },
  { id: 'v4', user: 'diana', pass: 'vend123', nome: 'Diana Rocha', role: 'vendedora', ativo: true },
  { id: 'v5', user: 'elaine', pass: 'vend123', nome: 'Elaine Costa', role: 'vendedora', ativo: true },
  { id: 'v6', user: 'fernanda', pass: 'vend123', nome: 'Fernanda Lima', role: 'vendedora', ativo: true },

  { id: 'm1', user: 'montadora1', pass: 'mont123', nome: 'Maria José', role: 'montadora', ativo: true },
  { id: 'm2', user: 'montadora2', pass: 'mont123', nome: 'Rosa Alves', role: 'montadora', ativo: true },
  { id: 'm3', user: 'montadora3', pass: 'mont123', nome: 'Joana Ferreira', role: 'montadora', ativo: true },

  { id: 'fin1', user: 'financeiro', pass: 'fin123', nome: 'Carlos Lima', role: 'financeiro', ativo: true },
  { id: 'ent1', user: 'entregador', pass: 'entr123', nome: 'Paulo Entrega', role: 'entregador', ativo: true },
];

function getUsers() {
  const saved = localStorage.getItem('cond_users');
  if (saved) return JSON.parse(saved);
  localStorage.setItem('cond_users', JSON.stringify(USERS_DEFAULT));
  return USERS_DEFAULT;
}

function doLogin() {
  const u = document.getElementById('login-user').value.trim().toLowerCase();
  const p = document.getElementById('login-pass').value;
  const users = getUsers();
  const found = users.find(x => x.user.toLowerCase() === u && x.pass === p && x.ativo);
  if (!found) {
    document.getElementById('login-error').classList.add('show');
    document.getElementById('login-pass').value = '';
    return;
  }
  document.getElementById('login-error').classList.remove('show');
  sessionStorage.setItem('cond_session', JSON.stringify({ id: found.id, nome: found.nome, role: found.role, user: found.user }));

  // redirect based on role
  if (found.role === 'admin') {
    window.location.href = 'admin.html';
  } else if (found.role === 'vendedora') {
    window.location.href = 'app.html';
  } else if (found.role === 'montadora') {
    window.location.href = 'montadora.html';
  } else if (found.role === 'financeiro') {
    window.location.href = 'financeiro.html';
  } else if (found.role === 'entregador') {
    window.location.href = 'entregador.html';
  } else {
    window.location.href = 'app.html';
  }
}

function quickLogin(user, pass) {
  document.getElementById('login-user').value = user;
  document.getElementById('login-pass').value = pass;
  doLogin();
}

// If already logged in, redirect
const sess = sessionStorage.getItem('cond_session');
if (sess) {
  const s = JSON.parse(sess);
  if (s.role === 'admin') window.location.href = 'admin.html';
  else if (s.role === 'vendedora') window.location.href = 'app.html';
  else if (s.role === 'montadora') window.location.href = 'montadora.html';
  else if (s.role === 'financeiro') window.location.href = 'financeiro.html';
  else if (s.role === 'entregador') window.location.href = 'entregador.html';
}