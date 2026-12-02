/**
 * dfws-bridge.js — DFWS-Core Integration Bridge for DFWol Studio
 */

const CDN_BASE = (typeof window !== 'undefined' && window.__DFWS_CDN_BASE__)
  ? String(window.__DFWS_CDN_BASE__).replace(/\/+$/, '')
  : 'https://ui.dualsfwshield.be/DFWS-Core';

const [{ DFWSEngine }, { DFWSShell }] = await Promise.all([
  import(`${CDN_BASE}/js/dfws-engine.js`),
  import(`${CDN_BASE}/js/dfws-shell.js`)
]);

let _syncing = false;

function syncDfwolRuntime(state) {
  if (!state) return;
  const targetScheme = state.scheme === 'light' ? 'light' : 'dark';
  if (document.documentElement.getAttribute('data-theme') !== targetScheme) {
    document.documentElement.setAttribute('data-theme', targetScheme);
  }
  document.getElementById('btn-theme-toggle')?.classList.toggle('is-dark', targetScheme === 'dark');

  if (window.DFWolUiStyle && typeof window.DFWolUiStyle.apply === 'function') {
    const legacyUi = state.style === 'liquid-glass' ? 'glass' : 'classic';
    if (window.DFWolUiStyle.get() !== legacyUi) {
      window.DFWolUiStyle.apply(legacyUi, { persist: false });
    }
  }
}

const initialState = DFWSEngine.init({
  appId: 'dfwol',
  defaultStyle: 'liquid-glass',
  defaultPreset: 'light',
  accentColor: '#4a6da7',
  syncHubUrl: `${CDN_BASE}/sync-hub.html`
});

syncDfwolRuntime(initialState);

DFWSShell.init({
  appId: 'dfwol',
  registryUrl: `${CDN_BASE}/apps-registry.json`
});

DFWSEngine.onChange((nextState) => {
  if (_syncing) return;
  _syncing = true;
  try {
    syncDfwolRuntime(nextState);
  } finally {
    _syncing = false;
  }
});

// Sync DFWol's native theme toggle button with DFWSEngine
document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
  if (_syncing) return;
  requestAnimationFrame(() => {
    const scheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    _syncing = true;
    try {
      DFWSEngine.setPreset(scheme === 'dark' ? 'deep-ocean' : 'light');
    } finally {
      _syncing = false;
    }
  });
});

document.getElementById('btn-dfwol-switcher')?.addEventListener('click', () => {
  DFWSShell.openAppSwitcher();
});

document.getElementById('btn-dfwol-appearance')?.addEventListener('click', () => {
  const overlay = DFWSShell.openModal({
    title: 'Apparence & Thème DFWS',
    content: '<div id="dfwol-dfws-panel"></div>',
    footer: '<button type="button" class="dfws-btn dfws-btn--primary dfws-btn--sm" data-dfws-modal-close>Fermer</button>',
    size: 'lg'
  });
  const mount = overlay?.querySelector('#dfwol-dfws-panel');
  if (mount) {
    DFWSEngine.renderSettingsPanel(mount, {
      onToast: (msg, type) => DFWSShell.toast(msg, { type })
    });
  }
});
