/* Проекты на диске: по одному JSON-файлу, запись через временный файл. */
const fs = require('fs');
const path = require('path');

function createStore(dir) {
  const projectsDir = path.join(dir, 'projects');
  fs.mkdirSync(projectsDir, { recursive: true });
  const okId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(id);
  const file = (id) => { if (!okId(id)) throw new Error('Неверный идентификатор проекта'); return path.join(projectsDir, id + '.json'); };
  const writeJson = (target, data) => { fs.writeFileSync(target + '.tmp', JSON.stringify(data)); fs.renameSync(target + '.tmp', target); };
  const readJson = (target, def) => { try { return JSON.parse(fs.readFileSync(target, 'utf8')); } catch (e) { return def; } };
  const stateFile = path.join(dir, 'state.json');
  const state = () => Object.assign({ session: null, deleted: {}, base: {} }, readJson(stateFile, {}));

  return {
    okId,
    list: () => fs.readdirSync(projectsDir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(projectsDir, f), null)).filter(Boolean),
    get: (id) => readJson(file(id), null),
    save: (p) => writeJson(file(p.id), p),
    erase: (id) => fs.rmSync(file(id), { force: true }),
    /* удаление пользователем: запоминаем, чтобы убрать и из облака */
    remove(id) {
      const p = this.get(id);
      if (p && p.owner) { const s = state(); s.deleted[id] = { at: Date.now(), owner: p.owner }; writeJson(stateFile, s); }
      this.erase(id);
    },
    state,
    setState: (s) => writeJson(stateFile, s)
  };
}
module.exports = { createStore };
