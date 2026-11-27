const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Model = require('../src/renderer/model');
const { createStore } = require('../src/store');
const { createCloud } = require('../src/cloud');

const tmp = () => createStore(fs.mkdtempSync(path.join(os.tmpdir(), 'nov-')));
function server() {
  const db = {};
  const fetch = async (url, o = {}) => {
    const ok = (d) => ({ ok: true, json: async () => d });
    if (url.includes('signInWithPassword')) return ok({ localId: 'u1', email: 'a@b.c', idToken: 't', refreshToken: 'r', expiresIn: '3600' });
    const m = /projects(?:\/([^.]+))?\.json/.exec(url);
    if (o.method === 'PUT') { db[m[1]] = JSON.parse(o.body); return ok(db[m[1]]); }
    return ok(Object.keys(db).length ? structuredClone(db) : null);
  };
  return { db, fetch };
}
async function device(srv) {
  const store = tmp();
  const cloud = createCloud({ store, fetch: srv.fetch, seal: (x) => x, open: (x) => x });
  await cloud.auth('login', 'a@b.c', 'test-pass');
  return { store, cloud };
}

test('демо: две картинки людей, переходы ведут на существующие сцены', () => {
  const p = Model.normalize(Model.demoProject());
  assert.deepStrictEqual([...new Set(p.scenes.flatMap((s) => s.chars.map((c) => c.img)))].sort(), ['builtin:anna', 'builtin:max']);
  p.scenes.forEach((s, i) => s.choices.forEach((c) => assert.ok(Model.resolveTarget(p, i, c.target) >= 0)));
});

test('чужие данные очищаются', () => {
  const p = Model.normalize({ id: '../../x', name: 'n', images: { a: { type: 'char', src: 'https://evil/x.png' } }, scenes: [{ chars: [{ img: 'a' }], enter: 1, textFx: 'zzz' }] });
  assert.match(p.id, /^[a-z0-9]+$/);
  assert.deepStrictEqual(p.images, {});
  assert.deepStrictEqual(p.scenes[0].chars, []);
  assert.strictEqual(p.scenes[0].textFx, 'type');
  assert.throws(() => Model.normalize({}));
});

test('синхронизация: перенос, правка, конфликт, удаление', async () => {
  const srv = server();
  const a = await device(srv), b = await device(srv);
  const demo = Model.demoProject();
  a.store.save(demo);
  await a.cloud.sync();
  assert.strictEqual(Object.keys(srv.db).length, 0, 'нетронутый пример не отправляется');

  const p = Model.newProject('Моя');
  a.store.save(p);
  await a.cloud.sync();
  assert.strictEqual((await b.cloud.sync()).changed, true);
  assert.strictEqual(b.store.get(p.id).name, 'Моя');

  b.store.save(Object.assign(b.store.get(p.id), { name: 'С другого ПК', updatedAt: p.updatedAt + 10 }));
  await b.cloud.sync();
  await a.cloud.sync();
  assert.strictEqual(a.store.get(p.id).name, 'С другого ПК');

  a.store.save(Object.assign(a.store.get(p.id), { name: 'A', updatedAt: p.updatedAt + 20 }));
  b.store.save(Object.assign(b.store.get(p.id), { name: 'B', updatedAt: p.updatedAt + 30 }));
  await a.cloud.sync();
  await b.cloud.sync();
  const names = b.store.list().map((x) => x.name).sort();
  assert.deepStrictEqual(names, ['A', 'B (копия с этого компьютера)']);
  await b.cloud.sync();
  await a.cloud.sync();
  assert.strictEqual(a.store.list().filter((x) => x.id !== demo.id).length, 2);

  a.store.remove(p.id);
  await a.cloud.sync();
  await b.cloud.sync();
  assert.strictEqual(b.store.get(p.id), null);
  assert.strictEqual(a.store.get(p.id), null);
});
