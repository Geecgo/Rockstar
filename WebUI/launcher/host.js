/* Bridge between the launcher UI and the C# app (WebView2).
   Opened in a normal browser (no WebView2), a preview mock answers instead so the UI can be designed. */
(function () {
  'use strict';
  const wv = window.chrome && window.chrome.webview;
  const pending = new Map(), handlers = {};
  let seq = 0;
  const emit = (evt, data) => (handlers[evt] || []).forEach(f => f(data));

  if (wv) {
    wv.addEventListener('message', e => {
      const m = e.data || {};
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id); pending.delete(m.id);
        m.ok ? p.res(m.data) : p.rej(new Error(m.error || 'Request failed'));
      } else if (m.event) emit(m.event, m.data);
    });
  }

  window.host = {
    real: !!wv,
    call(cmd, args) {
      if (!wv) return Preview.call(cmd, args || {}, emit);
      const id = String(++seq);
      return new Promise((res, rej) => { pending.set(id, { res, rej }); wv.postMessage({ id, cmd, args: args || {} }); });
    },
    on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); }
  };

  /* ---------------- preview mock (browser only) ---------------- */
  const Preview = (() => {
    const KEY = 'rs_preview';
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
    let db = load();
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
    const started = Date.now();
    let unlocked = false, verified = false;
    const preview = { pid: 0, started: 0 };
    function activate(k) {
      if (k !== '103011') throw new Error('That license is not valid.');
      if (!unlocked) { db.activations = (db.activations || 0) + 1; db.lastAct = Date.now(); }
      unlocked = true;
      db.licenses = db.licenses || [];
      let e = db.licenses.find(l => l.key === k);
      if (!e) db.licenses.push(e = { id: Math.random().toString(36).slice(2, 10), key: k, uses: 0 });
      e.uses++; e.last = Date.now(); db.remember = true; save();
      return true;
    }
    const fakeRbx = p => /robloxplayerbeta\.exe$/i.test(p) || /roblox/i.test(p)
      ? { path: p, found: true, exe: 'C:\\Users\\yarts\\AppData\\Local\\Roblox\\Versions\\version-preview\\RobloxPlayerBeta.exe', version: 'version-preview', icon: null }
      : { path: p, found: false, message: p ? 'RobloxPlayerBeta.exe wasn\'t found there.' : '' };
    const key = d => d.toISOString().slice(0, 10);
    function demoDays() {
      const days = {};
      for (let i = 29; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        if (Math.random() < .2) continue;
        days[key(d)] = Math.round((15 + Math.random() * 120) * 60);
      }
      return days;
    }
    function demoLaunches() {
      const l = {};
      for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); if (Math.random() < .55) l[key(d)] = 1 + Math.floor(Math.random() * 5); }
      return l;
    }
    function state() {
      return {
        installed: !!db,
        account: db && db.account,
        windows: { user: 'yarts', machine: 'DESKTOP-PREVIEW' },
        system: { os: 'Windows 11 Pro 24H2', cpu: 'Preview CPU', cores: 16, ram: '32 GB', gpu: 'Preview GPU', display: '2560 × 1440', disk: '412 GB free of 931 GB', deviceId: 'RS-PREV-0001' },
        roblox: db && db.roblox ? db.roblox : null,
        keyUnlocked: unlocked || !!(db && db.remember && (unlocked = true)),
        licenseRemembered: !!(db && db.remember),
        stats: db ? { days: db.days, sessions: db.sessions, longest: 5400, sessionStart: started, launches: db.launches || {}, activations: db.activations || 0 } : null,
        install: { path: 'C:\\Users\\yarts\\AppData\\Local\\Rockstar', version: '1.0.0', installedOn: db ? db.account.created : 0, runningInstalled: false,
          desktop: db ? db.desktop : false, startMenu: !!db, startup: db ? db.startup : false }
      };
    }
    return {
      async call(cmd, a, emit) {
        await new Promise(r => setTimeout(r, 60));
        switch (cmd) {
          case 'state': return state();
          case 'stats': return state().stats;
          case 'install': {
            const steps = ['Creating install folder', 'Copying Rockstar.exe', 'Copying Microsoft.Web.WebView2.Core.dll', 'Copying WebUI\\launcher\\index.html',
              'Copying WebUI\\portal\\index.html', 'Creating your account', 'Adding Start menu shortcut', 'Adding desktop shortcut', 'Registering in Apps & features'];
            for (let i = 0; i < steps.length; i++) { emit('installProgress', { pct: Math.round((i + 1) / (steps.length + 1) * 100), msg: steps[i] }); await new Promise(r => setTimeout(r, 380)); }
            db = { account: { name: a.name, avatar: '#d6a650', created: Date.now(), prefs: { motion: true, h24: false, rememberBrowser: true, lastBrowser: null } },
              days: demoDays(), launches: demoLaunches(), activations: 9, sessions: 12, rbxplay: demoDays(), rbxsessions: 18, desktop: a.desktop, startup: a.startup };
            save(); emit('installProgress', { pct: 100, msg: 'Installation complete', done: true });
            return state();
          }
          case 'saveAccount': Object.assign(db.account, { name: a.name, avatar: a.avatar }); Object.assign(db.account.prefs, a.prefs); save(); return state();
          case 'setDesktopShortcut': db.desktop = a.on; save(); return state().install;
          case 'setStartup': db.startup = a.on; save(); return state().install;
          case 'unlock': return activate(a.key);
          case 'activateSaved': return activate(((db.licenses || []).find(l => l.id === a.id) || {}).key);
          case 'licenseSuggestions': return (db.licenses || []).filter(l => l.key.toLowerCase().startsWith((a.prefix || '').toLowerCase()))
              .sort((x, y) => y.uses - x.uses || y.last - x.last).slice(0, 5).map(l => ({ id: l.id, masked: '•'.repeat(l.key.length - 2) + l.key.slice(-2), uses: l.uses, lastUsed: l.last }));
          case 'removeLicense': db.licenses = (db.licenses || []).filter(l => l.id !== a.id); save(); return true;
          case 'forgetLicense': db.remember = false; unlocked = false; save(); return true;
          case 'setRobloxPath': db.roblox = fakeRbx(a.path); save(); return db.roblox;
          case 'checkRoblox': return db.roblox;
          case 'browseRoblox': return 'C:\\Users\\yarts\\AppData\\Local\\Roblox\\Versions';
          case 'launchRoblox': {
            if (!unlocked) throw new Error('Activate your license first.');
            if (!db.roblox || !db.roblox.found) throw new Error('Set the Roblox location first.');
            const k = key(new Date()); db.launches = db.launches || {}; db.launches[k] = (db.launches[k] || 0) + 1; db.lastLaunch = Date.now();
            db.rbxsessions = (db.rbxsessions || 0) + 1; preview.pid = 10000 + Math.floor(Math.random() * 40000); preview.started = 0; save();
            const step = (ms, stage, msg) => setTimeout(() => emit('launchStep', { stage, msg }), ms);
            step(0, 'info', 'Found RobloxPlayerBeta.exe (94.2 MB, updated 2026-12-18 09:41)');
            step(5, 'info', 'File version 0.655.0.6550806');
            step(40, 'info', 'Windows started it as PID ' + preview.pid);
            step(900, 'process', 'Roblox process is running, PID ' + preview.pid);
            step(900, 'process', 'Waiting for its window');
            setTimeout(() => {   // the runner takes a moment to bring up the Roblox window
              preview.started = Date.now();
              emit('robloxStarted', { pid: preview.pid, started: preview.started, title: 'Roblox' });
            }, 2600);
            return { runner: 'RockstarRunner.exe', version: db.roblox.version, fileVersion: '0.655.0.6550806', folder: db.roblox.exe.replace(/\\[^\\]+$/, ''), sessionId: 'RS' + (100000 + (started % 900000)) };
          }
          case 'robloxStats': return { days: db.rbxplay || {}, sessions: db.rbxsessions || 0, longest: 7200, lastPlay: db.lastLaunch,
            playing: !!preview.started, pid: preview.pid || 0, started: preview.started || 0 };
          case 'copyLicense': if (!verified || !unlocked) throw new Error('Verify with Windows first.'); try { await navigator.clipboard.writeText('103011'); } catch (e) {} return true;
          case 'verifyWindows': await new Promise(r => setTimeout(r, 700)); verified = true; return true;
          case 'session':
            if (!verified) throw new Error('Verify with Windows first.');
            return { sessionId: 'RS' + (100000 + (started % 900000)), sessionStart: started, windows: 'Windows 11 Pro 24H2', build: '26100.2605', device: 'DESKTOP-PREVIEW', user: 'yarts',
              roblox: db.roblox && db.roblox.found ? { found: true, name: 'RobloxPlayerBeta.exe', version: db.roblox.version, fileVersion: '0.655.0.6550806', folder: db.roblox.exe.replace(/\\[^\\]+$/, ''), icon: null } : { found: false, message: 'Set the Roblox location on the home screen.' },
              license: { active: unlocked, key: unlocked ? '103011' : null, activatedAt: db.lastAct || 0 }, lastFile: db.lastFile, lastLaunch: db.lastLaunch };
          case 'signOut': localStorage.removeItem(KEY); db = null; unlocked = false; verified = false; return true;
          case 'uninstall': localStorage.removeItem(KEY); setTimeout(() => location.reload(), 800); return true;
          default: return null;   // drag/minimize/close/openFolder do nothing in preview
        }
      }
    };
  })();
})();
