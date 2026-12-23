/* Overlay <-> C# bridge (WebView2), shared by the bar window and each tab window.
   In a plain browser a preview mock answers so the UI can be designed. */
(function () {
  'use strict';
  const wv = window.chrome && window.chrome.webview;
  const pending = new Map(), handlers = {};
  let seq = 0;
  const emit = (evt, data) => (handlers[evt] || []).forEach(f => { try { f(data); } catch (e) {} });

  if (wv) {
    wv.addEventListener('message', e => {
      const m = e.data || {};
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id); pending.delete(m.id);
        m.ok ? p.res(m.data) : p.rej(new Error(m.error || 'failed'));
      } else if (m.event) emit(m.event, m.data);
    });
  }

  window.host = {
    real: !!wv,
    call(cmd, args) {
      if (!wv) return Preview(cmd, args || {});
      const id = String(++seq);
      return new Promise((res, rej) => { pending.set(id, { res, rej }); wv.postMessage({ id, cmd, args: args || {} }); });
    },
    on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); }
  };

  /* ---------- browser preview ---------- */
  const KEY = 'rs_overlay2';
  let db = null;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!db) db = {
    settings: { accent: 0, fxOn: true, follow: true, topmost: true, remember: true, dock: 'top-center' },
    cfgPath: 'C:\\Users\\yarts\\Documents\\ROCKSTAR\\presets\\preset.ini',
    cfgText: '// ROCKSTAR / ReShade preset\n// technique Tonemap, Sharpen, Bloom\n\nPreset     = "Default"\nBrightness = 1.00\nSaturation = 1.00\nSharpness  = 0.30\nBloom      = 0.20\nTonemap    = "Filmic"\nVignette   = false\n',
    open: {}
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };

  function Preview(cmd, a) {
    return new Promise(r => setTimeout(() => {
      switch (cmd) {
        case 'state': r({ settings: db.settings, cfgPath: db.cfgPath, cfgText: db.cfgText }); break;
        case 'saveSettings': db.settings = a.settings || {}; save(); r(true); break;
        case 'run': db.cfgText = a.text || ''; save(); r({ path: db.cfgPath, bytes: (a.text || '').length }); break;
        case 'saveText': r({ path: 'C\\Users\\yarts\\Documents\\ROCKSTAR\\saveddata\\script.lua', bytes: (a.text||'').length }); break;
        case 'pickConfig': db.cfgPath = 'C:\\Users\\yarts\\Documents\\ROCKSTAR\\presets\\' + (a.name || 'preset') + '.ini'; save(); r({ path: db.cfgPath }); break;
        case 'toggleTab': {           // preview: open the tab page in a popup so you can see it
          const on = !db.open[a.tab]; db.open[a.tab] = on; save();
          if (on) { try { window.open('panel.html?tab=' + a.tab, 'rs_' + a.tab, 'width=400,height=480'); } catch (e) {} }
          r({ open: on }); break;
        }
        case 'setDock': db.settings.dock = a.dock; save(); r(true); break;
        case 'openState': r({ open: db.open || {} }); break;
        default: r(true);
      }
    }, 30));
  }
})();
