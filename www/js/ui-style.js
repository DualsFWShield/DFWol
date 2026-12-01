/**
 * ui-style.js — Sélecteur de style d'interface DFWol.
 *
 * « Liquid Glass » (par défaut) est la couche de contrôles en verre d'Apple :
 * en-tête, navigation, lecteur audio, modales, menus et notifications.
 * « Classique JW.org » conserve l'interface d'origine, sans verre.
 *
 * Le choix est mémorisé dans localStorage (clé « dfwol_ui_style »).
 * API publique : window.DFWolUiStyle
 */
(function () {
  "use strict";

  var STORAGE_KEY = "dfwol_ui_style";
  var DEFAULT_STYLE = "glass";

  var UI_STYLES = {
    glass: {
      id: "glass",
      label: "Liquid Glass (Apple)",
      description: "Barres et contrôles en verre flottant au-dessus du contenu."
    },
    classic: {
      id: "classic",
      label: "Classique JW.org",
      description: "Interface JW.org d'origine, surfaces opaques."
    }
  };

  var _current = DEFAULT_STYLE;
  var _initialized = false;
  var _reducedTransparencyQuery = null;
  var _quality = "full";

  function _readStored() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw && UI_STYLES[raw]) return raw;
    } catch (_) {}
    return null;
  }

  function _store(style) {
    try {
      localStorage.setItem(STORAGE_KEY, style);
    } catch (_) {}
  }

  /**
   * Détecte un appareil modeste pour basculer le verre en qualité « allégée ».
   */
  function _detectQuality() {
    try {
      var mem = navigator.deviceMemory;
      var cores = navigator.hardwareConcurrency;
      if (typeof mem === "number" && mem > 0 && mem <= 4) return "light";
      if (typeof cores === "number" && cores > 0 && cores <= 4) return "light";
      var saveData = navigator.connection && navigator.connection.saveData;
      if (saveData) return "light";
    } catch (_) {}
    return "full";
  }

  function _isLowEnd() {
    return _quality === "light";
  }

  function _reducedTransparency() {
    try {
      return window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
    } catch (_) {
      return false;
    }
  }

  /**
   * En contraste élevé les surfaces deviennent opaques : la réfraction n'a plus
   * d'effet visible et coûte cher, on coupe le moteur.
   */
  function _highContrast() {
    try {
      return window.matchMedia("(prefers-contrast: more)").matches;
    } catch (_) {
      return false;
    }
  }

  /**
   * Active ou coupe le moteur de réfraction selon le style et l'accessibilité.
   */
  function _syncEngine() {
    var glass = window.DFWolLiquidGlass;
    if (!glass) return;

    var shouldRun =
      _current === "glass" &&
      !_reducedTransparency() &&
      !_highContrast() &&
      !_isLowEnd();

    if (shouldRun) {
      glass.enableLiquidGlass(_quality);
    } else {
      glass.disableLiquidGlass();
    }
  }

  /**
   * Applique un style d'interface.
   * @param {'glass'|'classic'} style
   * @param {{ persist?: boolean }} [opts]
   */
  function apply(style, opts) {
    var next = UI_STYLES[style] ? style : DEFAULT_STYLE;
    var persist = !opts || opts.persist !== false;
    _current = next;

    document.documentElement.setAttribute("data-ui-style", next);
    document.documentElement.classList.toggle("lg-low-end", _isLowEnd());

    if (persist) _store(next);

    // Laisse le navigateur peindre le nouveau style avant de générer les filtres.
    _syncEngine();

    document.dispatchEvent(
      new CustomEvent("dfwol:uistylechange", { detail: { style: next } })
    );

    return next;
  }

  function get() {
    return _current;
  }

  function toggle() {
    return apply(_current === "glass" ? "classic" : "glass");
  }

  function _onReducedTransparencyChange() {
    _syncEngine();
  }

  function _watchMedia(query, handler) {
    try {
      var mql = window.matchMedia(query);
      if (mql.addEventListener) {
        mql.addEventListener("change", handler);
      } else if (mql.addListener) {
        mql.addListener(handler);
      }
      return mql;
    } catch (_) {
      return null;
    }
  }

  function init() {
    if (_initialized) return _current;
    _initialized = true;

    _quality = _detectQuality();

    var stored = _readStored();
    var attr = document.documentElement.getAttribute("data-ui-style");
    var initial = stored || (UI_STYLES[attr] ? attr : DEFAULT_STYLE);

    apply(initial, { persist: false });

    _reducedTransparencyQuery = _watchMedia(
      "(prefers-reduced-transparency: reduce)",
      _onReducedTransparencyChange
    );
    _watchMedia("(prefers-contrast: more)", _onReducedTransparencyChange);

    // Les polices / tailles peuvent changer après le chargement : on rafraîchit.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (_current === "glass" && window.DFWolLiquidGlass) {
          window.DFWolLiquidGlass.refreshLiquidGlass();
        }
      });
    }

    return _current;
  }

  window.DFWolUiStyle = {
    STYLES: UI_STYLES,
    DEFAULT: DEFAULT_STYLE,
    STORAGE_KEY: STORAGE_KEY,
    init: init,
    apply: apply,
    get: get,
    toggle: toggle
  };

  // Auto-initialisation : l'attribut data-ui-style est déjà posé par le script
  // anti-flash du <head> ; on démarre le moteur dès que le DOM est prêt.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      if (!_initialized) init();
    });
  } else {
    init();
  }
})();
