/* ── LOGIN.JS — usa utils.js ── */

function doLogin() {
  const u = document.getElementById('login-user').value.trim().toLowerCase();
  const p = document.getElementById('login-pass').value;
  const errEl = document.getElementById('login-error');

  if (!u || !p) {
    errEl.textContent = 'Preencha usuário e senha.';
    errEl.classList.add('show');
    return;
  }

  const users = getUsers();
  const found = users.find(x => x.user.toLowerCase() === u && verificarSenha(p, x.pass) && x.ativo);

  if (!found) {
    errEl.textContent = 'Usuário ou senha incorretos.';
    errEl.classList.add('show');
    document.getElementById('login-pass').value = '';
    registrarAuditoria('login_falhou', { user: u });
    return;
  }

  errEl.classList.remove('show');

  // Migra senha para hash se ainda for texto puro
  if (!found.pass.startsWith('h:')) {
    found.pass = hashSimples(p);
    saveUsers(users);
  }

  const sess = { id: found.id, nome: found.nome, role: found.role, user: found.user };
  sessionStorage.setItem('cond_session', JSON.stringify(sess));
  registrarAuditoria('login_ok');

  const redir = { admin:'admin.html', vendedora:'app.html', montadora:'montadora.html', financeiro:'financeiro.html', entregador:'entregador.html' };
  window.location.href = redir[found.role] || 'app.html';
}

function quickLogin(user, pass) {
  document.getElementById('login-user').value = user;
  document.getElementById('login-pass').value = pass;
  doLogin();
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('login-pass').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
  document.getElementById('login-user').addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('login-pass').focus(); });
});

const _sess = _getSession();
if (_sess) {
  const redir = { admin:'admin.html', vendedora:'app.html', montadora:'montadora.html', financeiro:'financeiro.html', entregador:'entregador.html' };
  window.location.href = redir[_sess.role] || 'app.html';
}
