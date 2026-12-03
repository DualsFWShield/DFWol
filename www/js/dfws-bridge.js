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

// Register native DFWol bars & modals for optical SVG Liquid Glass refraction
DFWSEngine.registerGlassTargets([
  { selector: '.mobile-bottom-nav', kind: 'bar', depth: 11, strength: 58, chromaticAberration: 3, blur: 2.5, saturate: 1.78, brightness: 1.06 },
  { selector: '.jw-header-top-wrap', kind: 'header', depth: 10, strength: 50, chromaticAberration: 2, blur: 2.5, saturate: 1.76, brightness: 1.05 },
  { selector: '.jw-primary-nav', kind: 'bar', depth: 9, strength: 44, chromaticAberration: 2, blur: 2.5, saturate: 1.72, brightness: 1.05 },
  { selector: '.modal-backdrop:not(.hidden) .peek-modal, .modal-backdrop:not(.hidden) .ai-drawer-modal', kind: 'modal', depth: 14, strength: 64, chromaticAberration: 3, blur: 3.5, saturate: 1.8, brightness: 1.05 }
]);

// Attach sliding & drag-to-scrub capsules across mobile bottom nav, primary tabs & lang toggle
const mobileBottomNav = document.querySelector('.mobile-bottom-nav');
if (mobileBottomNav) {
  DFWSShell.attachSlidingPill(mobileBottomNav, { itemSelector: '.mbn-item', activeClass: 'active', pillClass: 'dfws-nav-pill' });
}
const jwNavTabs = document.querySelector('.jw-nav-tabs');
if (jwNavTabs) {
  DFWSShell.attachSlidingPill(jwNavTabs, { itemSelector: '.jw-nav-item', activeClass: 'active', pillClass: 'dfws-sliding-pill' });
}
const langGroup = document.querySelector('.lang-toggle-group');
if (langGroup) {
  DFWSShell.attachSlidingPill(langGroup, { itemSelector: '.lang-toggle-btn', activeClass: 'active', pillClass: 'dfws-sliding-pill' });
}
const dtModePills = document.getElementById('dt-summary-mode-pills');
if (dtModePills) {
  DFWSShell.attachSlidingPill(dtModePills, { itemSelector: '.pill-btn', activeClass: 'active', pillClass: 'dfws-sliding-pill' });
}
const bibleSubtabs = document.getElementById('bible-subtabs');
if (bibleSubtabs) {
  DFWSShell.attachSlidingPill(bibleSubtabs, { itemSelector: '.bible-subtab', activeClass: 'active', pillClass: 'dfws-sliding-pill' });
}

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

// Auto-hide "Étude individuelle" FAB on scroll down, idle, or inside the Study tab
function setupAutoHideStudyFab() {
  const fab = document.getElementById('jwl-gem-fab') || document.querySelector('.jwl-gem-fab');
  if (!fab) return;

  let lastY = window.scrollY || 0;
  let idleTimer = 0;

  const isStudyTabActive = () => {
    const studyTab = document.getElementById('tab-study');
    return Boolean(studyTab && studyTab.classList.contains('active'));
  };

  const hideFab = () => {
    fab.classList.add('is-autohidden');
  };

  const resetIdle = () => {
    clearTimeout(idleTimer);
    if (!isStudyTabActive()) {
      idleTimer = setTimeout(hideFab, 3500);
    }
  };

  const showFab = () => {
    if (isStudyTabActive()) {
      hideFab();
      return;
    }
    fab.classList.remove('is-autohidden');
    resetIdle();
  };

  window.addEventListener('scroll', () => {
    const y = window.scrollY || 0;
    const delta = y - lastY;
    lastY = y;
    if (isStudyTabActive() || (y > 32 && delta > 4)) {
      hideFab();
      return;
    }
    if (delta < -6 || y <= 16) {
      showFab();
    }
  }, { passive: true });

  document.addEventListener('click', (e) => {
    if (e.target?.closest?.('.mbn-item, .jw-nav-item')) {
      requestAnimationFrame(() => {
        if (isStudyTabActive()) hideFab();
        else showFab();
      });
    }
  });

  if (isStudyTabActive()) hideFab();
  else resetIdle();
}

setupAutoHideStudyFab();
