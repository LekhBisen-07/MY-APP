(() => {
  // ---- Brand settings (edit these before building) ----
  const BRAND = {
    testBuild: true,
    // Address of the data server. For remote users, use the tunnel address (https://...).
    serverUrl: 'http://localhost:8080',
    repoUrl: 'https://github.com/LekhBisen-07/MY-APP',
    releasesUrl: 'https://github.com/LekhBisen-07/MY-APP/releases'
  };

  const $ = id => document.getElementById(id);
  const els = {
    name: $('app-name'),
    badge: $('test-badge'),
    version: $('version'),
    theme: $('theme'),
    status: $('status'),
    pill: $('pill'),
    progress: $('progress'),
    check: $('check'),
    install: $('install'),
    openLog: $('open-log'),
    about: $('about'),
    year: $('year'),
    iName: $('i-name'),
    iVersion: $('i-version'),
    iPlatform: $('i-platform'),
    iElectron: $('i-electron'),
    iMode: $('i-mode'),
    serverPill: $('server-pill'),
    serverNote: $('server-note'),
    frame: $('data-frame'),
    offlineBox: $('offline-box'),
    retry: $('retry')
  };

  const store = {
    get(key, fallback) {
      try { return localStorage.getItem(key) || fallback; } catch (_) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, value); } catch (_) {}
    }
  };

  function cleanError(err) {
    return String(err && err.message ? err.message : err)
      .replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  }

  // ---- Theme ----
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  function applyTheme(pref) {
    const dark = pref === 'dark' || (pref === 'system' && systemDark.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  els.theme.value = store.get('theme', 'system');
  applyTheme(els.theme.value);
  els.theme.addEventListener('change', () => {
    store.set('theme', els.theme.value);
    applyTheme(els.theme.value);
  });
  systemDark.addEventListener('change', () => {
    if (els.theme.value === 'system') applyTheme('system');
  });

  // ---- Update status ----
  const mbps = bytes => (bytes / 1048576).toFixed(1);

  const HANDLERS = {
    checking:   ()  => ({ text: 'Checking for updates...', tone: 'info', pill: 'Checking' }),
    available:  d   => ({ text: `Version ${d.version} found. Downloading...`, tone: 'info', pill: 'Downloading' }),
    none:       d   => ({ text: `You are running the latest version (${d.version}).`, tone: 'ok', pill: 'Up to date' }),
    progress:   d   => ({
      text: `Downloading update... ${d.percent}%` + (d.speed ? ` (${mbps(d.speed)} MB/s)` : ''),
      tone: 'info',
      pill: 'Downloading'
    }),
    downloaded: d   => ({ text: `Version ${d.version} is ready. Restart to install.`, tone: 'ok', pill: 'Ready' }),
    error:      d   => ({ text: `Update check failed: ${d.message}`, tone: 'error', pill: 'Error' }),
    dev:        d   => ({ text: d.message, tone: 'neutral', pill: 'Dev mode' })
  };

  function handleStatus({ status, data }) {
    const handler = HANDLERS[status];
    if (!handler) return;

    const { text, tone, pill } = handler(data || {});
    els.status.textContent = text;
    els.status.classList.remove('pop');
    void els.status.offsetWidth;
    els.status.classList.add('pop');
    els.pill.textContent = pill;
    els.pill.dataset.tone = tone;

    const busy = status === 'checking' || status === 'available' || status === 'progress';
    els.check.disabled = busy;
    els.install.hidden = status !== 'downloaded';
    els.progress.hidden = status !== 'progress' && status !== 'downloaded';
    if (status === 'progress') els.progress.value = data.percent;
    if (status === 'downloaded') els.progress.value = 100;
  }

  els.check.addEventListener('click', async () => {
    els.status.textContent = 'Starting update check...';
    try {
      await window.api.checkForUpdates();
    } catch (err) {
      handleStatus({ status: 'error', data: { message: cleanError(err) } });
    }
  });
  els.install.addEventListener('click', () => window.api.installUpdate());
  els.openLog.addEventListener('click', () => window.api.openLogFolder());
  els.about.addEventListener('click', () => window.api.showAbout());

  document.querySelectorAll('[data-external]').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      const url = link.dataset.external === 'repo' ? BRAND.repoUrl : BRAND.releasesUrl;
      window.api.openExternal(url);
    });
  });

  // ---- Tabs ----
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
      const target = tab.dataset.tab;
      $('tab-status').hidden = target !== 'status';
      $('tab-data').hidden = target !== 'data';
      if (target === 'data') checkServer();
    });
  });

  // ---- Data: online / offline ----
  let framed = false;

  function setServer(ok) {
    els.serverPill.textContent = ok ? 'Connected' : 'Offline';
    els.serverPill.dataset.tone = ok ? 'ok' : 'error';
    els.serverNote.textContent = ok
      ? 'Connected to the data server.'
      : `Can't reach the data server (${BRAND.serverUrl}). Check your internet connection.`;
    els.offlineBox.hidden = ok;
    els.frame.hidden = !ok;
    if (ok && !framed) {
      els.frame.src = BRAND.serverUrl + '/dashboard.html';
      framed = true;
    }
  }

  async function checkServer() {
    let ok = false;
    try {
      const res = await fetch(BRAND.serverUrl + '/api/health', { cache: 'no-store' });
      ok = res.ok;
    } catch (_) {}
    setServer(ok);
  }

  els.retry.addEventListener('click', checkServer);
  setInterval(checkServer, 15000);
  checkServer();

  // ---- App info ----
  async function loadInfo() {
    try {
      const info = await window.api.getAppInfo();
      els.name.textContent = info.name;
      els.version.textContent = `Version ${info.version}`;
      els.badge.hidden = !BRAND.testBuild;
      els.iName.textContent = info.name;
      els.iVersion.textContent = info.version;
      els.iPlatform.textContent = `${info.platform} (${info.arch})`;
      els.iElectron.textContent = info.electron;
      els.iMode.textContent = info.isPackaged ? 'Installed build' : 'Development (npm start)';
    } catch (err) {
      els.version.textContent = 'Version unavailable';
    }
  }

  els.year.textContent = new Date().getFullYear();
  window.api.onUpdateStatus(handleStatus);
  loadInfo();
})();
