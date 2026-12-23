/* ROCKSTAR overlay UI */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const ACCENTS = [['#d6a650','#e8bd6a'], ['#5aa0ff','#8bc0ff'], ['#9d7cff','#c0a6ff'], ['#3ccf6e','#79e3a0'], ['#ff5e8a','#ff93b4']];
  const MONACO = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min';
  let settings = {}, editor = null, current = null;

  RS.mountAll();

  /* ---- report our size to the host so the window hugs the content ---- */
  let sizeReq = 0;
  function reportSize() {
    const ov = $('ov');
    const w = Math.ceil(ov.offsetWidth), h = Math.ceil(ov.offsetHeight);
    cancelAnimationFrame(sizeReq);
    sizeReq = requestAnimationFrame(() => host.call('size', { w, h }));
  }
  new ResizeObserver(reportSize).observe($('ov'));

  /* ---- drag the bar (host moves the window) ---- */
  $('grip').addEventListener('mousedown', e => { if (e.button === 0) host.call('drag'); });
  $('closeBtn').onclick = () => host.call('close');

  /* ---- tabs ---- */
  const panes = { code: 'pane-code', profile: 'pane-profile', world: 'pane-world', settings: 'pane-settings' };
  function openTab(name) {
    if (current === name) { closePanel(); return; }
    current = name;
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    Object.values(panes).forEach(id => { $(id).hidden = true; });
    $(panes[name]).hidden = false;
    $('panel').hidden = false;
    $('ov').classList.add('open');
    if (name === 'code') ensureEditor();
    requestAnimationFrame(reportSize);
  }
  function closePanel() {
    current = null;
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.remove('on'));
    $('panel').hidden = true;
    $('ov').classList.remove('open');
    requestAnimationFrame(reportSize);
  }
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => openTab(b.dataset.tab));

  /* ---- settings / controls persistence ---- */
  function bindControls() {
    document.querySelectorAll('[data-set]').forEach(el => {
      const key = el.dataset.set;
      if (el.classList.contains('switch')) {
        if (key in settings) el.classList.toggle('on', !!settings[key]);
        el.onclick = () => { el.classList.toggle('on'); settings[key] = el.classList.contains('on'); persist(); applySideEffects(key); };
      } else if (el.tagName === 'INPUT' && el.type === 'range') {
        if (key in settings) el.value = settings[key];
        el.oninput = () => { settings[key] = +el.value; paintRange(el); persist(); };
        paintRange(el);
      } else if (el.tagName === 'SELECT') {
        if (key in settings) el.value = settings[key];
        el.onchange = () => { settings[key] = el.value; persist(); };
      }
    });
  }
  function paintRange(el) {
    const v = +el.value, k = el.dataset.set;
    const label = {
      brightness: () => (v / 100).toFixed(2), saturation: () => (v / 100).toFixed(2),
      sharpness: () => (v / 100).toFixed(2), bloom: () => (v / 100).toFixed(2),
      blend: () => v + '%', opacity: () => v + '%', scale: () => v + '%'
    }[k];
    const out = { brightness: 'brightVal', saturation: 'satVal', sharpness: 'sharpVal', bloom: 'bloomVal',
      blend: 'blendVal', opacity: 'opacityVal', scale: 'scaleVal' }[k];
    if (out && label && $(out)) $(out).textContent = label();
    if (k === 'opacity') $('ov').style.opacity = Math.max(.4, v / 100);
    if (k === 'scale') document.documentElement.style.fontSize = (14 * v / 100).toFixed(1) + 'px';
  }
  function applySideEffects(key) {
    if (key === 'topmost' || key === 'follow' || key === 'remember') host.call('setting', { key, value: settings[key] });
  }
  let persistT = 0;
  function persist() { clearTimeout(persistT); persistT = setTimeout(() => host.call('saveSettings', { settings }), 250); }

  /* ---- accents ---- */
  function buildAccents() {
    $('accents').innerHTML = ACCENTS.map((c, i) => `<button class="sw" style="--c:${c[0]}" data-i="${i}"></button>`).join('');
    const sel = settings.accent || 0;
    applyAccent(sel);
    $('accents').querySelectorAll('.sw').forEach(s => {
      s.classList.toggle('on', +s.dataset.i === sel);
      s.onclick = () => { settings.accent = +s.dataset.i; applyAccent(settings.accent);
        $('accents').querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === s)); persist(); };
    });
  }
  function applyAccent(i) {
    const c = ACCENTS[i] || ACCENTS[0];
    document.documentElement.style.setProperty('--accent', c[0]);
    document.documentElement.style.setProperty('--accent-hi', c[1]);
  }

  /* ---- Monaco (falls back to a styled textarea if the CDN is unreachable) ---- */
  let editorReady = false;
  function ensureEditor() {
    if (editorReady) return;
    editorReady = true;
    const fb = $('editorFallback');
    const useFallback = () => {
      fb.hidden = false; $('editor').style.display = 'none';
      fb.value = (current === 'code' ? (window._cfgText || '') : fb.value) || window._cfgText || '';
      editor = { getValue: () => fb.value, setValue: v => { fb.value = v; } };
    };
    const loader = document.createElement('script');
    loader.src = MONACO + '/vs/loader.js';
    loader.onerror = useFallback;
    loader.onload = () => {
      try {
        window.require.config({ paths: { vs: MONACO + '/vs' } });
        // workers are cross-origin from the CDN, so proxy them through a blob
        window.MonacoEnvironment = { getWorkerUrl: () =>
          URL.createObjectURL(new Blob([`self.MonacoEnvironment={baseUrl:'${MONACO}/'};importScripts('${MONACO}/vs/base/worker/workerMain.js');`], { type: 'text/javascript' })) };
        const t = setTimeout(useFallback, 6000);   // if it stalls (offline), fall back
        window.require(['vs/editor/editor.main'], () => {
          clearTimeout(t);
          editor = monaco.editor.create($('editor'), {
            value: window._cfgText || '', language: 'ini', theme: 'vs-dark',
            fontSize: 13, minimap: { enabled: false }, scrollBeyondLastLine: false,
            automaticLayout: true, padding: { top: 10 }, fontFamily: 'Cascadia Mono, Consolas, monospace'
          });
        }, useFallback);
      } catch (e) { useFallback(); }
    };
    document.head.appendChild(loader);
  }

  /* ---- Clear / Run ---- */
  $('clearBtn').onclick = () => {
    const w = $('wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
    $('clearBtn').classList.remove('wiped'); void $('clearBtn').offsetWidth; $('clearBtn').classList.add('wiped');
    setTimeout(() => editor && editor.setValue(''), 180);
    $('codeMsg').textContent = 'Editor cleared.';
  };
  $('runBtn').onclick = async () => {
    const btn = $('runBtn');
    if (btn.classList.contains('running')) return;
    btn.classList.remove('ok'); btn.classList.add('running');
    $('codeMsg').textContent = 'Applying preset…';
    try {
      const text = editor ? editor.getValue() : '';
      const res = await host.call('run', { text });
      await new Promise(r => setTimeout(r, 450));
      btn.classList.remove('running'); btn.classList.add('ok');
      $('codeMsg').textContent = 'Saved ' + (res.bytes || text.length) + ' chars to ' + (res.path || 'the preset');
      setTimeout(() => btn.classList.remove('ok'), 1500);
    } catch (err) {
      btn.classList.remove('running');
      $('codeMsg').textContent = err.message;
    }
  };
  $('cfgPick').onclick = async () => {
    const res = await host.call('pickConfig', {});
    if (res && res.path) { $('cfgPath').value = res.path; $('cfgPath').title = res.path; }
  };

  /* ---- boot ---- */
  (async function boot() {
    let st = {};
    try { st = await host.call('state'); } catch (e) {}
    settings = st.settings || {};
    window._cfgText = st.cfgText || '';
    $('cfgPath').value = st.cfgPath || '';
    $('cfgPath').title = st.cfgPath || '';
    bindControls();
    buildAccents();
    reportSize();
  })();
})();
