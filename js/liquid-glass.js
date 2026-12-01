/**
 * liquid-glass.js — Moteur Liquid Glass (réfraction SVG + aberration chromatique)
 * Adapté de nikdelvin/liquid-glass (MIT License, Copyright (c) 2025 Nikita Stadnik)
 * https://github.com/nikdelvin/liquid-glass
 *
 * Règles appliquées (Apple HIG, iOS 26) :
 *  - Le verre reste dans la couche « contrôles / navigation » (en-tête, barres, menus,
 *    modales, notifications). Le contenu (cartes, articles, lecteur) n'est jamais en verre.
 *  - Pas de verre sur verre : les surfaces internes à une surface de verre restent mates.
 *  - Dégradé de repli GPU quand la réfraction SVG n'est pas supportée (Safari/Firefox).
 *  - Désactivé si l'utilisateur demande « Réduire la transparence ».
 *
 * API publique : window.DFWolLiquidGlass
 */
(function () {
  "use strict";

  var FILTER_CACHE_MAX = 64;
  var MAX_MAP_DIM = 240;
  var LARGE_SURFACE_AREA = 140000;

  var _mapCache = new Map();
  var _filterCache = new Map();

  var _mapCanvas = null;
  var _mapCtx = null;
  var _innerCanvas = null;
  var _innerCtx = null;

  var _active = false;
  var _quality = "full"; // 'full' (réfraction SVG) | 'light' (flou GPU rapide)
  var _rafId = 0;
  var _lazyTimer = 0;
  var _resizeObserver = null;
  var _mutationObserver = null;
  var _themeObserver = null;
  var _windowResizeBound = false;
  var _observedEls = new Set();
  var _styledEls = new Set();

  /* ------------------------------------------------------------------
     Couche contrôles uniquement : jamais de verre sur le contenu.
     ------------------------------------------------------------------ */
  var GLASS_TARGETS_FULL = [
    {
      selector: ".jw-header-top-wrap",
      depth: 16, strength: 92, chromaticAberration: 7,
      blur: 2, saturate: 1.9, brightness: 1.08
    },
    {
      selector: ".jw-primary-nav",
      depth: 14, strength: 76, chromaticAberration: 5,
      blur: 2, saturate: 1.85, brightness: 1.04
    },
    {
      selector: ".card.bible-jwl-shell",
      depth: 14, strength: 74, chromaticAberration: 5,
      blur: 2, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".mobile-bottom-nav",
      depth: 16, strength: 90, chromaticAberration: 7,
      blur: 2, saturate: 1.9, brightness: 1.08
    },
    {
      selector: ".global-audio-bar",
      depth: 14, strength: 80, chromaticAberration: 5,
      blur: 2.5, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".peek-modal, .cmd-palette-modal",
      depth: 16, strength: 94, chromaticAberration: 7,
      blur: 3, saturate: 1.95, brightness: 1.07
    },
    {
      selector: ".toast",
      depth: 10, strength: 58, chromaticAberration: 0,
      blur: 3, saturate: 1.75, brightness: 1.06
    },
    {
      selector: ".jwl-context-menu, .dfwol-hover-popover, .text-selection-toolbar, .in-reader-find-bar, .audio-queue-drawer",
      depth: 12, strength: 72, chromaticAberration: 4,
      blur: 2.5, saturate: 1.8, brightness: 1.06
    },
    {
      selector: ".global-study-panel",
      depth: 14, strength: 76, chromaticAberration: 4,
      blur: 3, saturate: 1.75, brightness: 1.05
    }
  ];

  var GLASS_TARGETS_LIGHT = [
    {
      selector: ".jw-header-top-wrap",
      depth: 16, strength: 82, chromaticAberration: 0,
      blur: 2.5, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".jw-primary-nav",
      depth: 14, strength: 68, chromaticAberration: 0,
      blur: 2.5, saturate: 1.8, brightness: 1.04
    },
    {
      selector: ".card.bible-jwl-shell",
      depth: 14, strength: 66, chromaticAberration: 0,
      blur: 2.5, saturate: 1.8, brightness: 1.05
    },
    {
      selector: ".mobile-bottom-nav",
      depth: 16, strength: 80, chromaticAberration: 0,
      blur: 2.5, saturate: 1.85, brightness: 1.06
    },
    {
      selector: ".global-audio-bar",
      depth: 14, strength: 72, chromaticAberration: 0,
      blur: 3, saturate: 1.8, brightness: 1.05
    },
    {
      selector: ".peek-modal, .cmd-palette-modal",
      depth: 16, strength: 84, chromaticAberration: 0,
      blur: 3.5, saturate: 1.85, brightness: 1.05
    }
  ];

  var _supportsRefraction = null;

  function _allTargetSelector() {
    var list = [];
    var all = GLASS_TARGETS_FULL.concat(GLASS_TARGETS_LIGHT);
    for (var i = 0; i < all.length; i++) list.push(all[i].selector);
    return list.join(",");
  }

  function _reducedTransparency() {
    try {
      return window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
    } catch (_) {
      return false;
    }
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

    if (_ensureMapCanvases(mapW, mapH)) {
      var inner = _innerCtx;
      inner.filter = "none";
      inner.globalCompositeOperation = "source-over";
      inner.fillStyle = "#000080";
      inner.fillRect(0, 0, mapW, mapH);

      inner.globalCompositeOperation = "screen";
      var gradY = inner.createLinearGradient(0, mapH * y1, 0, mapH * y2);
      gradY.addColorStop(0, "#00ff00");
      gradY.addColorStop(1, "#000000");
      inner.fillStyle = gradY;
      inner.fillRect(0, 0, mapW, mapH);

      var gradX = inner.createLinearGradient(mapW * x1, 0, mapW * x2, 0);
      gradX.addColorStop(0, "#ff0000");
      gradX.addColorStop(1, "#000000");
      inner.fillStyle = gradX;
      inner.fillRect(0, 0, mapW, mapH);

      inner.globalCompositeOperation = "source-over";
      inner.filter = "blur(" + mapD + "px)";
      inner.fillStyle = "#808080";
      _fillRoundedRect(inner, mapD, mapD, mapW - 2 * mapD, mapH - 2 * mapD, mapR);
      inner.filter = "none";

      var main = _mapCtx;
      main.filter = "none";
      main.fillStyle = "#808080";
      main.fillRect(0, 0, mapW, mapH);
      main.filter = "blur(2px)";
      main.drawImage(_innerCanvas, 0, 0);
      main.filter = "none";

      var pngUri = _mapCanvas.toDataURL("image/png");
      _cacheSet(_mapCache, mapKey, pngUri);
      return pngUri;
    }

    var svg = '<svg height="' + mapH + '" width="' + mapW + '" viewBox="0 0 ' + mapW + " " + mapH +
      '" xmlns="http://www.w3.org/2000/svg"><style>.mix{mix-blend-mode:screen;}</style><defs>' +
      '<linearGradient id="Y" x1="0" x2="0" y1="' + Math.round(y1 * 100) + '%" y2="' + Math.round(y2 * 100) + '%">' +
      '<stop offset="0%" stop-color="#0F0"/><stop offset="100%" stop-color="#000"/></linearGradient>' +
      '<linearGradient id="X" x1="' + Math.round(x1 * 100) + '%" x2="' + Math.round(x2 * 100) + '%" y1="0" y2="0">' +
      '<stop offset="0%" stop-color="#F00"/><stop offset="100%" stop-color="#000"/></linearGradient></defs>' +
      '<rect x="0" y="0" height="' + mapH + '" width="' + mapW + '" fill="#808080"/>' +
      '<g filter="blur(2px)"><rect x="0" y="0" height="' + mapH + '" width="' + mapW + '" fill="#000080"/>' +
      '<rect x="0" y="0" height="' + mapH + '" width="' + mapW + '" fill="url(#Y)" class="mix"/>' +
      '<rect x="0" y="0" height="' + mapH + '" width="' + mapW + '" fill="url(#X)" class="mix"/>' +
      '<rect x="' + mapD + '" y="' + mapD + '" height="' + (mapH - 2 * mapD) + '" width="' + (mapW - 2 * mapD) +
      '" fill="#808080" rx="' + mapR + '" ry="' + mapR + '" filter="blur(' + mapD + 'px)"/></g></svg>';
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

  function _applyGlassToElement(el, cfg) {
    if (!el || !el.isConnected) return;
    if (el.hasAttribute("data-no-glass")) return;
    if (_resizeObserver && !_observedEls.has(el)) {
      _resizeObserver.observe(el);
      _observedEls.add(el);
    }

    var rect = el.getBoundingClientRect();
    var width = Math.round(rect.width);
    var height = Math.round(rect.height);
    if (width < 16 || height < 16) return;

    var cs = getComputedStyle(el);
    var parsedRadius = parseFloat(cs.borderTopLeftRadius);
    var radius = Number.isFinite(parsedRadius) ? Math.round(parsedRadius) : 16;
    var isLight = _isLightScheme();
    var brightness = isLight ? Math.min(cfg.brightness, 1.05) : cfg.brightness;

    var qW = Math.round(width / 8) * 8;
    var qH = Math.round(height / 8) * 8;
    var elemKey = qW + "x" + qH + ":" + radius + ":" + cfg.depth + ":" + cfg.strength + ":" +
      cfg.chromaticAberration + ":" + cfg.blur + ":" + cfg.saturate + ":" + brightness;
    if (el.__lgKey === elemKey) return;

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
  }

  function _syncModalOpenClass() {
    if (!document.body) return;
    var hasModal = !!document.querySelector(".modal-backdrop:not(.hidden)");
    document.body.classList.toggle("lg-modal-open", hasModal);
  }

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
        handled.add(el);
        _applyGlassToElement(el, cfg);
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

  function _ensureObservers() {
    if (!_resizeObserver && typeof ResizeObserver === "function") {
      _resizeObserver = new ResizeObserver(function () {
        _scheduleUpdate();
      });
    }
    if (!_windowResizeBound && typeof window !== "undefined") {
      window.addEventListener("resize", _scheduleUpdate, { passive: true });
      window.addEventListener("orientationchange", _scheduleLazyUpdate, { passive: true });
      _windowResizeBound = true;
    }
    if (!_mutationObserver && typeof MutationObserver === "function") {
      var targetSelector = _allTargetSelector();
      _mutationObserver = new MutationObserver(function (records) {
        var relevant = false;
        for (var i = 0; i < records.length; i++) {
          var rec = records[i];
          if (rec.type === "childList") {
            if (rec.addedNodes.length || rec.removedNodes.length) {
              relevant = true;
              break;
            }
          } else if (rec.type === "attributes") {
            var node = rec.target;
            if (node && node.nodeType === 1) {
              try {
                if (node.matches(targetSelector) || node.closest(targetSelector)) {
                  relevant = true;
                  break;
                }
              } catch (_) {}
            }
          }
        }
        if (relevant) _scheduleLazyUpdate();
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
    if (_reducedTransparency()) {
      disableLiquidGlass();
      return;
    }
    if (quality === "light" || quality === "full") {
      _quality = quality;
    }
    _active = true;
    _ensureObservers();
    _updateAllGlassElements();
    _scheduleUpdate();
  }

  /**
   * Invalide les filtres en cache (changement de thème, de rayon, de taille).
   */
  function refreshLiquidGlass() {
    if (!_active) return;
    _styledEls.forEach(function (el) {
      delete el.__lgKey;
    });
    _scheduleUpdate();
  }

  /**
   * Désactive le moteur et retire les surcharges backdrop-filter.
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
      _windowResizeBound = false;
    }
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
