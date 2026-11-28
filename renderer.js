(async () => {
  const versionEl = document.getElementById('version');
  const statusEl = document.getElementById('status');
  const checkBtn = document.getElementById('check');
  const installBtn = document.getElementById('install');

  versionEl.textContent = 'v' + await window.api.getVersion();

  checkBtn.addEventListener('click', () => window.api.checkForUpdates());
  installBtn.addEventListener('click', () => window.api.installUpdate());

  const messages = {
    checking: 'Checking for updates...',
    available: data => `Update ${data} found, downloading...`,
    none: 'You are up to date.',
    progress: data => `Downloading... ${data}%`,
    downloaded: data => `Update ${data} ready. Restart to install.`,
    error: data => `Update error: ${data}`
  };

  window.api.onUpdateStatus(({ status, data }) => {
    const msg = messages[status];
    statusEl.textContent = typeof msg === 'function' ? msg(data) : (msg || '');
    installBtn.hidden = status !== 'downloaded';
  });
})();
