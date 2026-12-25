/* ROCKSTAR Studio — a draggable-window workspace over (semi-transparent) Roblox */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const MONACO = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min';
  let settings = {}, editor = null, cfgText = '', cfgPath = '';

  const workspace = $('workspace');
  const wins = {};
  document.querySelectorAll('.st-win').forEach(w => { wins[w.dataset.win] = w; });

  try { RS.mountAll(); } catch (e) {}
  try { Snow.startSnow($('snow')); } catch (e) {}

  /* ---------------- notifications + Apple-Pay-style chime ---------------- */
  const toastHost = $('toasts');
  let actx = null;
  function unlockAudio() {
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {}
  }
  window.addEventListener('pointerdown', unlockAudio, { once: true });

  function chime() {                              // soft two-note rising "ding-ding"
    try {
      unlockAudio(); if (!actx) return;
      const t0 = actx.currentTime + 0.02;
      [{ f: 1046.5, t: 0 }, { f: 1567.98, t: 0.11 }].forEach(n => {   // C6 -> G6
        const s = t0 + n.t;
        const g = actx.createGain();
        g.gain.setValueAtTime(0.0001, s);
        g.gain.exponentialRampToValueAtTime(0.4, s + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, s + 0.46);
        g.connect(actx.destination);
        const o = actx.createOscillator(); o.type = 'sine'; o.frequency.value = n.f;
        const h = actx.createOscillator(); h.type = 'triangle'; h.frequency.value = n.f * 2;
        const hg = actx.createGain(); hg.gain.value = 0.12; h.connect(hg); hg.connect(g);
        o.connect(g);
        o.start(s); o.stop(s + 0.5); h.start(s); h.stop(s + 0.5);
      });
    } catch (e) {}
  }

  const TX_ICON = {
    ok:   '<svg viewBox="0 0 24 24"><path d="M5 13l4 4 10-10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v5M12 8h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    warn: '<svg viewBox="0 0 24 24"><path d="M12 3l9 16H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 10v4M12 17h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'
  };
  function notify(title, msg, type, sound) {
    if (!toastHost) return;
    type = type || 'info';
    const el = document.createElement('div');
    el.className = 'rs-toast ' + type;
    el.innerHTML = '<span class="tx-ic">' + (TX_ICON[type] || TX_ICON.info) + '</span>'
      + '<div class="tx-body"><div class="tx-title"></div><div class="tx-msg"></div></div>';
    el.querySelector('.tx-title').textContent = title || '';
    el.querySelector('.tx-msg').textContent = msg || '';
    toastHost.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    if (sound !== false) chime();
    const close = () => { el.classList.remove('show'); el.classList.add('hide'); setTimeout(() => el.remove(), 420); };
    el.addEventListener('click', close);
    setTimeout(close, 3800);
  }

  /* ---------------- floating windows: drag / resize / raise ---------------- */
  let zTop = 10;
  const placed = {};            // which windows have been positioned once
  const DEF = {                 // default size (clamped to the workspace on open)
    editor:  { w: 860, h: 560 },
    presets: { w: 520, h: 440 },
    effects: { w: 560, h: 470 },
    about:   { w: 460, h: 320 }
  };

  function raise(win) { win.style.zIndex = ++zTop; markActive(win.dataset.win); }

  function markActive(name) {
    document.querySelectorAll('.st-tab').forEach(t =>
      t.classList.toggle('on', t.dataset.win === name && !wins[name].hidden));
  }

  function clampInto(win) {
    const ws = workspace.getBoundingClientRect();
    let x = parseFloat(win.style.left) || 0, y = parseFloat(win.style.top) || 0;
    x = Math.max(0, Math.min(x, Math.max(0, ws.width - win.offsetWidth)));
    y = Math.max(0, Math.min(y, Math.max(0, ws.height - win.offsetHeight)));
    win.style.left = x + 'px'; win.style.top = y + 'px';
  }

  function placeWin(win) {
    const ws = workspace.getBoundingClientRect();
    const name = win.dataset.win, d = DEF[name] || { w: 520, h: 440 };
    const w = Math.min(d.w, ws.width - 24), h = Math.min(d.h, ws.height - 24);
    win.style.width = w + 'px';
    win.style.height = h + 'px';
    const n = Object.keys(placed).length;
    if (name === 'editor') {                       // editor opens roomy, upper-left
      win.style.left = '18px'; win.style.top = '14px';
    } else {                                        // others cascade toward centre
      win.style.left = Math.min(ws.width - w - 12, 70 + n * 36) + 'px';
      win.style.top = Math.min(ws.height - h - 12, 48 + n * 30) + 'px';
    }
    placed[name] = true;
    clampInto(win);
  }

  function openWin(name) {
    const win = wins[name]; if (!win) return;
    if (!placed[name]) placeWin(win);
    win.hidden = false;
    raise(win);
    if (name === 'editor' && editor && editor.layout) setTimeout(() => editor.layout(), 30);
  }

  function closeWin(name) {
    const win = wins[name]; if (!win) return;
    win.hidden = true;
    markActive(null);
  }

  function makeWindow(win) {
    const head = win.querySelector('.st-winhead');
    const grip = win.querySelector('.st-resize');
    const name = win.dataset.win;

    win.addEventListener('mousedown', () => raise(win));
    win.querySelector('.wh-close').onclick = e => { e.stopPropagation(); closeWin(name); };

    // drag by the title bar
    head.addEventListener('mousedown', e => {
      if (e.button !== 0 || e.target.closest('.wh-close')) return;
      raise(win);
      const ws = workspace.getBoundingClientRect();
      const dx = e.clientX - win.offsetLeft, dy = e.clientY - win.offsetTop;
      head.classList.add('dragging');
      const mv = ev => {
        let x = ev.clientX - dx, y = ev.clientY - dy;
        x = Math.max(0, Math.min(x, ws.width - win.offsetWidth));
        y = Math.max(0, Math.min(y, ws.height - win.offsetHeight));
        win.style.left = x + 'px'; win.style.top = y + 'px';
      };
      const up = () => { head.classList.remove('dragging'); off(); };
      const off = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
      e.preventDefault();
    });

    // resize from the bottom-right corner
    grip.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      raise(win);
      const ws = workspace.getBoundingClientRect();
      const sx = e.clientX, sy = e.clientY, sw = win.offsetWidth, sh = win.offsetHeight;
      const mv = ev => {
        let w = Math.max(320, sw + (ev.clientX - sx));
        let h = Math.max(200, sh + (ev.clientY - sy));
        w = Math.min(w, ws.width - win.offsetLeft);
        h = Math.min(h, ws.height - win.offsetTop);
        win.style.width = w + 'px'; win.style.height = h + 'px';
        if (name === 'editor' && editor && editor.layout) editor.layout();
      };
      const up = () => off();
      const off = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
      e.preventDefault(); e.stopPropagation();
    });
  }
  Object.values(wins).forEach(makeWindow);

  // keep windows inside the stage if the monitor/stage changes size
  window.addEventListener('resize', () => {
    Object.values(wins).forEach(w => { if (!w.hidden) clampInto(w); });
    if (editor && editor.layout) editor.layout();
  });

  /* ---------------- sidebar tabs open / focus windows ---------------- */
  document.querySelectorAll('.st-tab').forEach(b => b.onclick = () => {
    const name = b.dataset.win, win = wins[name];
    if (win.hidden) openWin(name);          // closed -> open & focus
    else raise(win);                        // already open -> bring to front
  });

  /* ---------------- intro: comet to centre, reveal, open editor ---------------- */
  (async function intro() {
    const cx = innerWidth / 2, cy = innerHeight / 2;
    try { await RS.cometTo(cx, cy, { from: { x: innerWidth - 60, y: 70 }, duration: 760 }); }
    catch (e) {}
    $('studio').classList.add('ready');
    openWin('editor');
    setTimeout(() => notify('ROCKSTAR Studio', 'Ready — drag windows, edit presets', 'info'), 400);
  })();

  $('close').onclick = () => host.call('closeStudio');
  document.addEventListener('keydown', e => { if (e.key === 'Escape') host.call('closeStudio'); });

  /* ---------------- effects controls persist to shared settings ---------------- */
  function bindControls() {
    document.querySelectorAll('[data-set]').forEach(el => {
      const k = el.dataset.set;
      if (el.classList.contains('switch')) {
        if (k in settings) el.classList.toggle('on', !!settings[k]);
        el.onclick = () => { el.classList.toggle('on'); settings[k] = el.classList.contains('on'); persist(); };
      } else if (el.tagName === 'INPUT' && el.type === 'range') {
        if (k in settings) el.value = settings[k];
        const upd = () => { settings[k] = +el.value; paintRange(el); persist(); };
        el.oninput = upd; paintRange(el);
      } else if (el.tagName === 'SELECT') {
        if (k in settings) el.value = settings[k];
        el.onchange = () => { settings[k] = el.value; persist(); };
      }
    });
  }
  function paintRange(el) {
    const v = +el.value, k = el.dataset.set;
    el.style.setProperty('--fill', ((v - +el.min) / (+el.max - +el.min) * 100) + '%');
    const out = document.querySelector(`[data-out="${k}"]`);
    if (out) out.textContent = (v / 100).toFixed(2);
  }
  let pt = 0;
  function persist() { clearTimeout(pt); pt = setTimeout(() => host.call('saveSettings', { settings }), 250); }

  /* ---------------- presets ---------------- */
  function buildPresets() {
    const grid = $('presetGrid');
    const name = (cfgPath.split(/[\\/]/).pop() || 'preset.ini');
    const samples = [
      { b: name, s: 'Current preset' },
      { b: 'Cinematic', s: 'Warm filmic tone' },
      { b: 'Night', s: 'Cool low-light' },
      { b: 'Vivid', s: 'Punchy colors' }
    ];
    grid.innerHTML = samples.map(p => `<div class="preset-card"><b>${esc(p.b)}</b><span>${esc(p.s)}</span></div>`).join('')
      + '<div class="preset-card new" id="newPreset">+ New preset</div>';
    grid.querySelector('#newPreset').onclick = async () => {
      const r = await host.call('pickConfig', {});
      if (r && r.path) { cfgPath = r.path; $('cfgPath').value = r.path; buildPresets(); }
    };
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------------- editor toolbar ---------------- */
  $('pick').onclick = async () => { const r = await host.call('pickConfig', {}); if (r && r.path) { cfgPath = r.path; $('cfgPath').value = r.path; $('cfgPath').title = r.path; } };
  $('newBtn').onclick = () => { setValue(''); status('New file'); };
  $('resetBtn').onclick = () => { setValue(cfgText); status('Reverted to saved'); };
  $('saveBtn').onclick = async () => {
    const btn = $('saveBtn'); if (btn.classList.contains('saving')) return;
    btn.classList.remove('ok'); btn.classList.add('saving'); status('Saving…');
    try {
      const res = await host.call('run', { text: getValue() });
      cfgText = getValue();
      await new Promise(r => setTimeout(r, 400));
      btn.classList.remove('saving'); btn.classList.add('ok');
      status('Saved ' + res.bytes + ' chars → ' + (res.path || cfgPath));
      notify('Preset applied', res.bytes + ' chars written', 'ok');
      setTimeout(() => btn.classList.remove('ok'), 1500);
    } catch (err) { btn.classList.remove('saving'); status(err.message); notify('Save failed', err.message, 'warn', false); }
  };
  function status(t) { $('stMsg').textContent = t; }

  /* ---------------- Monaco (textarea fallback if the CDN is unreachable) ---------------- */
  const getValue = () => editor ? editor.getValue() : '';
  const setValue = v => { if (editor) editor.setValue(v); };
  function updateStatus() { $('stCount').textContent = getValue().length + ' chars'; }
  let edReady = false;
  function initEditor() {
    if (edReady) return; edReady = true;
    const fb = $('fallback');
    const useFallback = () => {
      fb.hidden = false; $('editor').style.display = 'none'; fb.value = cfgText;
      editor = { getValue: () => fb.value, setValue: v => { fb.value = v; updateStatus(); }, layout: () => {} };
      fb.addEventListener('input', updateStatus); updateStatus();
    };
    const loader = document.createElement('script'); loader.src = MONACO + '/vs/loader.js';
    loader.onerror = useFallback;
    loader.onload = () => {
      try {
        window.require.config({ paths: { vs: MONACO + '/vs' } });
        window.MonacoEnvironment = { getWorkerUrl: () => URL.createObjectURL(new Blob([`self.MonacoEnvironment={baseUrl:'${MONACO}/'};importScripts('${MONACO}/vs/base/worker/workerMain.js');`], { type: 'text/javascript' })) };
        const to = setTimeout(useFallback, 6000);
        window.require(['vs/editor/editor.main'], () => {
          clearTimeout(to);
          editor = monaco.editor.create($('editor'), {
            value: cfgText, language: 'ini', theme: 'vs-dark', fontSize: 13.5,
            minimap: { enabled: true }, lineNumbers: 'on', renderLineHighlight: 'all',
            scrollBeyondLastLine: false, automaticLayout: true, smoothScrolling: true,
            cursorBlinking: 'smooth', fontFamily: 'Cascadia Mono, Consolas, monospace', padding: { top: 12 }
          });
          editor.onDidChangeModelContent(updateStatus);
          editor.onDidChangeCursorPosition(e => { $('stPos').textContent = 'Ln ' + e.position.lineNumber + ', Col ' + e.position.column; });
          updateStatus();
        }, useFallback);
      } catch (e) { useFallback(); }
    };
    document.head.appendChild(loader);
  }

  /* ---------------- boot ---------------- */
  (async function boot() {
    let st = {};
    try { st = await host.call('state'); } catch (e) {}
    settings = st.settings || {};
    cfgText = st.cfgText || '';
    cfgPath = st.cfgPath || '';
    $('cfgPath').value = cfgPath; $('cfgPath').title = cfgPath;
    bindControls();
    buildPresets();
    initEditor();
  })();
})();
