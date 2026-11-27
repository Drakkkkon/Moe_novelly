/* Модель новеллы: списки вариантов, проверка данных, тестовая история. Работает и в окне, и в Node. */
(function (root) {
  'use strict';

  const BUILTIN = {
    'builtin:anna': { name: 'Анна', type: 'char', src: 'assets/anna.svg' },
    'builtin:max': { name: 'Максим', type: 'char', src: 'assets/max.svg' },
    'builtin:room': { name: 'Комната', type: 'bg', src: 'assets/room.svg' },
    'builtin:park': { name: 'Парк', type: 'bg', src: 'assets/park.svg' },
    'builtin:night': { name: 'Ночной город', type: 'bg', src: 'assets/night.svg' }
  };
  const ENTER = { none: 'Без анимации', fade: 'Проявление', left: 'Выезд слева', right: 'Выезд справа', up: 'Подъём снизу', zoom: 'Приближение', bounce: 'Прыжок', shake: 'Тряска' };
  const IDLE = { none: 'Стоит на месте', breathe: 'Дыхание', sway: 'Покачивание', float: 'Парение' };
  const TEXTFX = { type: 'Печатная машинка', fade: 'Проявление', none: 'Сразу' };
  const TRANSITION = { fade: 'Плавное появление', black: 'Через чёрный', slide: 'Сдвиг', none: 'Без перехода' };
  const MAX_CHARS = 4, MAX_CHOICES = 4;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const str = (v, max, def = '') => (typeof v === 'string' ? v.slice(0, max) : def);
  const num = (v, min, max, def) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(max, Math.max(min, +v)) : def);
  const pick = (v, map, def) => (Object.prototype.hasOwnProperty.call(map, v) ? v : def);
  const safeId = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : null);
  const isDataImage = (s) => typeof s === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s);

  function newScene(title, extra) {
    return Object.assign({ id: uid(), title: title || 'Сцена', bg: 'builtin:room', speaker: '', text: '', textFx: 'type', transition: 'fade', chars: [], choices: [], next: 'auto' }, extra);
  }
  function newChar(img, extra) {
    return Object.assign({ img, x: 50, scale: 100, flip: false, enter: 'fade', idle: 'breathe' }, extra);
  }
  function newProject(name) {
    return { id: uid(), name: name || 'Новая новелла', updatedAt: Date.now(), owner: null, pristine: false, images: {}, scenes: [newScene('Сцена 1')] };
  }

  /* Любые данные извне (файл, облако) приводим к известному виду. */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.scenes)) throw new Error('Это не файл новеллы');
    const images = {};
    Object.keys(raw.images || {}).forEach((id) => {
      const im = raw.images[id];
      if (safeId(id) && im && isDataImage(im.src)) images[id] = { name: str(im.name, 80, 'Картинка'), type: im.type === 'bg' ? 'bg' : 'char', src: im.src };
    });
    const known = (ref, type) => (BUILTIN[ref] && BUILTIN[ref].type === type) || (images[ref] && images[ref].type === type);
    const scenes = raw.scenes.slice(0, 500).map((s, i) => {
      s = s || {};
      return {
        id: safeId(s.id) || uid(),
        title: str(s.title, 80, 'Сцена ' + (i + 1)),
        bg: known(s.bg, 'bg') ? s.bg : '',
        speaker: str(s.speaker, 60),
        text: str(s.text, 1500),
        textFx: pick(s.textFx, TEXTFX, 'type'),
        transition: pick(s.transition, TRANSITION, 'fade'),
        chars: (Array.isArray(s.chars) ? s.chars : []).filter((c) => c && known(c.img, 'char')).slice(0, MAX_CHARS).map((c) => ({
          img: c.img, x: num(c.x, 0, 100, 50), scale: num(c.scale, 40, 160, 100), flip: !!c.flip,
          enter: pick(c.enter, ENTER, 'fade'), idle: pick(c.idle, IDLE, 'none')
        })),
        choices: (Array.isArray(s.choices) ? s.choices : []).slice(0, MAX_CHOICES).map((c) => ({ text: str(c && c.text, 120), target: safeId(c && c.target) || 'end' })),
        next: s.next === 'end' || s.next === 'auto' ? s.next : safeId(s.next) || 'auto'
      };
    });
    if (!scenes.length) scenes.push(newScene('Сцена 1'));
    return {
      id: safeId(raw.id) || uid(), name: str(raw.name, 80, 'Новелла'), updatedAt: num(raw.updatedAt, 0, 9e15, Date.now()),
      owner: typeof raw.owner === 'string' ? raw.owner : null, pristine: !!raw.pristine, images, scenes
    };
  }

  /* Индекс следующей сцены; -1 — конец истории. */
  function resolveTarget(project, index, target) {
    if (target === 'end') return -1;
    if (target === 'auto') return index + 1 < project.scenes.length ? index + 1 : -1;
    return project.scenes.findIndex((s) => s.id === target);
  }

  function demoProject() {
    const p = newProject('Тестовая история');
    p.pristine = true;
    const anna = (e) => newChar('builtin:anna', Object.assign({ x: 30 }, e));
    const max = (e) => newChar('builtin:max', Object.assign({ x: 70 }, e));
    const s = [
      newScene('Знакомство', { speaker: 'Анна', text: 'Привет! Это тестовая страничка твоей визуальной новеллы. Щёлкни мышью, чтобы читать дальше.', chars: [anna({ x: 50, enter: 'up' })] }),
      newScene('Максим пришёл', { speaker: 'Максим', text: 'А вот и я! Персонажей, текст, фон и анимации можно менять в редакторе справа.', chars: [anna({ enter: 'none' }), max({ enter: 'right' })] }),
      newScene('Выбор', { speaker: 'Анна', text: 'Куда пойдём сегодня вечером?', chars: [anna({ enter: 'bounce' }), max({ enter: 'none' })] }),
      newScene('Парк', { bg: 'builtin:park', speaker: 'Максим', text: 'В парке сегодня отлично. Хороший выбор!', transition: 'slide', chars: [max({ x: 50, enter: 'left', idle: 'sway' })], next: 'end' }),
      newScene('Город', { bg: 'builtin:night', speaker: 'Анна', text: 'Ночной город такой красивый… Смотри, сколько огней!', transition: 'black', chars: [anna({ x: 50, enter: 'zoom' })], next: 'end' })
    ];
    s[2].choices = [{ text: 'Пойти в парк', target: s[3].id }, { text: 'Гулять по ночному городу', target: s[4].id }];
    p.scenes = s;
    return p;
  }

  const api = { BUILTIN, ENTER, IDLE, TEXTFX, TRANSITION, MAX_CHARS, MAX_CHOICES, uid, newScene, newChar, newProject, normalize, resolveTarget, demoProject };
  if (typeof module !== 'undefined') module.exports = api; else root.Model = api;
})(this);
