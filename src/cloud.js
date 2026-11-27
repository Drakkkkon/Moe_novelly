/* Firebase через REST: вход по почте и синхронизация проектов.
   Тот же проект Firebase, что и у остальных сайтов; ветка users/<uid>/apps/novelly. */
const CONFIG = {
  apiKey: 'AIzaSyB27Rqisiz2OyavjImphW-M0PBg5hbIdiE',
  auth: 'https://identitytoolkit.googleapis.com/v1/accounts:',
  token: 'https://securetoken.googleapis.com/v1/token',
  db: 'https://money99774-default-rtdb.firebaseio.com'
};
const LIMIT = 9.5 * 1024 * 1024; // предел одной строки в Realtime Database — 10 МБ

const ERRORS = {
  EMAIL_EXISTS: 'Аккаунт с этой почтой уже есть. Нажмите «Войти».',
  INVALID_EMAIL: 'Почта записана неправильно.',
  WEAK_PASSWORD: 'Слишком простой пароль: нужно не меньше 6 символов.',
  INVALID_PASSWORD: 'Неверная почта или пароль.',
  EMAIL_NOT_FOUND: 'Неверная почта или пароль.',
  INVALID_LOGIN_CREDENTIALS: 'Неверная почта или пароль.',
  USER_DISABLED: 'Этот аккаунт отключён.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Слишком много попыток. Подождите несколько минут.',
  TOKEN_EXPIRED: 'Вход устарел. Выйдите и войдите снова.',
  INVALID_REFRESH_TOKEN: 'Вход устарел. Выйдите и войдите снова.'
};

function createCloud({ store, fetch, seal, open, config = CONFIG }) {
  let token = null, expires = 0, running = null;

  async function request(url, options) {
    let res, data;
    try { res = await fetch(url, options); data = await res.json(); }
    catch (e) { throw new Error('Нет связи с сервером. Проверьте интернет.'); }
    if (!res.ok) {
      const code = String((data.error && (data.error.message || data.error)) || res.status);
      if (/permission denied/i.test(code)) throw new Error('База не разрешила доступ. Выйдите и войдите снова.');
      throw new Error(ERRORS[code.split(' ')[0]] || 'Ошибка сервера: ' + code);
    }
    return data;
  }
  const post = (url, body) => request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  function remember(uid, email, idToken, refreshToken, ttl) {
    token = idToken; expires = Date.now() + (Number(ttl) - 60) * 1000;
    const s = store.state();
    s.session = { uid, email, refresh: seal(refreshToken) };
    store.setState(s);
  }
  const account = () => { const s = store.state().session; return s ? { uid: s.uid, email: s.email } : null; };

  async function auth(action, email, password) {
    const url = (m) => config.auth + m + '?key=' + config.apiKey;
    if (action === 'reset') { await post(url('sendOobCode'), { requestType: 'PASSWORD_RESET', email }); return null; }
    const method = action === 'register' ? 'signUp' : 'signInWithPassword';
    const d = await post(url(method), { email, password, returnSecureToken: true });
    remember(d.localId, d.email || email, d.idToken, d.refreshToken, d.expiresIn);
    return account();
  }
  function signOut() {
    token = null; expires = 0;
    const s = store.state(); s.session = null; store.setState(s);
  }
  async function idToken() {
    const session = store.state().session;
    if (!session) throw new Error('Вы не вошли в аккаунт.');
    if (token && Date.now() < expires) return token;
    const d = await request(config.token + '?key=' + config.apiKey, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(open(session.refresh))
    });
    remember(session.uid, session.email, d.id_token, d.refresh_token, d.expires_in);
    return token;
  }

  async function doSync() {
    const me = account();
    const t = await idToken();
    const url = (id) => config.db + '/users/' + me.uid + '/apps/novelly/projects' + (id ? '/' + id : '') + '.json?auth=' + encodeURIComponent(t);
    const remote = (await request(url())) || {};
    const put = (id, body) => request(url(id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

    const state = store.state();
    const base = state.base[me.uid] || {};
    const mine = (o) => !o.owner || o.owner === me.uid;
    const local = {};
    store.list().filter(mine).forEach((p) => { local[p.id] = p; });
    const ids = new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(state.deleted).filter((id) => state.deleted[id].owner === me.uid)]);
    let changed = false;
    const warnings = [];

    for (const id of ids) {
      if (!store.okId(id)) continue;
      const stored = store.get(id); // перечитываем: пока шли запросы, проект могли изменить
      if (stored && !mine(stored)) continue;
      const p = stored, r = remote[id], gone = store.state().deleted[id];
      const forget = () => { const s = store.state(); delete s.deleted[id]; store.setState(s); };
      const rAt = r ? Number(r.updatedAt) || 0 : 0;

      if (gone && !p) {
        if (!r || (!r.deleted && (base[id] === rAt || gone.at > rAt))) { await put(id, { deleted: true, updatedAt: gone.at, v: 1 }); delete base[id]; forget(); continue; }
        forget();
        if (r.deleted) continue;
      }
      let remoteProject = null;
      if (r && !r.deleted && r.json) { try { remoteProject = JSON.parse(r.json); } catch (e) { warnings.push('Повреждённая запись в облаке пропущена'); continue; } }

      if (p && p.pristine && !r) continue; // нетронутый пример в облако не отправляем
      const localChanged = p && base[id] !== p.updatedAt;
      const remoteChanged = r && base[id] !== rAt;

      // изменено и здесь, и на другом компьютере: свою версию сохраняем копией
      if (p && remoteProject && localChanged && remoteChanged && p.updatedAt !== rAt && !p.pristine) {
        const copy = Object.assign({}, p, { id: (id.slice(0, 30) + '-c' + Date.now().toString(36)).slice(0, 40), name: (p.name + ' (копия с этого компьютера)').slice(0, 80), owner: null });
        const winner = Object.assign(remoteProject, { id, owner: me.uid });
        store.save(copy); store.save(winner); base[id] = rAt; changed = true;
        warnings.push('Проект меняли в двух местах — сохранена копия');
        continue;
      }
      if (p && (!r || (localChanged && !remoteChanged) || (!remoteChanged && p.updatedAt > rAt))) {
        const body = Object.assign({}, p, { owner: me.uid, pristine: false });
        const json = JSON.stringify(body);
        if (Buffer.byteLength(json) > LIMIT) { warnings.push('«' + p.name + '» слишком большой для облака (больше 9 МБ)'); continue; }
        await put(id, { json, updatedAt: p.updatedAt, v: 1 });
        const now = store.get(id);
        if (now) { now.owner = me.uid; store.save(now); }
        base[id] = p.updatedAt;
      } else if (r && r.deleted) {
        if (p) { store.erase(id); changed = true; }
        delete base[id];
      } else if (remoteProject && (!p || remoteChanged)) {
        store.save(Object.assign(remoteProject, { id, owner: me.uid, updatedAt: rAt }));
        base[id] = rAt; changed = true;
      }
    }
    const fresh = store.state();
    fresh.base[me.uid] = base;
    store.setState(fresh);
    return { changed, warning: warnings.join('; ') };
  }
  function sync() {
    if (!running) running = doSync().finally(() => { running = null; });
    return running;
  }
  return { auth, signOut, account, sync };
}
module.exports = { createCloud, CONFIG };
