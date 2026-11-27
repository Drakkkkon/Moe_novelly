/* Редактор. Все пользовательские строки выводятся только через textContent / value. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props || {}); e.append(...kids.filter((k) => k != null)); return e; };
  const app = window.api;

  let projects = [], project = null, sceneIndex = 0;
  let saveTimer = null, syncTimer = null, dirty = false, account = null, syncing = false;

  const scene = () => project.scenes[sceneIndex];

  /* ---------- сохранение ---------- */
  function changed(redrawRight) {
    project.updatedAt = Math.max(Date.now(), project.updatedAt + 1);
    project.pristine = false;
    dirty = true;
    $('save-state').textContent = 'Изменено…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 600);
    drawPreview(false);
    drawSceneList();
    if (redrawRight) drawProps();
  }
  async function flush() {
    clearTimeout(saveTimer);
    if (!dirty) return;
    dirty = false;
    const res = await app.save(project);
    if (!res.ok) { dirty = true; $('save-state').textContent = 'Не сохранено: ' + res.error; return; }
    $('save-state').textContent = 'Сохранено на компьютере';
    if (account) { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 8000); }
  }
  async function sync() {
    if (!account || syncing) return;
    syncing = true;
    await flush();
    $('save-state').textContent = 'Синхронизация с облаком…';
    const res = await app.sync();
    syncing = false;
    if (!res.ok) { $('save-state').textContent = 'Облако: ' + res.error; return res; }
    if (res.changed && !dirty) await reload();
    $('save-state').textContent = res.warning || 'Сохранено в облаке ✓';
    return res;
  }

  async function reload() {
    const keepId = project && project.id, keepScene = project && scene() && scene().id;
    const raw = await app.load();
    projects = [];
    raw.forEach((r) => { try { projects.push(Model.normalize(r)); } catch (e) { console.warn(e); } });
    if (!projects.length) { const d = Model.demoProject(); projects.push(d); await app.save(d); }
    project = projects.find((p) => p.id === keepId) || projects.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0];
    sceneIndex = Math.max(0, project.scenes.findIndex((s) => s.id === keepScene));
    drawAll();
  }

  /* ---------- отрисовка ---------- */
  function drawAll() { drawProjects(); drawSceneList(); drawPreview(true); drawLibrary(); drawProps(); }
  function drawProjects() {
    $('projects').replaceChildren(...projects.map((p) => el('option', { value: p.id, textContent: p.name, selected: p === project })));
  }
  function drawSceneList() {
    $('scenes').replaceChildren(...project.scenes.map((s, i) => el('li', {
      textContent: s.title || 'Без названия', className: i === sceneIndex ? 'on' : '',
      onclick: () => { sceneIndex = i; drawSceneList(); drawPreview(true); drawProps(); }
    })));
    $('s-up').disabled = sceneIndex === 0;
    $('s-down').disabled = sceneIndex === project.scenes.length - 1;
    $('s-del').disabled = project.scenes.length < 2;
  }
  function drawPreview(animate) {
    const view = Stage.render($('preview'), project, scene(), { animate });
    view.stage.querySelectorAll('.st-char').forEach((box) => box.addEventListener('pointerdown', startDrag));
  }
  function startDrag(e) {
    e.preventDefault();
    const box = e.currentTarget, c = scene().chars[+box.dataset.i];
    const rect = box.parentElement.getBoundingClientRect();
    const startX = e.clientX, from = c.x;
    let moved = false;
    const move = (ev) => {
      moved = true;
      c.x = Math.round(Math.min(100, Math.max(0, from + (ev.clientX - startX) / rect.width * 100)));
      box.style.left = c.x + '%';
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (moved) changed(true); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function allImages(type) {
    const own = Object.entries(project.images).filter(([, v]) => v.type === type);
    return Object.entries(Model.BUILTIN).filter(([, v]) => v.type === type).concat(own);
  }
  function drawLibrary() {
    const cards = allImages('char').concat(allImages('bg')).map(([ref, im]) => {
      const pickBtn = el('button', { className: 'pick', title: im.type === 'bg' ? 'Поставить фон на сцену' : 'Добавить на сцену' }, el('img', { src: im.src, alt: im.name }));
      pickBtn.onclick = () => (im.type === 'bg' ? (scene().bg = ref, changed(true)) : addChar(ref));
      const card = el('div', { className: 'thumb ' + im.type }, pickBtn, el('div', { textContent: im.name }));
      if (project.images[ref]) card.append(el('button', { className: 'del', textContent: '✕', title: 'Удалить картинку', onclick: () => removeImage(ref) }));
      return card;
    });
    $('library').replaceChildren(...cards);
  }
  function addChar(ref) {
    const s = scene();
    if (s.chars.length >= Model.MAX_CHARS) return notice('На одной сцене не больше ' + Model.MAX_CHARS + ' персонажей.');
    s.chars.push(Model.newChar(ref, { x: [50, 25, 75, 50].find((x) => !s.chars.some((c) => Math.abs(c.x - x) < 10)) || 60 }));
    changed(true);
    drawPreview(true);
  }
  async function removeImage(ref) {
    if (!(await confirmBox('Удалить картинку «' + project.images[ref].name + '»? Она пропадёт со всех сцен.'))) return;
    delete project.images[ref];
    project.scenes.forEach((s) => { if (s.bg === ref) s.bg = ''; s.chars = s.chars.filter((c) => c.img !== ref); });
    changed(true);
    drawLibrary();
  }
  async function importImages(type) {
    const res = await app.pickImages(type);
    if (!res.ok) return notice(res.error);
    for (const f of res.files) {
      try { project.images[Model.uid()] = { name: f.name.slice(0, 80), type, src: await shrink(f.dataUrl, type) }; }
      catch (e) { notice('Не удалось прочитать картинку «' + f.name + '»'); }
    }
    if (res.files.length) { changed(true); drawLibrary(); }
  }
  /* Уменьшаем крупные картинки, чтобы проект помещался в облако. WebP сохраняет прозрачность. */
  function shrink(dataUrl, type) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, type === 'bg' ? 1600 / img.width : 1100 / img.height);
        const c = el('canvas', { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) });
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/webp', 0.86));
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  /* ---------- панель свойств ---------- */
  function field(label, input) { return el('label', null, label, input); }
  function select(map, value, onchange) {
    const s = el('select', null, ...Object.entries(map).map(([v, t]) => el('option', { value: v, textContent: t })));
    s.value = value;
    s.onchange = () => onchange(s.value);
    return s;
  }
  function text(value, max, oninput, tag) {
    const i = el(tag || 'input', { value, maxLength: max });
    i.oninput = () => oninput(i.value);
    return i;
  }
  function targets(withAuto) {
    const map = withAuto ? { auto: 'Следующая по списку' } : {};
    project.scenes.forEach((s, i) => { map[s.id] = (i + 1) + '. ' + s.title; });
    map.end = 'Конец истории';
    return map;
  }
  function drawProps() {
    const s = scene(), right = $('right');
    const set = (k, redraw) => (v) => { s[k] = v; changed(redraw); };
    const bgMap = { '': 'Без фона' };
    allImages('bg').forEach(([ref, im]) => { bgMap[ref] = im.name; });
    const title = text(s.title, 80, set('title'));
    title.id = 'f-title';
    const speaker = text(s.speaker, 60, set('speaker'));
    speaker.id = 'f-speaker';
    const body = text(s.text, 1500, set('text'), 'textarea');
    body.id = 'f-text';

    const chars = s.chars.map((c, i) => {
      const upd = (k) => (v) => { c[k] = v; changed(false); drawPreview(true); };
      const names = {};
      allImages('char').forEach(([ref, im]) => { names[ref] = im.name; });
      const range = (k, min, max) => {
        const r = el('input', { type: 'range', min, max, value: c[k] });
        r.oninput = () => { c[k] = +r.value; changed(false); };
        return r;
      };
      const flip = el('input', { type: 'checkbox', checked: c.flip });
      flip.onchange = () => upd('flip')(flip.checked);
      return el('div', { className: 'card' },
        field('Персонаж ' + (i + 1), select(names, c.img, upd('img'))),
        el('div', { className: 'row' }, ...[['Слева', 25], ['Центр', 50], ['Справа', 75]].map(([t, x]) => el('button', { textContent: t, onclick: () => { c.x = x; changed(true); } }))),
        field('Положение', range('x', 0, 100)),
        field('Размер', range('scale', 40, 160)),
        el('div', { className: 'two' },
          field('Анимация появления', select(Model.ENTER, c.enter, upd('enter'))),
          field('Постоянное движение', select(Model.IDLE, c.idle, upd('idle')))),
        el('label', { className: 'check' }, flip, 'Отразить по горизонтали'),
        el('button', { textContent: 'Убрать со сцены', onclick: () => { s.chars.splice(i, 1); changed(true); } }));
    });

    const choices = s.choices.map((c, i) => el('div', { className: 'card' },
      field('Текст кнопки', text(c.text, 120, (v) => { c.text = v; changed(false); })),
      field('Ведёт на', select(targets(false), c.target, (v) => { c.target = v; changed(false); })),
      el('button', { textContent: 'Убрать вариант', onclick: () => { s.choices.splice(i, 1); changed(true); } })));

    const addChoice = el('button', { id: 'add-choice', textContent: '+ Вариант выбора', disabled: s.choices.length >= Model.MAX_CHOICES });
    addChoice.onclick = () => {
      const next = project.scenes[sceneIndex + 1];
      s.choices.push({ text: 'Вариант ' + (s.choices.length + 1), target: next ? next.id : 'end' });
      changed(true);
    };

    const nextMap = targets(true);
    right.replaceChildren(
      el('h3', { textContent: 'Сцена' }),
      field('Название (видно только в редакторе)', title),
      field('Фон', select(bgMap, s.bg, set('bg'))),
      field('Переход на эту сцену', select(Model.TRANSITION, s.transition, (v) => { s.transition = v; changed(false); drawPreview(true); })),
      el('h3', { textContent: 'Текст', className: 'sep' }),
      field('Кто говорит', speaker),
      field('Текст на страничке', body),
      field('Анимация текста', select(Model.TEXTFX, s.textFx, set('textFx'))),
      el('h3', { textContent: 'Персонажи', className: 'sep' }),
      ...chars,
      s.chars.length ? null : el('p', { className: 'hint', textContent: 'Щёлкните по картинке под экраном, чтобы добавить персонажа.' }),
      el('h3', { textContent: 'Что дальше', className: 'sep' }),
      ...choices,
      addChoice,
      s.choices.length ? el('p', { className: 'hint', textContent: 'Игрок выбирает один из вариантов.' }) : field('После щелчка перейти на', select(nextMap, nextMap[s.next] ? s.next : 'auto', set('next')))
    );
  }

  /* ---------- окна ---------- */
  function openDialog(...nodes) {
    const d = $('dialog');
    d.replaceChildren(...nodes);
    d.oncancel = null;
    if (!d.open) d.showModal();
    return d;
  }
  const closeDialog = () => $('dialog').close();
  function notice(message, title) {
    openDialog(el('h2', { textContent: title || 'Мое_новеллы' }), el('p', { textContent: message }), el('button', { className: 'btn primary', textContent: 'Понятно', onclick: closeDialog }));
  }
  function ask(title, value, okText) {
    return new Promise((resolve) => {
      const input = value == null ? null : el('input', { id: 'ask-input', value, maxLength: 80 });
      const done = (v) => { closeDialog(); resolve(v); };
      const form = el('form', { onsubmit: (e) => { e.preventDefault(); done(input ? input.value.trim() || value : true); } },
        el('h2', { textContent: title }), input ? field('Название', input) : null,
        el('div', { className: 'row' }, el('button', { id: 'ask-ok', className: 'btn primary', textContent: okText || 'OK' }), el('button', { type: 'button', textContent: 'Отмена', onclick: () => done(null) })));
      openDialog(form).oncancel = () => resolve(null);
    });
  }
  const confirmBox = (message) => ask(message, null, 'Да');

  function helpBox() {
    const items = [
      'Слева — список сцен (страничек). Справа — всё о выбранной сцене.',
      'Картинки под экраном: щелчок по человеку добавляет его на сцену, по фону — ставит фон.',
      'Свои картинки: «+ Персонаж из файла» (лучше PNG с прозрачным фоном) и «+ Фон из файла».',
      '«▶ Запустить игру» — тест с начала. В игре: щелчок, пробел или → — дальше, ← — назад, Esc — выйти.',
      'Всё сохраняется на компьютере само. После входа в аккаунт проекты ещё и копируются в облако.',
      'Обновления программа скачивает с GitHub сама и предлагает перезапуститься.'
    ];
    openDialog(el('h2', { textContent: 'Помощь' }), el('ul', null, ...items.map((t) => el('li', { textContent: t }))), el('button', { className: 'btn primary', textContent: 'Закрыть', onclick: closeDialog }));
  }

  function accountBox() {
    const msg = el('div', { className: 'msg' });
    if (account) {
      openDialog(el('h2', { textContent: 'Аккаунт' }), el('p', { textContent: account.email }), msg,
        el('div', { className: 'row' },
          el('button', { className: 'btn primary', textContent: 'Синхронизировать сейчас', onclick: async () => { msg.textContent = 'Синхронизация…'; const r = await sync(); msg.textContent = !r ? '' : r.ok ? r.warning || 'Готово ✓' : r.error; } }),
          el('button', { textContent: 'Выйти', onclick: async () => { await flush(); await app.signOut(); setAccount(null); closeDialog(); } }),
          el('button', { textContent: 'Закрыть', onclick: closeDialog })));
      return;
    }
    const email = el('input', { id: 'a-email', type: 'email', autocomplete: 'username' });
    const pass = el('input', { id: 'a-pass', type: 'password', autocomplete: 'current-password' });
    const run = async (action) => {
      if (!email.value.trim() || (action !== 'reset' && !pass.value)) { msg.textContent = 'Введите почту и пароль.'; return; }
      msg.textContent = 'Подождите…';
      const r = await app.auth(action, email.value.trim(), pass.value);
      if (!r.ok) { msg.textContent = r.error; return; }
      if (action === 'reset') { msg.textContent = 'Письмо для смены пароля отправлено.'; return; }
      setAccount(r.account);
      closeDialog();
      sync();
    };
    openDialog(
      el('form', { onsubmit: (e) => { e.preventDefault(); run('login'); } },
        el('h2', { textContent: 'Аккаунт' }),
        el('p', { className: 'hint', textContent: 'Тот же аккаунт, что и на других ваших сайтах.' }),
        field('Почта', email), field('Пароль', pass), msg,
        el('div', { className: 'row' },
          el('button', { id: 'a-login', className: 'btn primary', textContent: 'Войти' }),
          el('button', { type: 'button', textContent: 'Создать аккаунт', onclick: () => run('register') }),
          el('button', { type: 'button', textContent: 'Забыли пароль?', onclick: () => run('reset') }),
          el('button', { type: 'button', textContent: 'Закрыть', onclick: closeDialog }))));
  }
  function setAccount(a) {
    account = a;
    $('account').textContent = a ? '☁ ' + a.email : 'Войти';
    if (!a) { clearTimeout(syncTimer); $('save-state').textContent = 'Сохраняется только на компьютере'; }
  }

  /* ---------- кнопки ---------- */
  function openProject(p) { project = p; sceneIndex = 0; drawAll(); }
  async function addProject(p) { await flush(); projects.push(p); openProject(p); dirty = true; await flush(); }

  $('projects').onchange = async (e) => { await flush(); openProject(projects.find((p) => p.id === e.target.value)); };
  $('p-new').onclick = async () => { const name = await ask('Новая новелла', 'Моя новелла', 'Создать'); if (name) addProject(Model.newProject(name)); };
  $('p-rename').onclick = async () => { const name = await ask('Переименовать', project.name); if (name) { project.name = name; changed(); drawProjects(); } };
  $('p-delete').onclick = async () => {
    if (!(await confirmBox('Удалить новеллу «' + project.name + '»?' + (account ? ' Она удалится и из облака.' : '')))) return;
    clearTimeout(saveTimer); dirty = false;
    await app.remove(project.id);
    project = null;
    await reload();
    sync();
  };
  $('p-import').onclick = async () => {
    const r = await app.importFile();
    if (!r.ok) return notice(r.error);
    if (!r.data) return;
    try {
      const p = Model.normalize(r.data);
      Object.assign(p, { id: Model.uid(), owner: null, pristine: false, updatedAt: Date.now() });
      addProject(p);
    } catch (e) { notice(e.message); }
  };
  $('p-export').onclick = async () => { await flush(); const r = await app.exportFile(project); if (!r.ok) notice(r.error); };

  $('s-add').onclick = () => { project.scenes.splice(sceneIndex + 1, 0, Model.newScene('Сцена ' + (project.scenes.length + 1), { bg: scene().bg })); sceneIndex++; changed(true); drawPreview(true); };
  $('s-copy').onclick = () => { const c = structuredClone(scene()); c.id = Model.uid(); c.title = (c.title + ' (копия)').slice(0, 80); project.scenes.splice(sceneIndex + 1, 0, c); sceneIndex++; changed(true); };
  const moveScene = (d) => { const a = project.scenes, [s] = a.splice(sceneIndex, 1); sceneIndex += d; a.splice(sceneIndex, 0, s); changed(true); };
  $('s-up').onclick = () => moveScene(-1);
  $('s-down').onclick = () => moveScene(1);
  $('s-del').onclick = async () => {
    if (!(await confirmBox('Удалить сцену «' + scene().title + '»?'))) return;
    const [gone] = project.scenes.splice(sceneIndex, 1);
    project.scenes.forEach((s) => { if (s.next === gone.id) s.next = 'auto'; s.choices.forEach((c) => { if (c.target === gone.id) c.target = 'end'; }); });
    sceneIndex = Math.min(sceneIndex, project.scenes.length - 1);
    changed(true);
  };

  $('replay').onclick = () => drawPreview(true);
  $('play').onclick = () => Player.play(project, 0);
  $('play-here').onclick = () => Player.play(project, sceneIndex);
  $('add-char-img').onclick = () => importImages('char');
  $('add-bg-img').onclick = () => importImages('bg');
  $('help').onclick = helpBox;
  $('account').onclick = accountBox;
  $('check-update').onclick = () => app.checkUpdate();
  $('update-install').onclick = async () => { await flush(); app.installUpdate(); };
  window.addEventListener('resize', () => Stage.fit($('preview')));
  new ResizeObserver(() => Stage.fit($('preview'))).observe($('preview'));
  window.addEventListener('beforeunload', () => { if (dirty) { dirty = false; app.saveNow(project); } });

  app.onUpdate((u) => {
    $('update-bar').hidden = false;
    $('update-text').textContent = u.text;
    $('update-install').hidden = !u.ready;
  });

  (async function start() {
    await reload();
    const info = await app.info();
    $('version').textContent = 'Версия ' + info.version;
    setAccount(info.account);
    if (info.account) sync();
  })();
})();
