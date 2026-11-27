/* Сцена (общая для предпросмотра и игры) и проигрыватель. */
(function () {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const imageSrc = (project, ref) => (Model.BUILTIN[ref] || project.images[ref] || {}).src || '';

  /* Рисует сцену в координатах 1280×720 и масштабирует под контейнер. */
  function renderStage(host, project, scene, opts) {
    const animate = !!opts.animate;
    const stage = el('div', 'stage' + (animate ? ' tr-' + scene.transition : ''));
    const bg = el('div', 'st-bg');
    const bgSrc = imageSrc(project, scene.bg);
    if (bgSrc) bg.style.backgroundImage = 'url("' + bgSrc + '")';
    stage.appendChild(bg);
    scene.chars.forEach((c, i) => {
      const box = el('div', 'st-char');
      box.dataset.i = i;
      box.style.left = c.x + '%';
      box.style.height = (640 * c.scale / 100) + 'px';
      const enter = el('div', 'st-enter' + (animate ? ' en-' + c.enter : ''));
      const idle = el('div', 'st-idle' + (animate ? ' id-' + c.idle : ''));
      const img = el('img');
      img.src = imageSrc(project, c.img);
      img.draggable = false;
      img.alt = '';
      if (c.flip) img.style.transform = 'scaleX(-1)';
      idle.appendChild(img); enter.appendChild(idle); box.appendChild(enter); stage.appendChild(box);
    });
    let textNode = null;
    if (scene.text || scene.speaker) {
      const dlg = el('div', 'st-dialog');
      if (scene.speaker) dlg.appendChild(el('div', 'st-name', scene.speaker));
      textNode = el('div', 'st-text', scene.text);
      if (animate && scene.textFx === 'fade') textNode.classList.add('tx-fade');
      dlg.appendChild(textNode);
      stage.appendChild(dlg);
    }
    host.replaceChildren(stage);
    fit(host);
    return { stage, textNode };
  }
  function fit(host) {
    const stage = host.querySelector('.stage');
    if (!stage || !host.clientWidth) return;
    const k = Math.min(host.clientWidth / 1280, host.clientHeight / 720);
    stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')';
  }

  let state = null;

  function play(project, startIndex) {
    stop();
    const root = el('div', 'player');
    const host = el('div', 'player-host');
    const bar = el('div', 'player-bar');
    const info = el('span', 'player-info');
    const btn = (label, id, fn) => { const b = el('button', 'btn', label); b.id = id; b.onclick = (e) => { e.stopPropagation(); fn(); b.blur(); }; return b; };
    bar.append(info,
      btn('← Назад', 'pl-back', back),
      btn('Сначала', 'pl-restart', () => { state.history = []; show(0); }),
      btn('Весь экран', 'pl-full', () => { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen(); }),
      btn('✕ Закрыть тест', 'pl-close', stop));
    root.append(bar, host);
    document.body.appendChild(root);
    state = { project, root, host, info, history: [], index: 0, timer: null, finish: null, ended: false };
    host.onclick = advance;
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onResize);
    show(startIndex || 0);
  }

  function show(index) {
    const s = state, scene = s.project.scenes[index];
    clearInterval(s.timer);
    s.index = index; s.finish = null; s.ended = false;
    s.info.textContent = 'Тест: ' + scene.title + ' (' + (index + 1) + ' из ' + s.project.scenes.length + ')';
    const view = renderStage(s.host, s.project, scene, { animate: true });
    const showChoices = () => {
      if (!scene.choices.length) return;
      const list = el('div', 'st-choices');
      scene.choices.forEach((c) => {
        const b = el('button', 'st-choice', c.text || '…');
        b.onclick = (e) => { e.stopPropagation(); go(c.target); };
        list.appendChild(b);
      });
      view.stage.appendChild(list);
    };
    if (view.textNode && scene.textFx === 'type' && scene.text) {
      const chars = Array.from(scene.text);
      let n = 0;
      view.textNode.textContent = '';
      s.finish = () => { clearInterval(s.timer); s.finish = null; view.textNode.textContent = scene.text; showChoices(); };
      s.timer = setInterval(() => {
        view.textNode.textContent = chars.slice(0, ++n).join('');
        view.textNode.scrollTop = view.textNode.scrollHeight;
        if (n >= chars.length) s.finish();
      }, 28);
    } else showChoices();
  }

  function go(target) {
    const next = Model.resolveTarget(state.project, state.index, target);
    state.history.push(state.index);
    if (next < 0) return end();
    show(next);
  }
  function advance() {
    if (!state || state.ended) return;
    if (state.finish) return state.finish();
    const scene = state.project.scenes[state.index];
    if (!scene.choices.length) go(scene.next);
  }
  function back() {
    if (!state || !state.history.length) return;
    show(state.history.pop());
  }
  function end() {
    clearInterval(state.timer);
    state.ended = true; state.finish = null;
    const box = el('div', 'st-end');
    box.appendChild(el('div', null, 'Конец'));
    const again = el('button', 'st-choice', 'Играть сначала');
    again.onclick = (e) => { e.stopPropagation(); state.history = []; show(0); };
    box.appendChild(again);
    state.host.querySelector('.stage').appendChild(box);
    state.info.textContent = 'Тест: конец истории';
  }
  function onKey(e) {
    if (!state) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); stop(); }
    else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); advance(); }
    else if (e.key === 'ArrowLeft' || e.key === 'Backspace') { e.preventDefault(); back(); }
  }
  function onResize() { if (state) requestAnimationFrame(() => state && fit(state.host)); }
  function stop() {
    if (!state) return;
    clearInterval(state.timer);
    if (document.fullscreenElement) document.exitFullscreen();
    state.root.remove();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('fullscreenchange', onResize);
    state = null;
  }

  window.Stage = { render: renderStage, fit, imageSrc };
  window.Player = { play, stop };
})();
