/* One ROCKSTAR tab, rendered in its own window (?tab=code|profile|world|settings). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const tab = (qs.get('tab') || 'world').toLowerCase();
  const ACCENTS = [['#d6a650','#e8bd6a'],['#cfe6ff','#9cc2ea'],['#9d7cff','#c0a6ff'],['#3ccf6e','#79e3a0'],['#ff5e8a','#ff93b4']];
  const MONACO = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min';
  const META = {
    code:     { title: 'Editor', icon: '<path d="M9 7 4 12l5 5M15 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' },
    profile:  { title: 'Profile', icon: '<circle cx="12" cy="8" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5.5 19a6.5 6.5 0 0 1 13 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
    game:     { title: 'Game', icon: '<path d="M5 6.5v11" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.7 6.5h8.3M6.7 12h8.3M6.7 17.5h8.3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="5" cy="6.5" r="2" fill="currentColor"/><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="5" cy="17.5" r="2" fill="currentColor"/><rect x="15" y="4.5" width="4" height="4" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="15" y="10" width="4" height="4" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="15" y="15.5" width="4" height="4" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/>' },
    settings: { title: 'Overlay settings', icon: '<circle cx="12" cy="12" r="3.1" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9.4 4c0-.46-.05-.91-.13-1.36l2.02-1.58-2-3.46-2.38.96a7.5 7.5 0 0 0-2.36-1.36L15.6 2h-4l-.35 2.84a7.5 7.5 0 0 0-2.36 1.36l-2.38-.96-2 3.46 2.02 1.58a7.5 7.5 0 0 0 0 2.72L2.51 15.1l2 3.46 2.38-.96a7.5 7.5 0 0 0 2.36 1.36L11.6 22h4l.35-2.84a7.5 7.5 0 0 0 2.36-1.36l2.38.96 2-3.46-2.02-1.58c.08-.45.13-.9.13-1.36z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>' },
    output:   { title: 'Output', icon: '<rect x="3" y="4.5" width="18" height="15" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M6.5 9.5l3 2.5-3 2.5M12.5 15h5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' }
  };
  let settings = {}, editor = null, cfgText = '';

  RS.mountAll();
  const meta = META[tab] || META.world;
  $('ptitle').textContent = meta.title;
  $('picon').innerHTML = '<svg viewBox="0 0 24 24">' + meta.icon + '</svg>';
  const pane = document.querySelector(`[data-pane="${tab}"]`);
  if (pane) pane.hidden = false;
  document.title = 'ROCKSTAR — ' + meta.title;

  if (tab !== 'code') Snow.startSnow($('snow'));   // editor uses a ROCKSTAR watermark instead of snow
  $('phead').addEventListener('mousedown', e => { if (e.button === 0 && !e.target.closest('button')) host.call('drag'); });
  $('pclose').onclick = () => host.call('close');

  /* Size the window ONCE, after layout settles, so it never visibly resizes while opening. */
  function sendSize() {
    let w = Math.max(300, Math.ceil($('win').scrollWidth), Math.ceil($('pbody').scrollWidth));   // pbody.scrollWidth sees content that overflows the body
    if (tab === 'code') w = Math.max(w, 780);
    else if (tab === 'output') w = Math.max(w, 560);
    const h = Math.min(720, Math.ceil($('phead').offsetHeight + $('pbody').scrollHeight + 2));
    host.call('size', { w, h });
  }
  async function settleAndSize() {
    try { await document.fonts.ready; } catch (e) {}
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    sendSize();
  }

  function applyAccent(i) {
    const c = ACCENTS[i] || ACCENTS[0];
    document.documentElement.style.setProperty('--accent', c[0]);
    document.documentElement.style.setProperty('--accent-hi', c[1]);
    document.documentElement.style.setProperty('--frost', '#cfe6ff');   // snow stays cool regardless of accent
  }

  /* generic controls */
  function bindControls(root) {
    root.querySelectorAll('[data-set]').forEach(el => {
      const key = el.dataset.set;
      if (el.classList.contains('switch')) {
        if (key in settings) el.classList.toggle('on', !!settings[key]);
        el.onclick = () => { el.classList.toggle('on'); settings[key] = el.classList.contains('on'); persist(); side(key); };
      } else if (el.tagName === 'INPUT' && el.type === 'range') {
        if (key in settings) el.value = settings[key];
        const upd = () => { settings[key] = +el.value; paintRange(el); persist(); };
        el.oninput = upd; paintRange(el);
      } else if (el.tagName === 'SELECT') {
        if (key in settings) el.value = settings[key];
        el.onchange = () => { settings[key] = el.value; persist(); };
      }
    });
  }
  function paintRange(el) {
    const v = +el.value, k = el.dataset.set, min = +el.min, max = +el.max;
    el.style.setProperty('--fill', ((v - min) / (max - min) * 100) + '%');
    const out = document.querySelector(`[data-out="${k}"]`);
    if (out) {
      out.textContent = ['brightness','saturation','sharpness','bloom'].includes(k) ? (v / 100).toFixed(2) : v + '%';
    }
    if (k === 'opacity') host.call('setting', { key: 'opacity', value: v });
    if (k === 'scale') { document.documentElement.style.fontSize = (14 * v / 100).toFixed(1) + 'px'; clearTimeout(window._sz); window._sz = setTimeout(sendSize, 120); }
  }
  function side(key) { if (key === 'follow' || key === 'topmost') host.call('setting', { key, value: settings[key] }); }
  let pt = 0;
  function persist() { clearTimeout(pt); pt = setTimeout(() => host.call('saveSettings', { settings }), 250); }

  /* accents (settings tab) */
  function buildAccents() {
    const box = $('accents'); if (!box) return;
    box.innerHTML = ACCENTS.map((c, i) => `<button class="sw" style="--c:${c[0]}" data-i="${i}"></button>`).join('');
    const sel = settings.accent || 0;
    box.querySelectorAll('.sw').forEach(s => {
      s.classList.toggle('on', +s.dataset.i === sel);
      s.onclick = () => { settings.accent = +s.dataset.i; applyAccent(settings.accent); box.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === s)); persist(); };
    });
  }

  /* bar position picker (settings tab) */
  function buildDock() {
    const grid = $('dockGrid'); if (!grid) return;
    const DOCKS = [
      ['top-left','h'],['top-center','h'],['top-right','h'],
      ['left-center','v'],[null],['right-center','v'],
      ['bottom-left','h'],['bottom-center','h'],['bottom-right','h']
    ];
    const cur = settings.dock || 'top-center';
    grid.innerHTML = DOCKS.map(d => d[0]
      ? `<button class="dockcell ${d[1]}${d[0] === cur ? ' on' : ''}" data-dock="${d[0]}" title="${d[0]}"><i class="dmark"></i></button>`
      : '<span class="dockcell blank"></span>').join('');
    grid.querySelectorAll('[data-dock]').forEach(c => c.onclick = () => {
      settings.dock = c.dataset.dock;
      grid.querySelectorAll('.dockcell').forEach(x => x.classList.toggle('on', x === c));
      host.call('setDock', { dock: settings.dock });
      persist();
    });
  }

  /* code tab */
  function initCode() {
    $('cfgPick').onclick = async () => { const r = await host.call('pickConfig', {}); if (r && r.path) { $('cfgPath').value = r.path; $('cfgPath').title = r.path; } };
    $('clearBtn').onclick = () => {
      const w = $('wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
      setTimeout(() => editor && editor.setValue(''), 180);
      $('codeMsg').textContent = 'Editor cleared.';
    };
    $('saveBtn').onclick = async () => {
      try {
        const res = await host.call('saveText', { text: editor ? editor.getValue() : '' });
        if (res && res.path) $('codeMsg').textContent = 'Saved ' + res.bytes + ' chars to ' + res.path.split(/[\\/]/).pop();
      } catch (err) { $('codeMsg').textContent = err.message; }
    };
    $('runBtn').onclick = async () => {
      const btn = $('runBtn'); if (btn.classList.contains('running')) return;
      btn.classList.remove('ok'); btn.classList.add('running'); $('codeMsg').textContent = 'Applying preset…';
      try {
        const res = await host.call('run', { text: editor ? editor.getValue() : '' });
        await new Promise(r => setTimeout(r, 450));
        btn.classList.remove('running'); btn.classList.add('ok');
        $('codeMsg').textContent = 'Saved \u00b7 ' + res.bytes + ' chars';
        setTimeout(() => btn.classList.remove('ok'), 1500);
      } catch (err) { btn.classList.remove('running'); $('codeMsg').textContent = err.message; }
    };
    ensureEditor();
    initEditorSettings();
    const brandStar = document.querySelector('#edBrand .slot svg');
    if (brandStar) {
      brandStar.style.transition = 'transform .12s linear';
      document.addEventListener('mousemove', e => {       // the star in ROCKST\u2605R points at the cursor
        const r = brandStar.getBoundingClientRect();
        const ang = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI + 90;
        brandStar.style.transform = 'rotate(' + ang.toFixed(1) + 'deg)';
      });
    }
  }

  function initEditorSettings() {
    const pop = $('edSettings'), btn = $('edSetBtn'), block = $('esBlock'), lang = $('esLang'), wrap = $('esWrap');
    lang.value = settings.edLang || 'lua';
    block.classList.toggle('on', settings.edBlock !== false);
    wrap.classList.toggle('on', !!settings.edWrap);
    const applyLang = () => {
      const on = block.classList.contains('on');
      lang.disabled = !on;
      if (editor && editor.getModel && window.monaco) monaco.editor.setModelLanguage(editor.getModel(), on ? lang.value : 'plaintext');
    };
    const applyWrap = () => { if (editor && editor.updateOptions) editor.updateOptions({ wordWrap: wrap.classList.contains('on') ? 'on' : 'off' }); };
    btn.onclick = e => { e.stopPropagation(); pop.hidden = !pop.hidden; };
    document.addEventListener('mousedown', e => { if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) pop.hidden = true; });
    block.onclick = () => { block.classList.toggle('on'); settings.edBlock = block.classList.contains('on'); applyLang(); persist(); };
    lang.onchange = () => { settings.edLang = lang.value; applyLang(); persist(); };
    wrap.onclick = () => { wrap.classList.toggle('on'); settings.edWrap = wrap.classList.contains('on'); applyWrap(); persist(); };
    lang.disabled = !block.classList.contains('on');
  }
  let edReady = false;
  function ensureEditor() {
    if (edReady) return; edReady = true;
    const fb = $('editorFallback');
    const useFallback = () => { fb.hidden = false; $('editor').style.display = 'none'; fb.value = cfgText; editor = { getValue: () => fb.value, setValue: v => { fb.value = v; } }; };
    const loader = document.createElement('script'); loader.src = MONACO + '/vs/loader.js';
    loader.onerror = useFallback;
    loader.onload = () => {
      try {
        window.require.config({ paths: { vs: MONACO + '/vs' } });
        window.MonacoEnvironment = { getWorkerUrl: () => URL.createObjectURL(new Blob([`self.MonacoEnvironment={baseUrl:'${MONACO}/'};importScripts('${MONACO}/vs/base/worker/workerMain.js');`], { type: 'text/javascript' })) };
        const to = setTimeout(useFallback, 6000);
        window.require(['vs/editor/editor.main'], () => {
          clearTimeout(to);
          monaco.editor.defineTheme('rockstar', { base: 'vs-dark', inherit: true, rules: [],
            colors: { 'editor.background': '#00000000', 'editor.lineHighlightBackground': '#0f141d55', 'editor.lineHighlightBorder': '#00000000',
              'editorLineNumber.foreground': '#39465b', 'editorLineNumber.activeForeground': '#8fbaff', 'editorGutter.background': '#080b11',
              'editor.selectionBackground': '#1d2b45', 'editorCursor.foreground': '#9cc6ff', 'editorWidget.background': '#0f141d', 'editorIndentGuide.background1': '#161c26',
              'focusBorder': '#00000000', 'editor.focusBorder': '#00000000' } });
          const lang0 = (settings.edBlock !== false) ? (settings.edLang || 'lua') : 'plaintext';
          editor = monaco.editor.create($('editor'), { value: cfgText, language: lang0, theme: 'rockstar', fontSize: 13, wordWrap: settings.edWrap ? 'on' : 'off', minimap: { enabled: false }, scrollbar: { vertical: 'hidden', horizontal: 'hidden', useShadows: false }, overviewRulerLanes: 0, hideCursorInOverviewRuler: true, scrollBeyondLastLine: false, automaticLayout: true, padding: { top: 10 }, fontFamily: 'Cascadia Mono, Consolas, monospace' });
        }, useFallback);
      } catch (e) { useFallback(); }
    };
    document.head.appendChild(loader);
  }

  /* boot */
  (async function boot() {
    let st = {};
    try { st = await host.call('state'); } catch (e) {}
    settings = st.settings || {};
    cfgText = st.cfgText || '';
    applyAccent(settings.accent || 0);
    if (tab === 'code') { $('cfgPath').value = st.cfgPath || ''; $('cfgPath').title = st.cfgPath || ''; initCode(); }
    bindControls(pane || document);
    if (tab === 'settings') { buildAccents(); buildDock(); }
    settleAndSize();
  })();
})();
