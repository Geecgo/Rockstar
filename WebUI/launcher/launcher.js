/* ROCKSTAR launcher UI */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = n => (n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const AVATARS = ['#d6a650', '#c9c9d1', '#7aa2f7', '#9d7cd8', '#73c991', '#e0787a', '#5fb3b3', '#d08770'];
  let S = null;            // full state from the app
  let selected = null, range = 14;

  /* ---------------- window chrome ---------------- */
  $('titlebar').addEventListener('mousedown', e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    host.call('drag');
  });
  const effectsOn = () => !(S && S.account && S.account.prefs && S.account.prefs.motion === false);
  // minimize: a star pops in the middle of the window and drops toward the taskbar
  $('minBtn').onclick = async () => {
    if (effectsOn()) {
      const star = document.createElement('div');
      star.className = 'pop-star';
      star.innerHTML = RS.starSVG();
      document.body.appendChild(star);
      document.body.classList.add('minimizing');
      setTimeout(() => RS.burst(innerWidth / 2, innerHeight / 2, 34), 170);
      await RS.wait(520);
      star.remove();
    }
    await host.call('minimize');
    setTimeout(() => document.body.classList.remove('minimizing'), 350);
  };
  // close: the window shrinks away; the app then shows the star goodbye on the desktop
  $('closeBtn').onclick = async () => {
    if (effectsOn()) { document.body.classList.add('closing'); await RS.wait(320); }
    await host.call('close');
    if (!host.real) setTimeout(() => document.body.classList.remove('closing'), 900);   // preview only
  };

  /* ---------------- boot ---------------- */
  RS.mountAll();
  RS.sky();
  const titleSvg = $('titleMark').querySelector('.slot svg');
  $('titleMark').classList.add('phys');
  const titleStar = new RS.StarBody(titleSvg);
  titleStar.cruise = titleStar.omega = 40;
  let launchMethod = localStorage.getItem('rs_launch_method') || 'console';
  let loadT2 = 0, logStart = 0;
  (async function boot() {
    const statePromise = host.call('state');
    const star = $('bootMark').querySelector('.slot svg');
    await RS.cometStrike(star, { delay: 1150 });                 // comet hits the star, star spins down
    $('bootLoader').classList.add('on');
    const [st] = await Promise.all([statePromise, RS.runLoader({
      bar: $('bootBar'), pct: $('bootPct'), label: $('bootLabel'), duration: 2300,
      stages: ['Starting', 'Reading this PC', 'Checking your account', 'Loading', 'Ready']
    })]);
    S = st;
    S.installed ? enterHome() : enterInstall();
  })().catch(err => { $('bootLabel').textContent = 'Error: ' + err.message; });

  /* ---------------- install ---------------- */
  const instOpts = { desktop: true, startMenu: true, startup: false };
  function enterInstall() {
    $('instName').value = S.windows.user;
    $('instWho').textContent = `${S.windows.user} on ${S.windows.machine}`;
    $('instAv').textContent = initials(S.windows.user);
    $('instPath').textContent = S.install.path;
    $('instPath').title = S.install.path;
    document.querySelectorAll('[data-opt]').forEach(sw => {
      sw.classList.toggle('on', instOpts[sw.dataset.opt]);
      sw.onclick = e => { e.preventDefault(); instOpts[sw.dataset.opt] = !instOpts[sw.dataset.opt]; sw.classList.toggle('on', instOpts[sw.dataset.opt]); };
    });
    $('instName').oninput = () => { $('instAv').textContent = initials($('instName').value || S.windows.user); };
    RS.show('install');
    setTimeout(() => $('instName').select(), 650);
  }
  $('instName').addEventListener('keydown', e => { if (e.key === 'Enter') $('instBtn').click(); });

  host.on('installProgress', p => {
    $('instBar').style.width = p.pct + '%';
    $('instPct').textContent = p.pct + '%';
    $('instStep').textContent = p.msg;
    const log = $('instLog');
    log.querySelectorAll('.cur').forEach(d => d.classList.remove('cur'));
    const line = document.createElement('div');
    line.textContent = p.msg; line.className = p.done ? 'ok' : 'cur';
    log.appendChild(line);
    while (log.children.length > 9) log.firstChild.remove();
  });

  $('instBtn').onclick = async () => {
    const name = $('instName').value.trim();
    if (!name) { const c = $('instName'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); c.focus(); return; }
    $('instForm').hidden = true; $('instRun').hidden = false;
    $('instTitle').textContent = 'Installing';
    $('instLog').innerHTML = ''; $('instDone').hidden = true;
    try {
      S = await host.call('install', { name, desktop: instOpts.desktop, startMenu: instOpts.startMenu, startup: instOpts.startup });
      $('instTitle').textContent = 'ROCKSTAR is installed';
      $('instDone').textContent = 'Continue';
      $('instDone').hidden = false;
      $('instDone').onclick = enterHome;
    } catch (err) {
      $('instTitle').textContent = 'Install failed';
      const line = document.createElement('div'); line.className = 'err'; line.textContent = err.message; $('instLog').appendChild(line);
      $('instDone').textContent = 'Back';
      $('instDone').hidden = false;
      $('instDone').onclick = () => { $('instRun').hidden = true; $('instForm').hidden = false; };
    }
  };

  /* ---------------- home ---------------- */
  function enterHome() {
    document.body.classList.add('in-app');
    $('profileBtn').hidden = false;
    applyAccount();
    initLaunch();
    renderStats();
    clock(); setInterval(clock, 1000);
    setInterval(refreshStats, 30000);
    RS.show('home');
    showAnnouncement();
  }

  function showAnnouncement() { $('announce').classList.add('on'); }

  function applyAccount() {
    const a = S.account;
    document.body.classList.toggle('no-motion', !a.prefs.motion);
    for (const id of ['avSm', 'acAv']) { $(id).textContent = initials(a.name); $(id).style.setProperty('--av', a.avatar); }
    $('nameSm').textContent = a.name;
    $('helloName').textContent = a.name;
    $('helloSub').textContent = `Signed in to Windows as ${S.windows.user} on ${S.windows.machine}`;
  }

  function clock() {
    const now = new Date(), h = now.getHours();
    const part = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const date = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    const time = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: !S.account.prefs.h24 });
    $('today').textContent = `${part} · ${date} · ${time}`;
    if (S.stats) $('tSession').textContent = clockDur((Date.now() - S.stats.sessionStart) / 1000);
  }

  /* ---------------- launch: key + Roblox location ---------------- */
  let keyOk = false, rbx = null;

  function initLaunch() {
    rbx = S.roblox || null;
    keyOk = !!S.keyUnlocked;
    $('pathIn').value = (rbx && rbx.path) || '';
    paintKey(); paintPath(); paintLaunch(); buildMethod();
  }

  function paintKey() {
    $('keyChip').textContent = keyOk ? 'Activated' : 'Not activated';
    $('keyChip').className = 'chip' + (keyOk ? ' ok' : '');
    $('stepKey').classList.toggle('done', keyOk);
    $('keyIn').disabled = $('keyBtn').disabled = keyOk;
    if (keyOk) {
      $('keyIn').value = '••••••';
      $('keyMsg').className = 'msg';
      $('keyMsg').innerHTML = 'License activated and remembered on this PC. <button class="linkbtn" id="forgetLic">Forget</button>';
      $('forgetLic').onclick = forgetLicense;
      hideSuggest();
    } else if ($('keyIn').disabled === false && $('keyIn').value === '••••••') {
      $('keyIn').value = '';
    }
  }
  function paintPath() {
    const found = !!(rbx && rbx.found), set = !!(rbx && rbx.path);
    $('pathChip').textContent = found ? 'Found' : set ? 'Not found' : 'Not set';
    $('pathChip').className = 'chip' + (found ? ' ok' : set ? ' bad' : '');
    $('stepPath').classList.toggle('done', found);
    $('found').hidden = !found;
    if (found) {
      $('rbxIcon').src = rbx.icon || '';
      $('rbxIcon').style.display = rbx.icon ? '' : 'none';
      $('rbxVer').textContent = rbx.version || rbx.exe;
      $('found').title = rbx.exe;
    }
    $('pathMsg').className = 'msg' + (set && !found ? ' err' : '');
    $('pathMsg').textContent = found ? rbx.exe : set ? rbx.message : 'Paste the folder Roblox is in, or the full path to RobloxPlayerBeta.exe.';
  }
  function buildMethod() {
    const box = $('launchMethod'); if (!box) return;
    const star = $('lmStar'); if (star && !star.innerHTML) star.innerHTML = RS.starSVG();
    box.querySelectorAll('.lm').forEach(b => {
      b.classList.toggle('on', b.dataset.method === launchMethod);
      b.onclick = () => {
        launchMethod = b.dataset.method;
        try { localStorage.setItem('rs_launch_method', launchMethod); } catch (e) {}
        box.querySelectorAll('.lm').forEach(x => x.classList.toggle('on', x === b));
      };
    });
  }
  function showLoading(info) {
    // the logo is the icon inside the user's own RobloxPlayerBeta.exe
    const box = $('ovStar'); box.textContent = '';
    if (rbx && rbx.icon) {
      const img = new Image(); img.className = 'rbx-logo'; img.alt = 'Roblox'; img.src = rbx.icon;
      box.appendChild(img);
    } else {
      box.innerHTML = '<svg class="rbx-none" style="animation:none;filter:none" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 8.5h18" stroke="currentColor" stroke-width="1.5"/></svg>';
    }
    $('ovSession').textContent = info.sessionId || 'Not available';
    // the version is the last folder in the path, e.g. ...\\Versions\\version-0123456789abcdef
    $('ovVersion').textContent = (info.folder || '').split(/[\\/]/).filter(Boolean).pop() || info.version || 'Not available';
    $('ovPath').textContent = info.folder || 'Not available';
    if (!logSeen) { $('ovTitle').textContent = 'Opening Roblox'; $('ovSub').textContent = 'Starting RobloxPlayerBeta\u2026'; }
    $('overlay').classList.add('on', 'loading');
    clearTimeout(loadT2);
    loadT2 = setTimeout(() => { hideLoading(); $('launchBtn').classList.remove('spin'); RS.toast('Still waiting for Roblox to open\u2026', 4000); paintLaunch(); }, 90000);
  }
  function hideLoading() { clearTimeout(loadT2); $('overlay').classList.remove('on', 'loading'); }

  // advanced output: real launch events from the app, timed from the click on Launch
  let logSeen = false;             // true once Windows shows the Roblox process
  function logReset() { logStart = performance.now(); logSeen = false; $('ovLog').textContent = ''; }
  function logLine(msg) {
    const box = $('ovLog'), row = document.createElement('div'), t = document.createElement('time'), m = document.createElement('span');
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 24;
    t.textContent = '+' + ((performance.now() - logStart) / 1000).toFixed(1) + 's';
    m.textContent = msg;
    row.append(t, m); box.appendChild(row);
    if (atEnd) box.scrollTop = box.scrollHeight;
  }
  host.on('launchStep', d => {
    logLine(d.msg);
    if (d.stage === 'process' && !logSeen) {
      logSeen = true;
      $('ovTitle').textContent = 'Initializing ROCKSTAR';
      $('ovSub').textContent = 'Waiting for the Roblox window\u2026';
    }
  });
  function setAdvanced(open) {
    $('ovMore').setAttribute('aria-expanded', open);
    $('ovAdv').classList.toggle('open', open);
    $('ovLog').scrollTop = $('ovLog').scrollHeight;
    try { localStorage.setItem('rs_launch_adv', open ? '1' : ''); } catch (e) {}
  }
  $('ovMore').onclick = () => setAdvanced($('ovMore').getAttribute('aria-expanded') !== 'true');
  setAdvanced(localStorage.getItem('rs_launch_adv') === '1');

  function paintLaunch() {
    const btn = $('launchBtn'), ready = keyOk && rbx && rbx.found;
    btn.disabled = !ready;
    btn.classList.toggle('locked', !keyOk);
    $('launchLabel').textContent = !keyOk ? 'Locked' : !(rbx && rbx.found) ? 'Set Roblox location' : 'Launch';
    $('launchHint').textContent = !keyOk ? 'Enter your license to unlock' : !(rbx && rbx.found) ? 'Point ROCKSTAR at RobloxPlayerBeta.exe' : 'Ready to launch';
  }

  async function unlock(savedId) {
    const key = $('keyIn').value.trim();
    if (!savedId && !key) { shake($('keyIn')); return; }
    $('keyBtn').disabled = true;
    hideSuggest();
    try {
      await host.call(savedId ? 'activateSaved' : 'unlock', savedId ? { id: savedId } : { key });
      keyOk = true; paintKey(); paintLaunch();
      RS.toast('License activated');
    } catch (err) {
      $('keyMsg').className = 'msg err'; $('keyMsg').textContent = err.message;
      $('keyIn').select(); shake($('keyIn'));
      $('keyBtn').disabled = false;
    }
  }
  async function forgetLicense() {
    await host.call('forgetLicense');
    keyOk = false;
    $('keyIn').disabled = $('keyBtn').disabled = false;
    $('keyIn').value = '';
    $('keyMsg').className = 'msg'; $('keyMsg').textContent = 'License forgotten. It will still show in suggestions until you remove it.';
    paintKey(); paintLaunch();
  }

  /* ----- license suggestions: saved licenses, most used first ----- */
  let sugg = [], hi = -1, suggSeq = 0;
  const ago = ms => {
    if (!ms) return '';
    const d = Math.floor((Date.now() - ms) / 864e5);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? d + ' days ago' : new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };
  async function showSuggest() {
    if (keyOk) return;
    const seq = ++suggSeq;
    let list = [];
    try { list = await host.call('licenseSuggestions', { prefix: $('keyIn').value }); } catch (e) {}
    if (seq !== suggSeq || keyOk || document.activeElement !== $('keyIn')) return;
    sugg = list; hi = -1;
    if (!list.length) return hideSuggest();
    $('keySuggest').innerHTML = '<div class="sg-head">Most used licenses</div>' + list.map((x, i) => `
      <button class="sg" role="option" data-i="${i}">
        <span class="sg-ico"><svg width="13" height="13" viewBox="0 0 16 16"><circle cx="5.5" cy="10.5" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7.7 8.3 13 3m-2 2 1.6 1.6M9.6 6.4l1.3 1.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span>
        <span class="sg-main"><span class="sg-key">${esc(x.masked)}</span><span class="sg-meta">Used ${x.uses} ${x.uses === 1 ? 'time' : 'times'} · ${esc(ago(x.lastUsed))}</span></span>
        <span class="sg-x" data-x="${i}" title="Remove from suggestions">✕</span>
      </button>`).join('');
    $('keySuggest').hidden = false;
    $('keyIn').setAttribute('aria-expanded', 'true');
  }
  function hideSuggest() { $('keySuggest').hidden = true; $('keyIn').setAttribute('aria-expanded', 'false'); hi = -1; }
  function highlight(i) {
    hi = i;
    $('keySuggest').querySelectorAll('.sg').forEach(b => b.classList.toggle('hi', +b.dataset.i === i));
  }
  // mousedown (not click) so picking a suggestion happens before the input loses focus
  $('keySuggest').addEventListener('mousedown', async e => {
    e.preventDefault();
    const x = e.target.closest('[data-x]');
    if (x) {
      await host.call('removeLicense', { id: sugg[+x.dataset.x].id });
      showSuggest(); return;
    }
    const b = e.target.closest('.sg');
    if (b) unlock(sugg[+b.dataset.i].id);
  });
  $('keyIn').addEventListener('focus', showSuggest);
  $('keyIn').addEventListener('input', showSuggest);
  $('keyIn').addEventListener('blur', () => setTimeout(hideSuggest, 120));
  $('keyIn').addEventListener('keydown', e => {
    const open = !$('keySuggest').hidden && sugg.length;
    if (e.key === 'ArrowDown' && open) { e.preventDefault(); highlight((hi + 1) % sugg.length); }
    else if (e.key === 'ArrowUp' && open) { e.preventDefault(); highlight((hi - 1 + sugg.length) % sugg.length); }
    else if (e.key === 'Escape') hideSuggest();
    else if (e.key === 'Enter') { e.preventDefault(); open && hi >= 0 ? unlock(sugg[hi].id) : unlock(); }
  });
  $('keyBtn').onclick = () => unlock();

  async function setPath(path) {
    $('pathMsg').className = 'msg'; $('pathMsg').textContent = 'Looking for RobloxPlayerBeta.exe…';
    try { rbx = await host.call('setRobloxPath', { path }); }
    catch (err) { rbx = { path, found: false, message: err.message }; }
    paintPath(); paintLaunch();
  }
  $('pathIn').addEventListener('change', () => setPath($('pathIn').value.trim()));
  $('pathIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('pathIn').blur(); });
  $('browseBtn').onclick = async () => {
    const picked = await host.call('browseRoblox');
    if (picked) { $('pathIn').value = picked; setPath(picked); }
  };

  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

  // ---- Roblox session tab + stats modal ----
  let roblox = null;              // { pid, started, title } while a Roblox window is open

  host.on('robloxStarted', d => {
    roblox = d;
    hideLoading();
    $('rtab').classList.remove('ended');
    $('rtabName').textContent = d.title || 'Roblox';
    $('rtabSub').textContent = 'PID ' + d.pid;
    $('rtabs').hidden = false;
    const btn = $('launchBtn');
    btn.classList.remove('waiting', 'spin', 'ring-off', 'struck', 'armed', 'busy');
    btn.classList.add('launched');
    $('launchLabel').textContent = 'Roblox running';
    $('launchHint').textContent = 'PID ' + d.pid + ' \u00b7 click the tab for stats';
    RS.toast('Roblox launched \u00b7 PID ' + d.pid);
  });
  host.on('robloxEnded', d => {
    roblox = null;
    hideLoading();
    $('rtab').classList.add('ended');
    $('rtabSub').textContent = 'PID ' + d.pid + ' \u00b7 closed';
    if ($('rsess').classList.contains('on')) paintRoblox();
    const btn = $('launchBtn');
    btn.classList.remove('waiting', 'spin', 'ring-off', 'struck', 'busy');
    if (keyOk && rbx && rbx.found) {               // stay green and ready to launch again
      btn.classList.add('launched');
      btn.disabled = false;
      $('launchLabel').textContent = 'Launch again';
      $('launchHint').textContent = 'Roblox closed \u00b7 ready to launch again';
    } else {
      btn.classList.remove('launched');
      paintLaunch();
    }
  });
  host.on('robloxClosedByOverlay', d => { RS.toast((d && d.msg) || 'Roblox was closed because you closed ROCKSTAR.', 5000); });

  $('launchBtn').onclick = async () => {
    const btn = $('launchBtn');
    if (btn.disabled) return;
    btn.classList.add('busy');
    btn.classList.remove('launched');
    $('launchHint').textContent = launchMethod === 'direct' ? 'Opening Roblox\u2026' : 'Starting the runner\u2026';
    logReset(); logLine('Launch requested');
    let res;
    try {
      res = await host.call('launchRoblox', { method: launchMethod });
    } catch (err) {
      btn.classList.remove('busy'); shake(btn); paintLaunch();
      $('launchHint').textContent = err.message;
      return;
    }
    if (launchMethod === 'direct') {
      // launcher-driven launch: show the loading panel until the Roblox window appears
      if (roblox) { btn.classList.remove('busy'); return; }   // window was already open, nothing to wait for
      btn.classList.remove('busy'); btn.classList.add('spin');
      $('launchLabel').textContent = 'Waiting for Roblox';
      $('launchHint').textContent = 'Opening Roblox' + (res.version ? ' \u00b7 ' + res.version : '') + '\u2026';
      showLoading(res);
      return;
    }
    // the star spins up and fires a comet at the button; the ring fills as it flies in
    const r = btn.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const CHARGE = 1000, FLIGHT = 720, arc = $('ringArc');
    btn.classList.add('waiting', 'ring-off');
    $('launchLabel').textContent = 'Starting';
    const slot = titleSvg.parentNode;
    slot.classList.add('charging');
    titleStar.spinUp(1800);
    await RS.wait(CHARGE);
    const sr = slot.getBoundingClientRect(), sx = sr.left + sr.width / 2, sy = sr.top + sr.height / 2;
    const m = Math.hypot(cx - sx, cy - sy) || 1;
    titleStar.fire((cx - sx) / m, (cy - sy) / m);
    slot.classList.remove('charging');
    btn.classList.remove('ring-off');
    arc.style.strokeDashoffset = '50.27';
    const t0 = performance.now();
    let filling = true;
    (function ring(now) {
      const k = Math.min(1, (now - t0) / FLIGHT), e = Math.pow(k, 1.7);
      arc.style.strokeDashoffset = (50.27 * (1 - e)).toFixed(2);
      if (filling && k < 1) requestAnimationFrame(ring);
    })(t0);
    await RS.cometTo(cx, cy, { from: { x: sx, y: sy }, duration: FLIGHT });
    filling = false;
    arc.style.strokeDashoffset = '0';
    btn.classList.add('struck');
    $('launchCard').classList.add('rumble');
    setTimeout(() => $('launchCard').classList.remove('rumble'), 700);
    // hit: now wait for the Roblox window (the robloxStarted event finishes this)
    btn.classList.add('spin');
    arc.style.strokeDashoffset = '36';
    $('launchLabel').textContent = 'Waiting for Roblox';
    $('launchHint').textContent = 'Opening Roblox' + (res.version ? ' \u00b7 ' + res.version : '') + '\u2026';
  };

  // ---- Roblox session modal ----
  let rsTimer = null, rsData = null;
  $('rtab').onclick = openRoblox;
  $('rsClose').onclick = () => { $('rsess').classList.remove('on'); clearInterval(rsTimer); rsTimer = null; };
  $('rsess').addEventListener('mousedown', e => { if (e.target === $('rsess')) $('rsClose').onclick(); });

  async function openRoblox() {
    await paintRoblox();
    $('rsess').classList.add('on');
    clearInterval(rsTimer);
    rsTimer = setInterval(tickRoblox, 1000);
    tickRoblox();
  }
  async function paintRoblox() {
    try { rsData = await host.call('robloxStats'); } catch (e) { return; }
    const st = rsData;
    const live = st.playing && st.started;
    $('rsPid').textContent = 'PID ' + (st.pid || '—');
    $('rsStatus').className = 'status-pill' + (live ? '' : ' ended');
    $('rsStatus').querySelector('span').textContent = live ? 'Running' : 'Closed';
    $('rsStarted').textContent = live ? 'Started ' + new Date(st.started).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Not running';
    const all = Object.values(st.days || {}).reduce((a, b) => a + b, 0);
    $('rsToday').textContent = fmtDur((st.days || {})[dkey(new Date())] || 0);
    $('rsAll').textContent = fmtDur(all);
    $('rsSessions').textContent = st.sessions || 0;
    const data = series(st.days, 14);
    requestAnimationFrame(() => barChart($('rsChart'), data, 'time'));
  }
  function tickRoblox() {
    if (!rsData) return;
    const live = rsData.playing && rsData.started;
    const secs = live ? (Date.now() - rsData.started) / 1000 : 0;
    $('rsTimer').textContent = clockDur(secs);
    $('rsNow').textContent = clockDur(secs);
    if (!live) { clearInterval(rsTimer); rsTimer = null; }
  }

  /* ---------------- stats ---------------- */
  const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fmtDur = s => { s = Math.round(s); if (s < 60) return s ? '<1m' : '0m'; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : `${m}m`; };
  const clockDur = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  async function refreshStats() { try { S.stats = await host.call('stats'); renderStats(); } catch (e) {} }
  function renderStats() {
    const st = S.stats, all = Object.values(st.days).reduce((a, b) => a + b, 0);
    $('tToday').textContent = fmtDur(st.days[dkey(new Date())] || 0);
    $('tWeek').textContent = fmtDur(series(st.days, 7).reduce((a, x) => a + x.v, 0));
    $('tAll').textContent = fmtDur(all);
    drawChart();
  }
  document.querySelectorAll('#range button').forEach(b => b.onclick = () => {
    range = +b.dataset.d;
    document.querySelectorAll('#range button').forEach(x => x.classList.toggle('on', x === b));
    drawChart();
  });
  new ResizeObserver(() => S && S.stats && drawChart()).observe($('chart'));

  function nice(v, integer) {
    if (v <= 0) return integer ? { step: 1, max: 4 } : { step: 15, max: 60 };
    const raw = v / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
    let step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
    if (integer) step = Math.max(1, Math.ceil(step));
    return { step, max: step * Math.ceil(v / step) };
  }
  function series(map, n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); out.push({ d, v: (map && map[dkey(d)]) || 0, today: i === 0 }); }
    return out;
  }
  /* One bar chart used everywhere. kind 'time' = seconds (shown as m/h), kind 'count' = whole numbers. */
  function barChart(el, data, kind) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return {};
    const maxV = Math.max(...data.map(x => x.v));
    const hours = kind === 'time' && maxV >= 7200, unit = kind === 'time' ? (hours ? 3600 : 60) : 1;
    const { step, max } = nice(maxV / unit, kind === 'count');
    const L = 40, R = 6, T = 10, B = 24, pw = W - L - R, ph = H - T - B;
    const band = pw / data.length, bw = Math.max(4, Math.min(26, band * .62));
    const y = v => T + ph - (v / max) * ph;
    const suffix = kind === 'time' ? (hours ? 'h' : 'm') : '';
    const fmt = v => kind === 'time' ? fmtDur(v) : (v + (v === 1 ? ' launch' : ' launches'));
    let svg = `<svg viewBox="0 0 ${W} ${H}"><g class="grid">`;
    for (let v = 0; v <= max + 1e-9; v += step) svg += `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`;
    svg += '</g><g class="axis">';
    for (let v = 0; v <= max + 1e-9; v += step) svg += `<text x="${L - 10}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${+v.toFixed(1)}${suffix}</text>`;
    const every = data.length <= 7 ? 1 : data.length <= 14 ? 2 : 5;
    data.forEach((x, i) => {
      if ((data.length - 1 - i) % every) return;
      const lbl = data.length <= 7 ? x.d.toLocaleDateString(undefined, { weekday: 'short' }) : x.d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      svg += `<text x="${(L + band * i + band / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(x.today ? 'Today' : lbl)}</text>`;
    });
    svg += '</g><g>';
    data.forEach((x, i) => {
      const v = x.v / unit; if (v <= 0) return;
      const cx = L + band * i + band / 2, x0 = cx - bw / 2, top = y(v), base = T + ph, h = base - top, r = Math.min(4, bw / 2, h);
      svg += `<path class="bar-m${x.today ? ' today' : ''}" data-i="${i}" d="M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + bw - r}Q${x0 + bw},${top} ${x0 + bw},${top + r}V${base}Z"/>`;
    });
    svg += '</g><g>';
    data.forEach((x, i) => svg += `<rect data-i="${i}" x="${L + band * i}" y="${T}" width="${band}" height="${ph}" fill="transparent"/>`);
    svg += '</g></svg>';
    el.innerHTML = svg + '<div class="tip"></div>';
    const tip = el.querySelector('.tip');
    el.querySelectorAll('rect[data-i]').forEach(r => {
      r.onmouseenter = () => {
        const i = +r.dataset.i, x = data[i];
        el.classList.add('hovering');
        el.querySelectorAll('.bar-m').forEach(b => b.classList.toggle('hot', +b.dataset.i === i));
        tip.innerHTML = `<span>${esc(x.d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}</span><b>${esc(fmt(x.v))}</b>`;
        tip.style.left = Math.min(W - 70, Math.max(70, L + band * i + band / 2)) + 'px';
        tip.style.top = (y(x.v / unit) - 8) + 'px';
        tip.style.opacity = 1;
      };
      r.onmouseleave = () => { el.classList.remove('hovering'); tip.style.opacity = 0; };
    });
    return { hours, maxV };
  }
  function drawChart() {
    const data = series(S.stats.days, range);
    const info = barChart($('chart'), data, 'time');
    const total = data.reduce((a, x) => a + x.v, 0);
    $('chartSub').textContent = (info.hours ? 'Hours' : 'Minutes') + ' per day';
    $('chartFoot').textContent = !info.maxV
      ? 'Your time in the launcher will show up here.'
      : `${fmtDur(total / data.length)} daily average · ${S.stats.sessions} sessions · longest ${fmtDur(S.stats.longest)}`;
  }

  /* ---------------- profile panel: Settings / Session / Usage ---------------- */
  let draft = null, tab = 'settings', uRange = 14, verified = false, sessTimer = null, sessData = null;

  function openAccount(which) {
    draft = JSON.parse(JSON.stringify(S.account));
    $('acName').textContent = S.account.name;
    $('acWho').textContent = `Windows user ${S.windows.user} · ${S.windows.machine}`;
    $('acNameIn').value = draft.name;
    $('acSw').innerHTML = AVATARS.map(c => `<button class="sw" style="--c:${c}" data-c="${c}"></button>`).join('');
    $('acSw').querySelectorAll('.sw').forEach(s => s.onclick = () => { draft.avatar = s.dataset.c; paint(); });
    document.querySelectorAll('[data-pref]').forEach(sw => sw.onclick = () => { draft.prefs[sw.dataset.pref] = !draft.prefs[sw.dataset.pref]; paint(); });
    const sys = S.system, inst = S.install;
    $('acSpecs').innerHTML = spec('Windows', sys.os) + spec('Device ID', sys.deviceId) + spec('Processor', sys.cpu, true) +
      spec('Graphics', sys.gpu, true) + spec('Memory', sys.ram) + spec('Display', sys.display) + spec('Storage', sys.disk, true);
    $('acInst').innerHTML = spec('Location', inst.path, true) + spec('Version', inst.version) +
      spec('Installed', inst.installedOn ? new Date(inst.installedOn).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');
    paintSys(); paint();
    showTab(which || 'settings');
    $('acct').classList.add('on');
  }
  const spec = (k, v, full) => `<div${full ? ' class="full"' : ''} title="${esc(v)}"><b>${esc(k)}</b>${esc(v == null || v === '' ? '—' : v)}</div>`;

  function showTab(name) {
    tab = name;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + name));
    $('setFoot').hidden = name !== 'settings';
    if (name === 'session') enterSession();
    else stopSessionClock();
    if (name === 'usage') drawUsage();
  }
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));

  function paint() {
    $('acSw').querySelectorAll('.sw').forEach(s => s.classList.toggle('on', s.dataset.c === draft.avatar));
    document.querySelectorAll('[data-pref]').forEach(sw => sw.classList.toggle('on', !!draft.prefs[sw.dataset.pref]));
    $('acAv').style.setProperty('--av', draft.avatar);
    $('acAv').textContent = initials($('acNameIn').value || draft.name);
  }
  function paintSys() {
    document.querySelector('[data-sys="desktop"]').classList.toggle('on', !!S.install.desktop);
    document.querySelector('[data-sys="startup"]').classList.toggle('on', !!S.install.startup);
  }
  // Windows integration toggles apply immediately (they change real shortcuts / startup entries)
  document.querySelectorAll('[data-sys]').forEach(sw => sw.onclick = async () => {
    const which = sw.dataset.sys, on = !S.install[which];
    try {
      S.install = await host.call(which === 'desktop' ? 'setDesktopShortcut' : 'setStartup', { on });
      RS.toast(which === 'desktop' ? (on ? 'Desktop shortcut added' : 'Desktop shortcut removed') : (on ? 'ROCKSTAR will start with Windows' : 'Removed from Windows startup'));
    } catch (e) { RS.toast(e.message, 4000); }
    paintSys();
  });
  $('acNameIn').addEventListener('input', paint);
  const closeAccount = () => { $('acct').classList.remove('on'); stopSessionClock(); hideSecret(); };
  $('profileBtn').onclick = () => openAccount('settings');
  $('acctClose').onclick = $('acCancel').onclick = closeAccount;
  $('acct').addEventListener('mousedown', e => { if (e.target === $('acct')) closeAccount(); });
  $('acSave').onclick = async () => {
    draft.name = $('acNameIn').value.trim() || S.account.name;
    try {
      S = Object.assign(S, await host.call('saveAccount', { name: draft.name, avatar: draft.avatar, prefs: draft.prefs }));
      applyAccount(); clock(); closeAccount(); RS.toast('Settings saved');
    } catch (e) { RS.toast(e.message, 4000); }
  };
  $('acFolder').onclick = () => host.call('openFolder');
  $('annOk').onclick = () => $('announce').classList.remove('on');
  $('announce').addEventListener('mousedown', e => { if (e.target === $('announce')) $('announce').classList.remove('on'); });
  $('acSignOut').onclick = () => ask('Sign out of ROCKSTAR?',
    'This signs you out and returns to setup. The app stays installed and your usage stats are kept.',
    'Sign out', async () => {
      try { await host.call('signOut'); location.reload(); }
      catch (e) { RS.toast(e.message, 4000); }
    });
  $('acUninstall').onclick = () => ask('Uninstall ROCKSTAR?',
    'This removes the app, its shortcuts, the Apps & features entry, and your account and stats from this PC. ROCKSTAR will close.',
    'Uninstall', async () => {
      closeAccount();
      $('ovStar').innerHTML = RS.starSVG();
      $('ovTitle').textContent = 'Uninstalling';
      $('ovSub').textContent = 'Removing ROCKSTAR from this PC…';
      $('overlay').classList.add('on');
      try { await host.call('uninstall'); } catch (e) { $('overlay').classList.remove('on'); RS.toast(e.message, 4500); }
    });

  /* ----- Session: Windows verification first ----- */
  async function enterSession() {
    $('verifyMsg').textContent = '';
    if (verified) { await loadSession(); return; }
    $('sessGate').hidden = false; $('sessBody').hidden = true;
  }
  $('verifyBtn').onclick = async () => {
    $('verifyBtn').disabled = true; $('verifyMsg').textContent = '';
    try {
      await host.call('verifyWindows');
      verified = true;
      $('tabs').classList.add('verified');
      await loadSession();
    } catch (e) { $('verifyMsg').textContent = e.message; }
    $('verifyBtn').disabled = false;
  };
  async function loadSession() {
    try { sessData = await host.call('session'); }
    catch (e) {   // verification expired (5 minutes): ask again
      verified = false; $('tabs').classList.remove('verified');
      $('sessGate').hidden = false; $('sessBody').hidden = true; return;
    }
    const d = sessData;
    $('sessGate').hidden = true; $('sessBody').hidden = false;
    $('sId').textContent = d.sessionId;
    $('sSince').textContent = 'Active';
    const row = (k, v, cls) => `<div class="r"><span>${esc(k)}</span><b${cls ? ` class="${cls}"` : ''}>${esc(v == null || v === '' ? '—' : v)}</b></div>`;
    const when = ms => ms ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
    // license
    const lic = d.license;
    setSecret(lic.active ? lic.key : null);
    $('sLicense').innerHTML = row('Status', lic.active ? 'Activated' : 'Not activated', lic.active ? 'ok' : 'dim') +
      row('Activated', when(lic.activatedAt)) + row('Last launch', when(d.lastLaunch)) +
      row('Last session file', d.lastFile ? d.lastFile.split('\\').pop() : '—', 'mono');
    // overview (date/time/uptime rows are kept live by the session clock)
    $('sOverview').innerHTML = row('Date', '—') + row('Time', '—') + row('Started', fmtTime(new Date(d.sessionStart))) + row('Uptime', '—');
    // roblox
    const r = d.roblox;
    $('sRbx').innerHTML = r.found
      ? row('Name', r.name) + row('Version', r.version, 'mono') + row('File version', r.fileVersion, 'mono') + row('Location', r.folder, 'mono')
      : row('Status', r.message || 'Set the Roblox location on the home screen.', 'dim');
    // windows
    $('sWin').innerHTML = row('Edition', d.windows) + row('Build', d.build, 'mono') + row('Device', d.device) + row('User', d.user);
    startSessionClock();
  }
  const fmtTime = dt => dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: !S.account.prefs.h24 });
  function startSessionClock() {
    stopSessionClock();
    const tick = () => {
      const now = new Date();
      const v = $('sOverview').querySelectorAll('.r b');
      if (v.length < 4) return;
      v[0].textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      v[1].textContent = fmtTime(now);
      v[3].textContent = clockDur((Date.now() - sessData.sessionStart) / 1000);
    };
    tick(); sessTimer = setInterval(tick, 1000);
  }
  function stopSessionClock() { clearInterval(sessTimer); sessTimer = null; }

  /* ----- license: dark text, lit only by a flashlight + magnifier that follows the cursor ----- */
  const LENS = 32, ZOOM = 1.55;
  function setSecret(key) {
    const f = $('secret');
    f.classList.toggle('none', !key);
    f.classList.remove('on');
    $('lfBase').textContent = key || 'Not activated';
    $('lfZoomText').textContent = key || '';
    $('lfHint').hidden = !key;
  }
  function hideSecret() { $('secret').classList.remove('on'); }
  $('secret').addEventListener('mousemove', e => {
    const f = $('secret');
    if (f.classList.contains('none')) return;
    const b = f.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    f.style.setProperty('--x', x + 'px'); f.style.setProperty('--y', y + 'px');
    f.classList.add('on');
    const lens = $('lfLens'), zoom = $('lfZoom');
    lens.style.left = (x - LENS) + 'px'; lens.style.top = (y - LENS) + 'px';
    // the zoom layer is a full-size copy of the field, scaled around the cursor and shifted into the lens
    zoom.style.width = b.width + 'px'; zoom.style.height = b.height + 'px';
    zoom.style.left = -(x - LENS) + 'px'; zoom.style.top = -(y - LENS) + 'px';
    zoom.style.transformOrigin = x + 'px ' + y + 'px';
    zoom.style.transform = 'scale(' + ZOOM + ')';
  });
  $('secret').addEventListener('mouseleave', hideSecret);
  // click the license to copy it (Windows clears it from the clipboard again after 30 seconds)
  $('secret').addEventListener('click', async () => {
    const f = $('secret');
    if (f.classList.contains('none')) return;
    try {
      await host.call('copyLicense');
      f.classList.add('copied');
      clearTimeout(f._c); f._c = setTimeout(() => f.classList.remove('copied'), 1600);
      RS.toast('License copied · clears from the clipboard in 30 seconds', 3200);
    } catch (e) { RS.toast(e.message, 4000); }
  });

  /* ----- Usage: license usage + menu usage ----- */
  document.querySelectorAll('#uRange button').forEach(b => b.onclick = () => {
    uRange = +b.dataset.d;
    document.querySelectorAll('#uRange button').forEach(x => x.classList.toggle('on', x === b));
    drawUsage();
  });
  async function drawUsage() {
    try { S.stats = await host.call('stats'); } catch (e) {}
    const st = S.stats, lic = series(st.launches, uRange), menu = series(st.days, uRange);
    $('uLaunch').textContent = lic.reduce((a, x) => a + x.v, 0);
    $('uAct').textContent = st.activations || 0;
    $('uMenu').textContent = fmtDur(menu.reduce((a, x) => a + x.v, 0));
    $('uSess').textContent = st.sessions || 0;
    requestAnimationFrame(() => {
      barChart($('uChartLic'), lic, 'count');
      const info = barChart($('uChartMenu'), menu, 'time');
      $('uMenuSub').textContent = 'Time in the launcher per day' + (info.hours ? ' (hours)' : ' (minutes)');
    });
  }

  function ask(title, text, yes, onYes) {
    $('cfTitle').textContent = title; $('cfText').textContent = text; $('cfYes').textContent = yes;
    $('confirm').classList.add('on');
    $('cfNo').onclick = () => $('confirm').classList.remove('on');
    $('cfYes').onclick = () => { $('confirm').classList.remove('on'); onYes(); };
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeAccount(); $('confirm').classList.remove('on'); } });
  document.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });
})();
