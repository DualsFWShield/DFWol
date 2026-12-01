/**
 * liquid-glass.js — Moteur Liquid Glass (réfraction SVG + aberration chromatique + reflets dynamiques)
 * Adapté de nikdelvin/liquid-glass (MIT License, Copyright (c) 2025 Nikita Stadnik)
 * https://github.com/nikdelvin/liquid-glass
 *
 * Règles appliquées (Apple HIG, iOS 26 / macOS Tahoe) :
 *  - Le verre reste dans la couche « contrôles / navigation » (en-tête, barres, menus,
 *    modales, notifications). Le contenu (cartes, articles, lecteur) n'est jamais en verre.
 *  - Pas de verre sur verre : les surfaces internes à une surface de verre restent mates.
 *  - Dégradé de repli GPU quand la réfraction SVG n'est pas supportée (Safari/Firefox).
 *  - Désactivé si l'utilisateur demande « Réduire la transparence » ou « Augmenter le contraste ».
 *
 * API publique : window.DFWolLiquidGlass
 */
(function () {
  "use strict";

  var FILTER_CACHE_MAX = 64;
  var MAX_MAP_DIM = 240;
  var LARGE_SURFACE_AREA = 140000;
  var SCROLL_THRESHOLD_PX = 12;
  var SCROLL_PROGRESS_RANGE_PX = 48;
  var PILL_MOVING_MS = 280;

  var _mapCache = new Map();
  var _filterCache = new Map();

  var _mapCanvas = null;
  var _mapCtx = null;
  var _innerCanvas = null;
  var _innerCtx = null;

  var _active = false;
  var _quality = "full"; // 'full' (réfraction SVG) | 'light' (flou GPU / 1 passe)
  var _rafId = 0;
  var _lazyTimer = 0;
  var _resizeObserver = null;
  var _mutationObserver = null;
  var _themeObserver = null;
  var _windowResizeBound = false;
  var _observedEls = new Set();
  var _styledEls = new Set();

  // Dynamic Pointer Specular Sheen state
  var _pointerBound = false;
  var _pointerRafId = 0;
  var _lastPointerTarget = null;
  var _lastPointerX = 0;
  var _lastPointerY = 0;
  var _activePointerEl = null;
  var _pointerTrackedEls = new Set();
  var _motionMql = null;
  var _pointerMql = null;

  // Fluid Sliding Pill Engine state
  var _pillRafId = 0;
  var _pillSnapRafs = new Set();
  var _pillTracks = new Set();
  var _pillStates = new WeakMap();
  var _pillMoveTimers = new Map();

  // Scroll-Aware Floating Glass state
  var _scrollBound = false;
  var _scrollRafId = 0;
  var _lastScrolled = null;
  var _lastScrollProgress = null;

  /* ------------------------------------------------------------------
     Couche contrôles uniquement : jamais de verre sur le contenu.
     ------------------------------------------------------------------ */
  var GLASS_TARGETS_FULL = [
    {
      selector: ".jw-header-top-wrap",
      depth: 16, strength: 88, chromaticAberration: 7,
      blur: 2, saturate: 1.9, brightness: 1.07
    },
    {
      selector: ".jw-primary-nav",
      depth: 14, strength: 74, chromaticAberration: 5,
      blur: 2, saturate: 1.85, brightness: 1.04
    },
    {
      selector: "#tab-study > .card.bible-jwl-shell",
      depth: 14, strength: 72, chromaticAberration: 5,
      blur: 2, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".mobile-bottom-nav",
      depth: 16, strength: 88, chromaticAberration: 7,
      blur: 2, saturate: 1.9, brightness: 1.07
    },
    {
      selector: ".global-audio-bar",
      depth: 14, strength: 78, chromaticAberration: 5,
      blur: 2.5, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".peek-modal, .cmd-palette-modal, .ai-drawer-modal, .lightbox-modal",
      depth: 16, strength: 90, chromaticAberration: 7,
      blur: 3, saturate: 1.95, brightness: 1.07
    },
    {
      selector: ".toast",
      depth: 10, strength: 58, chromaticAberration: 0,
      blur: 3, saturate: 1.75, brightness: 1.06
    },
    {
      selector: ".jwl-context-menu, .dfwol-hover-popover, .text-selection-toolbar, .in-reader-find-bar, .audio-queue-drawer, .reader-display-popover",
      depth: 12, strength: 70, chromaticAberration: 4,
      blur: 2.5, saturate: 1.8, brightness: 1.06
    },
    {
      selector: ".global-study-panel",
      depth: 14, strength: 74, chromaticAberration: 4,
      blur: 3, saturate: 1.75, brightness: 1.05
    },
    {
      selector: ".jw-footer",
      depth: 14, strength: 70, chromaticAberration: 4,
      blur: 2.5, saturate: 1.8, brightness: 1.05
    },
    {
      selector: "#standalone-widget-card",
      depth: 16, strength: 84, chromaticAberration: 6,
      blur: 2.5, saturate: 1.9, brightness: 1.06
    },
    {
      selector: ".jwl-gem-fab",
      depth: 12, strength: 68, chromaticAberration: 4,
      blur: 2, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".hero-streak-pill, .hero-pill-btn, .hero-metric-card",
      depth: 10, strength: 54, chromaticAberration: 3,
      blur: 2, saturate: 1.75, brightness: 1.04
    },
    {
      selector: ".bible-toolbar, .bible-multi-selection-bar, .batch-actions-bar, .batch-rsg-toolbar, .jwl-drill-header, .video-stage-header, .video-browser-controls, .subtitle-export-bar, .operator-toolbar, .search-action-bar, .notes-tag-filter-bar, .audio-cat-actions-bar, .sb-chat-topbar, .sb-chat-form, .reader-toolbar",
      depth: 11, strength: 62, chromaticAberration: 3,
      blur: 2.5, saturate: 1.8, brightness: 1.05
    }
  ];

  var GLASS_TARGETS_LIGHT = [
    {
      selector: ".jw-header-top-wrap",
      depth: 16, strength: 78, chromaticAberration: 0,
      blur: 2.5, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".jw-primary-nav",
      depth: 14, strength: 66, chromaticAberration: 0,
      blur: 2.5, saturate: 1.8, brightness: 1.04
    },
    {
      selector: "#tab-study > .card.bible-jwl-shell",
      depth: 14, strength: 64, chromaticAberration: 0,
      blur: 2.5, saturate: 1.8, brightness: 1.05
    },
    {
      selector: ".mobile-bottom-nav",
      depth: 16, strength: 78, chromaticAberration: 0,
      blur: 2.5, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".global-audio-bar",
      depth: 14, strength: 70, chromaticAberration: 0,
      blur: 3, saturate: 1.8, brightness: 1.05
    },
    {
      selector: ".peek-modal, .cmd-palette-modal, .ai-drawer-modal, .lightbox-modal",
      depth: 16, strength: 80, chromaticAberration: 0,
      blur: 3.5, saturate: 1.85, brightness: 1.05
    },
    {
      selector: ".toast",
      depth: 10, strength: 52, chromaticAberration: 0,
      blur: 3.5, saturate: 1.7, brightness: 1.05
    },
    {
      selector: ".jwl-context-menu, .dfwol-hover-popover, .text-selection-toolbar, .in-reader-find-bar, .audio-queue-drawer, .reader-display-popover",
      depth: 12, strength: 62, chromaticAberration: 0,
      blur: 3, saturate: 1.75, brightness: 1.05
    },
    {
      selector: ".global-study-panel",
      depth: 14, strength: 66, chromaticAberration: 0,
      blur: 3.5, saturate: 1.7, brightness: 1.04
    },
    {
      selector: ".jw-footer",
      depth: 14, strength: 62, chromaticAberration: 0,
      blur: 3, saturate: 1.75, brightness: 1.04
    },
    {
      selector: "#standalone-widget-card",
      depth: 16, strength: 74, chromaticAberration: 0,
      blur: 3, saturate: 1.8, brightness: 1.05
    },
    {
      selector: ".jwl-gem-fab",
      depth: 12, strength: 60, chromaticAberration: 0,
      blur: 2.5, saturate: 1.8, brightness: 1.05
    },
    {
      selector: ".hero-streak-pill, .hero-pill-btn, .hero-metric-card",
      depth: 10, strength: 48, chromaticAberration: 0,
      blur: 2.5, saturate: 1.7, brightness: 1.04
    },
    {
      selector: ".bible-toolbar, .bible-multi-selection-bar, .batch-actions-bar, .batch-rsg-toolbar, .jwl-drill-header, .video-stage-header, .video-browser-controls, .subtitle-export-bar, .operator-toolbar, .search-action-bar, .notes-tag-filter-bar, .audio-cat-actions-bar, .sb-chat-topbar, .sb-chat-form, .reader-toolbar",
      depth: 11, strength: 56, chromaticAberration: 0,
      blur: 3, saturate: 1.75, brightness: 1.04
    }
  ];

  var POINTER_SURFACE_SELECTOR = [
    ".jw-header-top-wrap",
    ".jw-primary-nav",
    "#tab-study > .card.bible-jwl-shell",
    ".mobile-bottom-nav",
    ".global-audio-bar",
    ".peek-modal",
    ".cmd-palette-modal",
    ".ai-drawer-modal",
    ".lightbox-modal",
    ".toast",
    ".jwl-context-menu",
    ".dfwol-hover-popover",
    ".text-selection-toolbar",
    ".in-reader-find-bar",
    ".audio-queue-drawer",
    ".reader-display-popover",
    ".global-study-panel",
    ".jw-footer",
    "#standalone-widget-card",
    ".jwl-gem-fab",
    ".audio-play-fab",
    ".btn-primary",
    ".btn-ai-chip",
    ".hero-cta-primary",
    ".hero-streak-pill",
    ".hero-pill-btn",
    ".hero-metric-card",
    ".bible-toolbar",
    ".bible-multi-selection-bar",
    ".batch-actions-bar",
    ".batch-rsg-toolbar",
    ".jwl-drill-header",
    ".video-stage-header",
    ".video-browser-controls",
    ".subtitle-export-bar",
    ".operator-toolbar",
    ".search-action-bar",
    ".notes-tag-filter-bar",
    ".audio-cat-actions-bar",
    ".sb-chat-topbar",
    ".sb-chat-form",
    ".reader-toolbar"
  ].join(", ");

  var PILL_TRACK_SELECTORS = [
    ".jw-nav-tabs",
    ".bible-jwl-subtabs",
    ".mobile-bottom-nav",
    ".dt-summary-tabs",
    ".search-scope-pills",
    ".ai-style-pills",
    ".widget-size-pills",
    ".lang-toggle-group",
    ".study-subtabs-bar",
    ".asp-tabs",
    "#gsp-tabs-row",
    "#history-drawer-modal .history-filter-bar .btn-group",
    "#notes-tag-filter-bar",
    "#video-subcats-strip"
  ];
  var PILL_TRACK_SELECTOR = PILL_TRACK_SELECTORS.join(", ");

  var VISIBILITY_CONTAINER_SELECTOR =
    ".modal-backdrop, .tab-panel, .bible-subview, .jwl-lib-subview, .study-subview, .global-study-panel, .video-subcats-strip";

  var _supportsRefraction = null;

  function _allTargetSelector() {
    var seen = new Set();
    var list = [];
    var all = GLASS_TARGETS_FULL.concat(GLASS_TARGETS_LIGHT);
    for (var i = 0; i < all.length; i++) {
      if (!seen.has(all[i].selector)) {
        seen.add(all[i].selector);
        list.push(all[i].selector);
      }
    }
    return list.join(",");
  }

  function _matchMedia(query) {
    try {
      return window.matchMedia(query).matches;
    } catch (_) {
      return false;
    }
  }

  function _reducedTransparency() {
    return _matchMedia("(prefers-reduced-transparency: reduce)");
  }

  function _highContrast() {
    return _matchMedia("(prefers-contrast: more)");
  }

  function _reducedMotion() {
    return _matchMedia("(prefers-reduced-motion: reduce)");
  }

  function _hasFinePointer() {
    return _matchMedia("(hover: hover) and (pointer: fine)");
  }

  function _isLightScheme() {
    return document.documentElement.getAttribute("data-theme") === "light";
  }

  /**
   * Le navigateur accepte-t-il une URL de filtre SVG dans backdrop-filter (Chromium/Blink) ?
   */
  function supportsLiquidGlassRefraction() {
    if (_supportsRefraction !== null) return _supportsRefraction;
    if (typeof document === "undefined") {
      _supportsRefraction = false;
      return false;
    }
    var testEl = document.createElement("div");
    testEl.style.cssText = "backdrop-filter: url(#test)";
    _supportsRefraction =
      testEl.style.backdropFilter === "url(#test)" ||
      testEl.style.backdropFilter === 'url("#test")';
    return _supportsRefraction;
  }

  function _normalizeGeometry(height, width, radius, depth) {
    var w = Math.max(16, Math.round(Number(width) || 16));
    var h = Math.max(16, Math.round(Number(height) || 16));
    var d = Math.max(2, Math.min(Math.round(Number(depth) || 8), Math.floor(Math.min(w, h) / 3)));
    var r = Math.max(0, Math.min(Math.round(Number(radius) || 0), Math.floor(Math.min(w, h) / 2)));
    return { w: w, h: h, d: d, r: r };
  }

  function _cacheSet(map, key, value) {
    if (map.size >= FILTER_CACHE_MAX) {
      var firstKey = map.keys().next().value;
      if (firstKey !== undefined) map.delete(firstKey);
    }
    map.set(key, value);
  }

  function _fillRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, r);
    } else {
      var rr = Math.min(r, w / 2, h / 2);
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.arcTo(x + w, y, x + w, y + rr, rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
      ctx.lineTo(x + rr, y + h);
      ctx.arcTo(x, y + h, x, y + h - rr, rr);
      ctx.lineTo(x, y + rr);
      ctx.arcTo(x, y, x + rr, y, rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  function _ensureMapCanvases(mapW, mapH) {
    if (typeof document === "undefined") return false;
    if (!_mapCanvas) {
      _mapCanvas = document.createElement("canvas");
      _mapCtx = _mapCanvas.getContext("2d");
      _innerCanvas = document.createElement("canvas");
      _innerCtx = _innerCanvas.getContext("2d");
    }
    if (!_mapCtx || !_innerCtx) return false;
    if (_mapCanvas.width !== mapW || _mapCanvas.height !== mapH) {
      _mapCanvas.width = mapW;
      _mapCanvas.height = mapH;
      _innerCanvas.width = mapW;
      _innerCanvas.height = mapH;
    }
    return true;
  }

  /**
   * Carte de déplacement pré-rendue (PNG en cache) — évite le parsing SVG au runtime.
   * Géométrie convexe concentrée sur le biseau externe avec plateau central neutre (#808080)
   * pour préserver la netteté du texte et des icônes.
   */
  function getDisplacementMap(opts) {
    var norm = _normalizeGeometry(opts.height, opts.width, opts.radius, opts.depth);
    var w = norm.w, h = norm.h, d = norm.d, r = norm.r;
    var maxDim = Math.max(w, h);
    var scale = maxDim > MAX_MAP_DIM ? MAX_MAP_DIM / maxDim : 1;
    var mapW = Math.max(16, Math.round(w * scale));
    var mapH = Math.max(16, Math.round(h * scale));
    var mapD = Math.max(2, Math.min(Math.round(d * scale), Math.floor(Math.min(mapW, mapH) / 3)));
    var mapR = Math.max(0, Math.min(Math.round(r * scale), Math.floor(Math.min(mapW, mapH) / 2)));

    var mapKey = mapW + "x" + mapH + ":" + mapR + ":" + mapD;
    var cached = _mapCache.get(mapKey);
    if (cached) return cached;

    var y1 = Math.ceil((mapR / mapH) * 15) / 100;
    var y2 = Math.floor(100 - (mapR / mapH) * 15) / 100;
    var x1 = Math.ceil((mapR / mapW) * 15) / 100;
    var x2 = Math.floor(100 - (mapR / mapW) * 15) / 100;
    var innerR = Math.max(0, mapR - Math.round(mapD * 0.6));

    if (_ensureMapCanvases(mapW, mapH)) {
      var inner = _innerCtx;
      inner.filter = "none";
      inner.globalCompositeOperation = "source-over";
      inner.fillStyle = "#000080";
      inner.fillRect(0, 0, mapW, mapH);

      inner.globalCompositeOperation = "screen";
      var gradY = inner.createLinearGradient(0, mapH * y1, 0, mapH * y2);
      gradY.addColorStop(0, "#00ff00");
      gradY.addColorStop(0.22, "#00cc00");
      gradY.addColorStop(0.5, "#008000");
      gradY.addColorStop(0.78, "#003300");
      gradY.addColorStop(1, "#000000");
      inner.fillStyle = gradY;
      inner.fillRect(0, 0, mapW, mapH);

      var gradX = inner.createLinearGradient(mapW * x1, 0, mapW * x2, 0);
      gradX.addColorStop(0, "#ff0000");
      gradX.addColorStop(0.22, "#cc0000");
      gradX.addColorStop(0.5, "#800000");
      gradX.addColorStop(0.78, "#330000");
      gradX.addColorStop(1, "#000000");
      inner.fillStyle = gradX;
      inner.fillRect(0, 0, mapW, mapH);

      inner.globalCompositeOperation = "source-over";
      var rimBlur = Math.max(1.5, Number((mapD * 0.85).toFixed(2)));
      inner.filter = "blur(" + rimBlur + "px)";
      inner.fillStyle = "#808080";
      _fillRoundedRect(inner, mapD, mapD, mapW - 2 * mapD, mapH - 2 * mapD, innerR);

      var coreInset = Math.round(mapD * 1.2);
      if (mapW > coreInset * 2 + 6 && mapH > coreInset * 2 + 6) {
        var coreBlur = Math.max(1, Number((mapD * 0.4).toFixed(2)));
        var coreR = Math.max(0, mapR - coreInset);
        inner.filter = "blur(" + coreBlur + "px)";
        _fillRoundedRect(inner, coreInset, coreInset, mapW - 2 * coreInset, mapH - 2 * coreInset, coreR);
      }
      inner.filter = "none";

      var main = _mapCtx;
      main.filter = "none";
      main.fillStyle = "#808080";
      main.fillRect(0, 0, mapW, mapH);
      main.filter = "blur(1.5px)";
      main.drawImage(_innerCanvas, 0, 0);
      main.filter = "none";

      var pngUri = _mapCanvas.toDataURL("image/png");
      _cacheSet(_mapCache, mapKey, pngUri);
      return pngUri;
    }

    var svg = '<svg height="' + mapH + '" width="' + mapW + '" viewBox="0 0 ' + mapW + " " + mapH +
      '" xmlns="http://www.w3.org/2000/svg"><style>.mix{mix-blend-mode:screen;}</style><defs>' +
      '<linearGradient id="Y" x1="0" x2="0" y1="' + Math.round(y1 * 100) + '%" y2="' + Math.round(y2 * 100) + '%">' +
      '<stop offset="0%" stop-color="#0F0"/><stop offset="22%" stop-color="#0C0"/><stop offset="50%" stop-color="#080"/><stop offset="78%" stop-color="#030"/><stop offset="100%" stop-color="#000"/></linearGradient>' +
      '<linearGradient id="X" x1="' + Math.round(x1 * 100) + '%" x2="' + Math.round(x2 * 100) + '%" y1="0" y2="0">' +
      '<stop offset="0%" stop-color="#F00"/><stop offset="22%" stop-color="#C00"/><stop offset="50%" stop-color="#800"/><stop offset="78%" stop-color="#300"/><stop offset="100%" stop-color="#000"/></linearGradient></defs>' +
      '<rect x="0" y="0" height="' + mapH + '" width="' + mapW + '" fill="#808080"/>' +
      '<g filter="blur(1.5px)"><rect x="0" y="0" height="' + mapH + '" width="' + mapW + '" fill="#000080"/>' +
      '<rect x="0" y="0" height="' + mapH + '" width="' + mapW + '" fill="url(#Y)" class="mix"/>' +
      '<rect x="0" y="0" height="' + mapH + '" width="' + mapW + '" fill="url(#X)" class="mix"/>' +
      '<rect x="' + mapD + '" y="' + mapD + '" height="' + (mapH - 2 * mapD) + '" width="' + (mapW - 2 * mapD) +
      '" fill="#808080" rx="' + innerR + '" ry="' + innerR + '" filter="blur(' + (mapD * 0.85).toFixed(2) + 'px)"/></g></svg>';
    var fallbackUri = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
    _cacheSet(_mapCache, mapKey, fallbackUri);
    return fallbackUri;
  }

  function _buildColorMatrixValues(saturate, brightness) {
    var s = Number.isFinite(saturate) ? saturate : 1;
    var b = Number.isFinite(brightness) ? brightness : 1;
    var r0 = ((0.2126 + 0.7874 * s) * b).toFixed(4);
    var r1 = ((0.7152 - 0.7152 * s) * b).toFixed(4);
    var r2 = ((0.0722 - 0.0722 * s) * b).toFixed(4);
    var g0 = ((0.2126 - 0.2126 * s) * b).toFixed(4);
    var g1 = ((0.7152 + 0.2848 * s) * b).toFixed(4);
    var g2 = ((0.0722 - 0.0722 * s) * b).toFixed(4);
    var b0 = ((0.2126 - 0.2126 * s) * b).toFixed(4);
    var b1 = ((0.7152 - 0.7152 * s) * b).toFixed(4);
    var b2 = ((0.0722 + 0.9278 * s) * b).toFixed(4);
    return r0 + " " + r1 + " " + r2 + " 0 0  " + g0 + " " + g1 + " " + g2 + " 0 0  " +
      b0 + " " + b1 + " " + b2 + " 0 0  0 0 0 1 0";
  }

  /**
   * Filtre SVG de déplacement (en cache). Fusionne flou + saturation/luminosité,
   * dispersion chromatique 2 passes sur les petites surfaces, 1 passe sur les grandes.
   */
  function getDisplacementFilter(opts) {
    var qW = Math.max(16, Math.round((Number(opts.width) || 16) / 8) * 8);
    var qH = Math.max(16, Math.round((Number(opts.height) || 16) / 8) * 8);
    var norm = _normalizeGeometry(qH, qW, opts.radius, opts.depth);
    var w = norm.w, h = norm.h, d = norm.d, r = norm.r;

    var str = Math.max(0, Math.round(Number(opts.strength) || 0));
    var cab = Math.max(0, Math.round(Number(opts.chromaticAberration) || 0));
    var blr = Math.max(0, Number(opts.blur) || 0);
    var sat = Number.isFinite(Number(opts.saturate)) ? Number(opts.saturate) : 1;
    var brt = Number.isFinite(Number(opts.brightness)) ? Number(opts.brightness) : 1;
    var isLargeSurface = w * h > LARGE_SURFACE_AREA;

    var cacheKey = w + "x" + h + ":" + r + ":" + d + ":" + str + ":" + cab + ":" + blr + ":" + sat + ":" + brt + ":" + (isLargeSurface ? 1 : 0);
    var cached = _filterCache.get(cacheKey);
    if (cached) return cached;

    var mapHref = getDisplacementMap({ height: h, width: w, radius: r, depth: d });
    var useDispersion = cab > 0 && !isLargeSurface;

    var displacementStage = useDispersion
      ? '<feImage x="0" y="0" height="' + h + '" width="' + w + '" preserveAspectRatio="none" href="' + mapHref + '" result="displacementMap" />' +
        '<feDisplacementMap in="SourceGraphic" in2="displacementMap" scale="' + (str + cab * 2) + '" xChannelSelector="R" yChannelSelector="G" />' +
        '<feColorMatrix type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="displacedR" />' +
        '<feDisplacementMap in="SourceGraphic" in2="displacementMap" scale="' + str + '" xChannelSelector="R" yChannelSelector="G" />' +
        '<feColorMatrix type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="displacedGB" />' +
        '<feBlend in="displacedR" in2="displacedGB" mode="screen" />'
      : '<feImage x="0" y="0" height="' + h + '" width="' + w + '" preserveAspectRatio="none" href="' + mapHref + '" result="displacementMap" />' +
        '<feDisplacementMap in="SourceGraphic" in2="displacementMap" scale="' + (cab > 0 ? str + cab : str) + '" xChannelSelector="R" yChannelSelector="G" />';

    var blurStage = blr > 0 ? '\n            <feGaussianBlur stdDeviation="' + blr + '" edgeMode="duplicate" />' : "";
    var needsColorMatrix = sat !== 1 || brt !== 1;
    var colorStage = needsColorMatrix
      ? '\n            <feColorMatrix type="matrix" values="' + _buildColorMatrixValues(sat, brt) + '" />'
      : "";

    var svg = '<svg height="' + h + '" width="' + w + '" viewBox="0 0 ' + w + " " + h + '" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><filter id="displace" color-interpolation-filters="sRGB">' + displacementStage + blurStage + colorStage + '</filter></defs></svg>';

    var result = "data:image/svg+xml;utf8," + encodeURIComponent(svg) + "#displace";
    _cacheSet(_filterCache, cacheKey, result);
    return result;
  }

  function _hasGlassAncestor(el, handled) {
    var p = el.parentElement;
    while (p) {
      if (handled.has(p)) return true;
      p = p.parentElement;
    }
    return false;
  }

  function _applyGlassToElement(el, cfg, handled) {
    if (!el || !el.isConnected) return false;
    if (el.hasAttribute("data-no-glass")) return false;
    if (_hasGlassAncestor(el, handled)) return false;

    if (_resizeObserver && !_observedEls.has(el)) {
      _resizeObserver.observe(el);
      _observedEls.add(el);
    }

    var rect = el.getBoundingClientRect();
    var width = Math.round(rect.width);
    var height = Math.round(rect.height);
    if (width < 16 || height < 16) return false;

    var cs = getComputedStyle(el);
    var parsedRadius = parseFloat(cs.borderTopLeftRadius);
    var radius = Number.isFinite(parsedRadius) ? Math.round(parsedRadius) : 16;
    var isLight = _isLightScheme();
    var brightness = isLight ? Math.min(cfg.brightness, 1.05) : cfg.brightness;

    var qW = Math.round(width / 8) * 8;
    var qH = Math.round(height / 8) * 8;
    var elemKey = qW + "x" + qH + ":" + radius + ":" + cfg.depth + ":" + cfg.strength + ":" +
      cfg.chromaticAberration + ":" + cfg.blur + ":" + cfg.saturate + ":" + brightness;
    if (el.__lgKey === elemKey) return true;

    var backdropVal;
    if (supportsLiquidGlassRefraction()) {
      var filterUrl = getDisplacementFilter({
        height: height,
        width: width,
        radius: radius,
        depth: cfg.depth,
        strength: cfg.strength,
        chromaticAberration: cfg.chromaticAberration,
        blur: cfg.blur,
        saturate: cfg.saturate,
        brightness: brightness
      });
      backdropVal = "url('" + filterUrl + "')";
    } else {
      var fallbackBlur = Math.max(16, Math.round(cfg.blur * 4));
      backdropVal = "blur(" + fallbackBlur + "px) saturate(" + Math.max(1.8, cfg.saturate) + ") brightness(" + brightness + ")";
    }

    el.style.setProperty("--lg-backdrop-filter", backdropVal);
    el.__lgKey = elemKey;
    _styledEls.add(el);
    return true;
  }

  function _syncModalOpenClass() {
    if (!document.body) return;
    var hasModal = !!document.querySelector(".modal-backdrop:not(.hidden), #global-study-panel.is-open:not(.hidden)");
    document.body.classList.toggle("lg-modal-open", hasModal);
  }

  /* ------------------------------------------------------------------
     Dynamic Pointer Specular Sheen (--lg-mx, --lg-my, .lg-pointer-active)
     ------------------------------------------------------------------ */
  function _clearElementPointer(el) {
    if (!el) return;
    el.classList.remove("lg-pointer-active");
    el.style.removeProperty("--lg-mx");
    el.style.removeProperty("--lg-my");
  }

  function _clearActivePointer() {
    if (_pointerRafId) {
      cancelAnimationFrame(_pointerRafId);
      _pointerRafId = 0;
    }
    if (_activePointerEl) {
      _clearElementPointer(_activePointerEl);
      _activePointerEl = null;
    }
    _lastPointerTarget = null;
  }

  function _findPointerSurface(target) {
    if (!target || target.nodeType !== 1) return null;
    var surface = null;
    try {
      surface = target.closest(POINTER_SURFACE_SELECTOR);
    } catch (_) {
      return null;
    }
    if (!surface || surface.hasAttribute("data-no-glass")) return null;
    return surface;
  }

  function _flushPointerSheen() {
    _pointerRafId = 0;
    if (!_active || _reducedMotion() || !_hasFinePointer()) {
      _clearActivePointer();
      return;
    }
    var surface = _findPointerSurface(_lastPointerTarget);
    if (_activePointerEl && _activePointerEl !== surface) {
      _clearElementPointer(_activePointerEl);
      _activePointerEl = null;
    }
    if (!surface || !surface.isConnected) return;

    var rect = surface.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    var mx = Math.min(100, Math.max(0, ((_lastPointerX - rect.left) / rect.width) * 100));
    var my = Math.min(100, Math.max(0, ((_lastPointerY - rect.top) / rect.height) * 100));

    surface.style.setProperty("--lg-mx", mx.toFixed(1) + "%");
    surface.style.setProperty("--lg-my", my.toFixed(1) + "%");
    if (!surface.classList.contains("lg-pointer-active")) {
      surface.classList.add("lg-pointer-active");
    }
    _activePointerEl = surface;
    _pointerTrackedEls.add(surface);
  }

  function _onPointerMove(e) {
    if (!_active || e.pointerType === "touch") return;
    _lastPointerTarget = e.target;
    _lastPointerX = e.clientX;
    _lastPointerY = e.clientY;
    if (!_pointerRafId) {
      _pointerRafId = requestAnimationFrame(_flushPointerSheen);
    }
  }

  function _syncPointerSheen() {
    if (typeof document === "undefined") return;
    var canTrack = _active && _hasFinePointer() && !_reducedMotion();
    if (canTrack && !_pointerBound) {
      document.addEventListener("pointermove", _onPointerMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", _clearActivePointer, { passive: true });
      window.addEventListener("blur", _clearActivePointer, { passive: true });
      _pointerBound = true;
    } else if (!canTrack && _pointerBound) {
      _unbindPointerSheen();
    }
  }

  function _unbindPointerSheen() {
    _clearActivePointer();
    if (_pointerBound && typeof document !== "undefined") {
      document.removeEventListener("pointermove", _onPointerMove);
      document.documentElement.removeEventListener("pointerleave", _clearActivePointer);
      window.removeEventListener("blur", _clearActivePointer);
      _pointerBound = false;
    }
    _pointerTrackedEls.forEach(function (el) {
      if (el && el.isConnected) {
        _clearElementPointer(el);
      }
    });
    _pointerTrackedEls.clear();
  }

  /* ------------------------------------------------------------------
     Scroll-Aware Floating Glass State (html.lg-scrolled, --lg-scroll-progress)
     ------------------------------------------------------------------ */
  function _updateScrollState() {
    _scrollRafId = 0;
    if (!_active || typeof document === "undefined") return;
    var y = window.scrollY || window.pageYOffset || 0;
    var scrolled = y >= SCROLL_THRESHOLD_PX;
    var progress = Math.min(1, Math.max(0, y / SCROLL_PROGRESS_RANGE_PX)).toFixed(3);
    var root = document.documentElement;

    if (_lastScrolled !== scrolled) {
      root.classList.toggle("lg-scrolled", scrolled);
      _lastScrolled = scrolled;
    }
    if (_lastScrollProgress !== progress) {
      root.style.setProperty("--lg-scroll-progress", progress);
      _lastScrollProgress = progress;
    }
  }

  function _onScroll() {
    if (!_active || _scrollRafId) return;
    _scrollRafId = requestAnimationFrame(_updateScrollState);
  }

  function _bindScrollState() {
    if (typeof window === "undefined") return;
    if (!_scrollBound) {
      window.addEventListener("scroll", _onScroll, { passive: true });
      _scrollBound = true;
    }
    _updateScrollState();
  }

  function _unbindScrollState() {
    if (_scrollRafId) {
      cancelAnimationFrame(_scrollRafId);
      _scrollRafId = 0;
    }
    if (_scrollBound && typeof window !== "undefined") {
      window.removeEventListener("scroll", _onScroll);
      _scrollBound = false;
    }
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("lg-scrolled");
      document.documentElement.style.removeProperty("--lg-scroll-progress");
    }
    _lastScrolled = null;
    _lastScrollProgress = null;
  }

  /* ------------------------------------------------------------------
     Fluid Sliding Liquid Glass Pill Engine (.lg-pill-track + .lg-sliding-pill)
     ------------------------------------------------------------------ */
  function _findDirectPill(track) {
    var ch = track.children;
    for (var i = 0; i < ch.length; i++) {
      if (ch[i].classList.contains("lg-sliding-pill")) return ch[i];
    }
    return null;
  }

  function _findActiveChild(track) {
    var ch = track.children;
    for (var i = 0; i < ch.length; i++) {
      var child = ch[i];
      if (
        !child.classList.contains("lg-sliding-pill") &&
        child.classList.contains("active") &&
        !child.classList.contains("hidden")
      ) {
        return child;
      }
    }
    return null;
  }

  function _clearPillMoveTimer(pill) {
    var tid = _pillMoveTimers.get(pill);
    if (tid) {
      clearTimeout(tid);
      _pillMoveTimers.delete(pill);
    }
  }

  function _triggerPillMoving(pill) {
    if (_reducedMotion()) {
      pill.classList.remove("lg-sliding-pill--moving");
      return;
    }
    _clearPillMoveTimer(pill);
    pill.classList.add("lg-sliding-pill--moving");
    var tid = setTimeout(function () {
      _pillMoveTimers.delete(pill);
      if (pill.isConnected) {
        pill.classList.remove("lg-sliding-pill--moving");
      }
    }, PILL_MOVING_MS);
    _pillMoveTimers.set(pill, tid);
  }

  function _releaseNoTransitionNextFrame(pill) {
    var rid = requestAnimationFrame(function () {
      _pillSnapRafs.delete(rid);
      if (pill.isConnected) {
        pill.style.removeProperty("transition");
      }
    });
    _pillSnapRafs.add(rid);
  }

  function _animateFromPrevNextFrame(pill, targetX, targetY, targetW, targetH, shouldMorph) {
    var rid = requestAnimationFrame(function () {
      _pillSnapRafs.delete(rid);
      if (!pill.isConnected || !_active) return;
      pill.style.removeProperty("transition");
      if (shouldMorph) _triggerPillMoving(pill);
      pill.style.transform = "translate3d(" + targetX + "px, " + targetY + "px, 0)";
      pill.style.width = targetW + "px";
      pill.style.height = targetH + "px";
      pill.style.opacity = "1";
    });
    _pillSnapRafs.add(rid);
  }

  function _updateAllSlidingPills() {
    _pillRafId = 0;
    if (!_active || typeof document === "undefined") return;

    var trackNodes = document.querySelectorAll(PILL_TRACK_SELECTOR);
    var activeTracks = new Set();
    var pendingSetup = [];

    // Phase 1: Ensure .lg-pill-track and <span class="lg-sliding-pill"> exist before measuring
    for (var i = 0; i < trackNodes.length; i++) {
      var track = trackNodes[i];
      if (!track || !track.isConnected || track.hasAttribute("data-no-glass")) continue;
      activeTracks.add(track);
      _pillTracks.add(track);

      if (!track.classList.contains("lg-pill-track")) {
        track.classList.add("lg-pill-track");
      }
      if (_resizeObserver && !_observedEls.has(track)) {
        _resizeObserver.observe(track);
        _observedEls.add(track);
      }

      var pill = _findDirectPill(track);
      var wasInserted = false;
      if (!pill) {
        pill = document.createElement("span");
        pill.className = "lg-sliding-pill";
        pill.setAttribute("aria-hidden", "true");
        track.insertBefore(pill, track.firstChild);
        wasInserted = true;
      }

      pendingSetup.push({
        track: track,
        pill: pill,
        wasInserted: wasInserted,
        activeEl: _findActiveChild(track)
      });
    }

    // Phase 2: Batch layout reads (zero writes inside loop to avoid layout thrashing)
    var measurements = [];
    for (var j = 0; j < pendingSetup.length; j++) {
      var item = pendingSetup[j];
      var tr = item.track;
      var act = item.activeEl;
      var pos = tr.__lgSetPos ? "relative" : getComputedStyle(tr).position;
      var trW = tr.offsetWidth;
      var trH = tr.offsetHeight;
      var x = 0, y = 0, w = 0, h = 0;
      if (act && trW > 0 && trH > 0) {
        x = act.offsetLeft;
        y = act.offsetTop;
        w = act.offsetWidth;
        h = act.offsetHeight;
      }
      measurements.push({
        track: tr,
        pill: item.pill,
        wasInserted: item.wasInserted,
        activeEl: act,
        needsRelPos: pos === "static",
        trW: trW,
        trH: trH,
        x: x,
        y: y,
        w: w,
        h: h
      });
    }

    // Phase 3: Batch style writes
    for (var k = 0; k < measurements.length; k++) {
      var m = measurements[k];
      if (m.needsRelPos) {
        m.track.style.setProperty("position", "relative");
        m.track.__lgSetPos = true;
      }

      var prev = _pillStates.get(m.track);
      var isVisible = !!(m.activeEl && m.trW > 0 && m.trH > 0 && m.w > 0 && m.h > 0);

      if (!isVisible) {
        _clearPillMoveTimer(m.pill);
        m.pill.classList.remove("lg-sliding-pill--moving");
        m.pill.style.opacity = "0";
        _pillStates.set(m.track, {
          x: prev ? prev.x : 0,
          y: prev ? prev.y : 0,
          w: prev ? prev.w : 0,
          h: prev ? prev.h : 0,
          visible: false,
          activeEl: m.activeEl || null
        });
        continue;
      }

      if (m.wasInserted && prev && prev.visible) {
        // Track innerHTML was replaced (e.g. #gsp-tabs-row, #notes-tag-filter-bar):
        // seed the newly inserted pill at the previous coords and slide smoothly.
        m.pill.style.transition = "none";
        m.pill.style.transform = "translate3d(" + prev.x + "px, " + prev.y + "px, 0)";
        m.pill.style.width = prev.w + "px";
        m.pill.style.height = prev.h + "px";
        m.pill.style.opacity = "1";
        var movedCoords = prev.x !== m.x || prev.y !== m.y || prev.w !== m.w || prev.h !== m.h;
        _animateFromPrevNextFrame(m.pill, m.x, m.y, m.w, m.h, movedCoords);
      } else if (!prev || !prev.visible) {
        // Initial appearance or hidden -> visible tab switch: snap without flying from (0,0)
        m.pill.style.transition = "none";
        m.pill.style.transform = "translate3d(" + m.x + "px, " + m.y + "px, 0)";
        m.pill.style.width = m.w + "px";
        m.pill.style.height = m.h + "px";
        m.pill.style.opacity = "1";
        _releaseNoTransitionNextFrame(m.pill);
      } else {
        var changed = prev.x !== m.x || prev.y !== m.y || prev.w !== m.w || prev.h !== m.h;
        if (changed) {
          if (prev.activeEl !== m.activeEl) {
            _triggerPillMoving(m.pill);
          }
          m.pill.style.transform = "translate3d(" + m.x + "px, " + m.y + "px, 0)";
          m.pill.style.width = m.w + "px";
          m.pill.style.height = m.h + "px";
        }
        m.pill.style.opacity = "1";
      }

      _pillStates.set(m.track, {
        x: m.x,
        y: m.y,
        w: m.w,
        h: m.h,
        visible: true,
        activeEl: m.activeEl
      });
    }

    // Clean up disconnected tracks
    _pillTracks.forEach(function (tr) {
      if (!tr.isConnected || !activeTracks.has(tr)) {
        _pillTracks.delete(tr);
        _observedEls.delete(tr);
      }
    });
  }

  function _schedulePillUpdate() {
    if (!_active || _pillRafId) return;
    _pillRafId = requestAnimationFrame(_updateAllSlidingPills);
  }

  function _cleanupSlidingPills() {
    if (_pillRafId) {
      cancelAnimationFrame(_pillRafId);
      _pillRafId = 0;
    }
    _pillSnapRafs.forEach(function (rid) {
      cancelAnimationFrame(rid);
    });
    _pillSnapRafs.clear();

    _pillMoveTimers.forEach(function (tid) {
      clearTimeout(tid);
    });
    _pillMoveTimers.clear();

    if (typeof document !== "undefined") {
      var orphanPills = document.querySelectorAll(".lg-sliding-pill");
      for (var i = 0; i < orphanPills.length; i++) {
        var p = orphanPills[i];
        if (p.parentNode) p.parentNode.removeChild(p);
      }
    }

    _pillTracks.forEach(function (track) {
      if (track && track.isConnected) {
        track.classList.remove("lg-pill-track");
        if (track.__lgSetPos) {
          track.style.removeProperty("position");
          delete track.__lgSetPos;
        }
      }
    });
    _pillTracks.clear();
    _pillStates = new WeakMap();
  }

  /* ------------------------------------------------------------------
     Moteur principal de mise à jour des surfaces
     ------------------------------------------------------------------ */
  function _updateAllGlassElements() {
    if (!_active || typeof document === "undefined") return;
    _syncModalOpenClass();

    var targets = _quality === "light" ? GLASS_TARGETS_LIGHT : GLASS_TARGETS_FULL;
    var handled = new Set();

    for (var t = 0; t < targets.length; t++) {
      var cfg = targets[t];
      var nodes = document.querySelectorAll(cfg.selector);
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (handled.has(el)) continue;
        if (_applyGlassToElement(el, cfg, handled)) {
          handled.add(el);
        }
      }
    }

    _styledEls.forEach(function (el) {
      if (!el.isConnected || !handled.has(el)) {
        if (el.isConnected) {
          el.style.removeProperty("--lg-backdrop-filter");
          delete el.__lgKey;
        }
        _styledEls.delete(el);
        _observedEls.delete(el);
      }
    });

    _updateAllSlidingPills();
  }

  function _scheduleUpdate() {
    if (!_active || _rafId) return;
    _rafId = requestAnimationFrame(function () {
      _rafId = 0;
      _updateAllGlassElements();
    });
  }

  function _scheduleLazyUpdate() {
    if (!_active || _lazyTimer) return;
    _lazyTimer = setTimeout(function () {
      _lazyTimer = 0;
      _scheduleUpdate();
    }, 180);
  }

  function _onViewChange() {
    _schedulePillUpdate();
    _scheduleUpdate();
  }

  function _onMediaPrefChange() {
    if (!_active) return;
    if (_reducedTransparency() || _highContrast()) {
      disableLiquidGlass();
      return;
    }
    _syncPointerSheen();
    _schedulePillUpdate();
  }

  function _watchMediaQuery(query) {
    try {
      var mql = window.matchMedia(query);
      if (mql.addEventListener) {
        mql.addEventListener("change", _onMediaPrefChange);
      } else if (mql.addListener) {
        mql.addListener(_onMediaPrefChange);
      }
      return mql;
    } catch (_) {
      return null;
    }
  }

  function _unwatchMediaQuery(mql) {
    if (!mql) return;
    try {
      if (mql.removeEventListener) {
        mql.removeEventListener("change", _onMediaPrefChange);
      } else if (mql.removeListener) {
        mql.removeListener(_onMediaPrefChange);
      }
    } catch (_) {}
  }

  function _isOnlySlidingPillNodes(nodeList) {
    if (!nodeList || !nodeList.length) return false;
    for (var i = 0; i < nodeList.length; i++) {
      var n = nodeList[i];
      if (!n || n.nodeType !== 1 || !n.classList.contains("lg-sliding-pill")) {
        return false;
      }
    }
    return true;
  }

  function _ensureObservers() {
    if (!_resizeObserver && typeof ResizeObserver === "function") {
      _resizeObserver = new ResizeObserver(function () {
        _scheduleUpdate();
        _schedulePillUpdate();
      });
    }
    if (!_windowResizeBound && typeof window !== "undefined") {
      window.addEventListener("resize", _scheduleUpdate, { passive: true });
      window.addEventListener("orientationchange", _scheduleLazyUpdate, { passive: true });
      window.addEventListener("dfwol:viewchange", _onViewChange);
      _windowResizeBound = true;
    }
    if (!_motionMql) {
      _motionMql = _watchMediaQuery("(prefers-reduced-motion: reduce)");
    }
    if (!_pointerMql) {
      _pointerMql = _watchMediaQuery("(hover: hover) and (pointer: fine)");
    }
    if (!_mutationObserver && typeof MutationObserver === "function") {
      var targetSelector = _allTargetSelector();
      _mutationObserver = new MutationObserver(function (records) {
        var relevantGlass = false;
        var relevantPill = false;

        for (var i = 0; i < records.length; i++) {
          var rec = records[i];
          if (rec.type === "childList") {
            var addedOnlyPill = rec.addedNodes.length > 0 && _isOnlySlidingPillNodes(rec.addedNodes);
            var removedOnlyPill = rec.removedNodes.length > 0 && _isOnlySlidingPillNodes(rec.removedNodes);
            if ((rec.addedNodes.length && !addedOnlyPill) || (rec.removedNodes.length && !removedOnlyPill)) {
              relevantGlass = true;
              relevantPill = true;
              break;
            }
          } else if (rec.type === "attributes") {
            var node = rec.target;
            if (node && node.nodeType === 1 && !node.classList.contains("lg-sliding-pill")) {
              try {
                if (node.closest(PILL_TRACK_SELECTOR) || node.matches(VISIBILITY_CONTAINER_SELECTOR)) {
                  relevantPill = true;
                }
                if (
                  node.matches(targetSelector) ||
                  node.closest(targetSelector) ||
                  node.matches(VISIBILITY_CONTAINER_SELECTOR)
                ) {
                  relevantGlass = true;
                }
              } catch (_) {}
            }
          }
        }

        if (relevantPill) _schedulePillUpdate();
        if (relevantGlass) {
          _syncModalOpenClass();
          _scheduleLazyUpdate();
        }
      });
      if (document.body) {
        // Les popovers / menus / toasts sont ajoutés directement au <body>.
        // On n'écoute que les changements de classe (pas les styles inline,
        // mis à jour en continu par la barre de progression de lecture).
        _mutationObserver.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class"]
        });
      }
    }
    if (!_themeObserver && typeof MutationObserver === "function") {
      _themeObserver = new MutationObserver(function () {
        refreshLiquidGlass();
      });
      _themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"]
      });
    }
  }

  /**
   * Change la qualité du rendu : 'full' (réfraction SVG) | 'light' (flou GPU).
   */
  function setLiquidGlassQuality(quality) {
    var next = quality === "light" ? "light" : "full";
    if (_quality === next) return;
    _quality = next;
    if (!_active) return;
    _styledEls.forEach(function (el) {
      delete el.__lgKey;
    });
    _updateAllGlassElements();
    _scheduleUpdate();
  }

  /**
   * Active le Liquid Glass sur la couche contrôles / navigation.
   */
  function enableLiquidGlass(quality) {
    if (typeof document === "undefined") return;
    if (_reducedTransparency() || _highContrast()) {
      disableLiquidGlass();
      return;
    }
    if (quality === "light" || quality === "full") {
      _quality = quality;
    }
    _active = true;
    _ensureObservers();
    _syncPointerSheen();
    _bindScrollState();
    _updateAllGlassElements();
    _scheduleUpdate();
  }

  /**
   * Invalide les filtres en cache (changement de thème, de rayon, de taille)
   * et recalcule la géométrie des pilules glissantes.
   */
  function refreshLiquidGlass() {
    if (!_active) return;
    _styledEls.forEach(function (el) {
      delete el.__lgKey;
    });
    _schedulePillUpdate();
    _scheduleUpdate();
  }

  /**
   * Désactive le moteur et retire les surcharges backdrop-filter, reflets,
   * état de défilement et pilules glissantes injectées.
   */
  function disableLiquidGlass() {
    _active = false;
    if (_rafId) {
      cancelAnimationFrame(_rafId);
      _rafId = 0;
    }
    if (_lazyTimer) {
      clearTimeout(_lazyTimer);
      _lazyTimer = 0;
    }
    if (_resizeObserver) {
      _resizeObserver.disconnect();
      _resizeObserver = null;
    }
    if (_mutationObserver) {
      _mutationObserver.disconnect();
      _mutationObserver = null;
    }
    if (_themeObserver) {
      _themeObserver.disconnect();
      _themeObserver = null;
    }
    if (_windowResizeBound && typeof window !== "undefined") {
      window.removeEventListener("resize", _scheduleUpdate);
      window.removeEventListener("orientationchange", _scheduleLazyUpdate);
      window.removeEventListener("dfwol:viewchange", _onViewChange);
      _windowResizeBound = false;
    }
    _unwatchMediaQuery(_motionMql);
    _motionMql = null;
    _unwatchMediaQuery(_pointerMql);
    _pointerMql = null;

    _unbindPointerSheen();
    _unbindScrollState();
    _cleanupSlidingPills();

    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("lg-modal-open");
    }
    _observedEls.clear();
    _styledEls.forEach(function (el) {
      el.style.removeProperty("--lg-backdrop-filter");
      delete el.__lgKey;
    });
    _styledEls.clear();
  }

  window.DFWolLiquidGlass = {
    supportsLiquidGlassRefraction: supportsLiquidGlassRefraction,
    getDisplacementMap: getDisplacementMap,
    getDisplacementFilter: getDisplacementFilter,
    setLiquidGlassQuality: setLiquidGlassQuality,
    enableLiquidGlass: enableLiquidGlass,
    refreshLiquidGlass: refreshLiquidGlass,
    disableLiquidGlass: disableLiquidGlass
  };
})();
