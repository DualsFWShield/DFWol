/* ==========================================================================
   DFWol Studio — Graphe Interactif des Connexions Bibliques
   Livres (66) -> Chapitres -> Versets (données canoniques + WOL.jw.org en direct)
   Taille des nœuds proportionnelle au nombre de connexions.
   ========================================================================== */

window.DFWolBibleGraph = (function () {
  "use strict";

  const WOL_GRAPH_CACHE_KEY = "dfwol_bible_graph_wol_v1";
  const MAX_CACHED_CHAPTERS = 180;

  // Catégories de groupes conformes à DFWolBible
  const GROUP_META = {
    pentateuch: { labelFr: "Pentateuque", labelEn: "Pentateuch", colorLight: "#4a6da7", colorDark: "#7ea3e0" },
    historical: { labelFr: "Historiques", labelEn: "Historical", colorLight: "#0f766e", colorDark: "#34d399" },
    poetic: { labelFr: "Poétiques & Sagesse", labelEn: "Poetic & Wisdom", colorLight: "#7c3aed", colorDark: "#a78bfa" },
    prophets: { labelFr: "Prophètes", labelEn: "Prophets", colorLight: "#b45309", colorDark: "#fbbf24" },
    gospels: { labelFr: "Évangiles", labelEn: "Gospels", colorLight: "#2563eb", colorDark: "#60a5fa" },
    acts: { labelFr: "Actes", labelEn: "Acts", colorLight: "#0891b2", colorDark: "#22d3ee" },
    letters: { labelFr: "Lettres", labelEn: "Letters", colorLight: "#db2777", colorDark: "#f472b6" },
    revelation: { labelFr: "Révélation", labelEn: "Revelation", colorLight: "#5b4682", colorDark: "#c084fc" }
  };

  const THEME_TAGS = {
    creation: { fr: "Création & Souveraineté", en: "Creation & Sovereignty" },
    covenant: { fr: "Alliances & Promesses", en: "Covenants & Promises" },
    messiah: { fr: "Prophéties messianiques", en: "Messianic Prophecies" },
    kingdom: { fr: "Royaume de Dieu", en: "God's Kingdom" },
    ransom: { fr: "Rançon & Salut", en: "Ransom & Salvation" },
    wisdom: { fr: "Sagesse & Prière", en: "Wisdom & Prayer" },
    worship: { fr: "Culte & Sainteté", en: "Worship & Holiness" },
    hope: { fr: "Résurrection & Espérance", en: "Resurrection & Hope" },
    judgment: { fr: "Fidélité & Jugement", en: "Faithfulness & Judgment" },
    gospel: { fr: "Parallèles & Ministère", en: "Gospel Parallels & Ministry" }
  };

  // [srcBook, srcCh, srcV, dstBook, dstCh, dstV, weight, themeKey]
  // Références réelles vérifiables reliant les 66 livres canoniques (NWT).
  const CURATED_ANCHORS = [
    // --- Genèse (1) & Pentateuque (2-5) ---
    [1, 1, 1, 43, 1, 1, 3, "creation"],
    [1, 1, 1, 58, 11, 3, 2, "creation"],
    [1, 1, 1, 19, 33, 6, 2, "creation"],
    [1, 1, 26, 51, 1, 15, 3, "creation"],
    [1, 1, 27, 40, 19, 4, 2, "creation"],
    [1, 1, 28, 19, 8, 6, 2, "creation"],
    [1, 2, 2, 58, 4, 4, 2, "creation"],
    [1, 2, 7, 46, 15, 45, 3, "creation"],
    [1, 2, 9, 66, 22, 2, 3, "hope"],
    [1, 2, 24, 49, 5, 31, 2, "covenant"],
    [1, 3, 15, 66, 12, 9, 4, "messiah"],
    [1, 3, 15, 45, 16, 20, 3, "messiah"],
    [1, 3, 15, 48, 4, 4, 2, "messiah"],
    [1, 3, 19, 45, 5, 12, 3, "ransom"],
    [1, 6, 14, 60, 3, 20, 2, "judgment"],
    [1, 7, 11, 61, 3, 6, 2, "judgment"],
    [1, 9, 4, 44, 15, 29, 2, "worship"],
    [1, 12, 3, 48, 3, 8, 3, "covenant"],
    [1, 12, 3, 44, 3, 25, 2, "covenant"],
    [1, 14, 18, 58, 7, 1, 3, "messiah"],
    [1, 15, 6, 45, 4, 3, 3, "covenant"],
    [1, 15, 6, 59, 2, 23, 2, "covenant"],
    [1, 19, 24, 42, 17, 29, 2, "judgment"],
    [1, 19, 24, 65, 1, 7, 2, "judgment"],
    [1, 22, 18, 48, 3, 16, 3, "messiah"],
    [1, 22, 12, 43, 3, 16, 2, "ransom"],
    [1, 28, 12, 43, 1, 51, 2, "messiah"],
    [1, 49, 10, 66, 5, 5, 3, "kingdom"],

    [2, 3, 6, 40, 22, 32, 2, "covenant"],
    [2, 3, 14, 43, 8, 58, 2, "messiah"],
    [2, 3, 15, 19, 83, 18, 3, "worship"],
    [2, 12, 46, 43, 19, 36, 3, "ransom"],
    [2, 12, 13, 46, 5, 7, 3, "ransom"],
    [2, 14, 21, 46, 10, 1, 2, "covenant"],
    [2, 15, 2, 66, 15, 3, 2, "worship"],
    [2, 16, 4, 43, 6, 31, 2, "messiah"],
    [2, 19, 6, 60, 2, 9, 3, "kingdom"],
    [2, 19, 6, 66, 1, 6, 2, "kingdom"],
    [2, 20, 12, 49, 6, 2, 2, "worship"],
    [2, 24, 8, 58, 9, 20, 3, "covenant"],
    [2, 25, 40, 58, 8, 5, 2, "worship"],
    [2, 34, 6, 19, 86, 15, 2, "wisdom"],

    [3, 11, 44, 60, 1, 16, 2, "worship"],
    [3, 16, 15, 58, 9, 7, 3, "ransom"],
    [3, 16, 27, 58, 13, 11, 2, "ransom"],
    [3, 17, 11, 58, 9, 22, 3, "ransom"],
    [3, 18, 5, 45, 10, 5, 2, "covenant"],
    [3, 19, 18, 40, 22, 39, 3, "worship"],
    [3, 19, 18, 45, 13, 9, 2, "worship"],
    [3, 19, 18, 59, 2, 8, 2, "worship"],
    [3, 26, 12, 47, 6, 16, 2, "covenant"],

    [4, 14, 21, 23, 11, 9, 2, "kingdom"],
    [4, 16, 5, 65, 1, 11, 2, "judgment"],
    [4, 21, 9, 43, 3, 14, 3, "ransom"],
    [4, 24, 17, 66, 22, 16, 2, "messiah"],
    [4, 25, 1, 46, 10, 8, 2, "judgment"],
    [4, 35, 11, 58, 6, 18, 2, "ransom"],

    [5, 6, 4, 41, 12, 29, 3, "worship"],
    [5, 6, 5, 40, 22, 37, 3, "worship"],
    [5, 6, 16, 40, 4, 7, 2, "gospel"],
    [5, 8, 3, 40, 4, 4, 3, "wisdom"],
    [5, 18, 15, 44, 3, 22, 3, "messiah"],
    [5, 18, 15, 43, 1, 45, 2, "messiah"],
    [5, 19, 15, 40, 18, 16, 2, "worship"],
    [5, 21, 23, 48, 3, 13, 3, "ransom"],
    [5, 25, 4, 46, 9, 9, 2, "wisdom"],
    [5, 25, 4, 54, 5, 18, 2, "wisdom"],
    [5, 30, 14, 45, 10, 8, 2, "covenant"],
    [5, 32, 35, 45, 12, 19, 2, "judgment"],
    [5, 32, 43, 45, 15, 10, 2, "covenant"],

    // --- Livres Historiques (6-17) ---
    [6, 1, 5, 58, 13, 5, 2, "covenant"],
    [6, 2, 1, 59, 2, 25, 2, "covenant"],
    [6, 6, 20, 58, 11, 30, 2, "hope"],
    [6, 24, 15, 5, 30, 19, 2, "worship"],
    [7, 4, 14, 19, 83, 9, 2, "judgment"],
    [7, 7, 2, 58, 11, 32, 2, "hope"],
    [7, 16, 30, 58, 11, 32, 2, "hope"],
    [8, 1, 16, 8, 4, 14, 2, "covenant"],
    [8, 4, 18, 40, 1, 5, 3, "messiah"],
    [8, 4, 17, 42, 3, 32, 2, "messiah"],
    [9, 2, 1, 42, 1, 46, 2, "wisdom"],
    [9, 13, 14, 44, 13, 22, 2, "kingdom"],
    [9, 15, 22, 28, 6, 6, 2, "worship"],
    [9, 21, 6, 40, 12, 3, 2, "gospel"],
    [10, 7, 12, 42, 1, 32, 3, "kingdom"],
    [10, 7, 14, 58, 1, 5, 3, "kingdom"],
    [10, 7, 16, 44, 2, 30, 2, "kingdom"],
    [10, 22, 50, 45, 15, 9, 2, "worship"],
    [11, 8, 27, 44, 7, 48, 2, "worship"],
    [11, 10, 1, 40, 12, 42, 2, "kingdom"],
    [11, 17, 1, 59, 5, 17, 2, "wisdom"],
    [11, 19, 10, 45, 11, 3, 2, "judgment"],
    [12, 1, 8, 42, 9, 54, 2, "judgment"],
    [12, 5, 14, 42, 4, 27, 2, "gospel"],
    [12, 19, 15, 23, 37, 15, 3, "worship"],
    [12, 25, 21, 24, 52, 27, 2, "judgment"],
    [13, 16, 23, 19, 96, 1, 2, "worship"],
    [13, 17, 11, 10, 7, 12, 3, "kingdom"],
    [13, 29, 11, 66, 4, 11, 2, "kingdom"],
    [14, 6, 18, 11, 8, 27, 2, "worship"],
    [14, 20, 20, 23, 7, 9, 2, "wisdom"],
    [14, 36, 23, 15, 1, 2, 3, "covenant"],
    [15, 1, 1, 23, 44, 28, 2, "covenant"],
    [15, 7, 10, 19, 119, 97, 2, "wisdom"],
    [16, 8, 8, 5, 31, 11, 2, "worship"],
    [16, 9, 6, 44, 4, 24, 2, "creation"],
    [16, 9, 17, 2, 34, 6, 2, "wisdom"],
    [17, 4, 14, 19, 124, 8, 2, "hope"],
    [17, 9, 22, 66, 11, 10, 1, "judgment"],

    // --- Poétiques & Sagesse (18-22) ---
    [18, 1, 6, 66, 12, 9, 2, "judgment"],
    [18, 5, 13, 46, 3, 19, 2, "wisdom"],
    [18, 14, 14, 43, 5, 28, 3, "hope"],
    [18, 19, 25, 46, 15, 20, 2, "hope"],
    [18, 26, 7, 23, 40, 22, 2, "creation"],
    [18, 38, 4, 19, 104, 5, 2, "creation"],
    [18, 42, 5, 59, 5, 11, 2, "wisdom"],

    [19, 2, 1, 44, 4, 25, 3, "kingdom"],
    [19, 2, 7, 44, 13, 33, 3, "messiah"],
    [19, 2, 7, 58, 1, 5, 3, "messiah"],
    [19, 2, 9, 66, 12, 5, 3, "kingdom"],
    [19, 8, 2, 40, 21, 16, 2, "messiah"],
    [19, 8, 5, 58, 2, 7, 3, "messiah"],
    [19, 16, 10, 44, 2, 27, 3, "hope"],
    [19, 19, 4, 45, 10, 18, 2, "creation"],
    [19, 22, 1, 40, 27, 46, 3, "messiah"],
    [19, 22, 18, 43, 19, 24, 3, "messiah"],
    [19, 23, 1, 43, 10, 11, 2, "hope"],
    [19, 24, 1, 46, 10, 26, 2, "creation"],
    [19, 34, 8, 60, 2, 3, 2, "wisdom"],
    [19, 34, 20, 43, 19, 36, 2, "messiah"],
    [19, 37, 11, 40, 5, 5, 3, "kingdom"],
    [19, 37, 29, 23, 65, 22, 3, "hope"],
    [19, 40, 7, 58, 10, 7, 3, "messiah"],
    [19, 45, 6, 58, 1, 8, 3, "kingdom"],
    [19, 51, 4, 45, 3, 4, 2, "wisdom"],
    [19, 68, 18, 49, 4, 8, 2, "kingdom"],
    [19, 69, 9, 43, 2, 17, 2, "messiah"],
    [19, 69, 21, 40, 27, 34, 2, "messiah"],
    [19, 72, 8, 38, 9, 10, 2, "kingdom"],
    [19, 78, 2, 40, 13, 35, 2, "gospel"],
    [19, 82, 6, 43, 10, 34, 2, "gospel"],
    [19, 83, 18, 23, 42, 8, 3, "worship"],
    [19, 83, 18, 45, 10, 13, 2, "worship"],
    [19, 89, 3, 44, 13, 34, 2, "covenant"],
    [19, 90, 4, 61, 3, 8, 2, "wisdom"],
    [19, 91, 11, 40, 4, 6, 2, "gospel"],
    [19, 95, 7, 58, 3, 7, 3, "covenant"],
    [19, 102, 25, 58, 1, 10, 2, "creation"],
    [19, 104, 4, 58, 1, 7, 2, "creation"],
    [19, 110, 1, 40, 22, 44, 4, "kingdom"],
    [19, 110, 1, 44, 2, 34, 3, "kingdom"],
    [19, 110, 4, 58, 5, 6, 3, "messiah"],
    [19, 118, 22, 40, 21, 42, 3, "messiah"],
    [19, 118, 22, 60, 2, 7, 2, "messiah"],
    [19, 145, 13, 27, 4, 3, 2, "kingdom"],

    [20, 3, 11, 58, 12, 5, 2, "wisdom"],
    [20, 3, 34, 59, 4, 6, 2, "wisdom"],
    [20, 3, 34, 60, 5, 5, 2, "wisdom"],
    [20, 8, 22, 51, 1, 15, 3, "creation"],
    [20, 8, 22, 66, 3, 14, 2, "creation"],
    [20, 25, 21, 45, 12, 20, 3, "wisdom"],
    [20, 26, 11, 61, 2, 22, 2, "wisdom"],

    [21, 3, 1, 21, 8, 6, 1, "wisdom"],
    [21, 7, 20, 45, 3, 23, 2, "wisdom"],
    [21, 9, 5, 43, 11, 11, 2, "hope"],
    [21, 12, 7, 1, 3, 19, 2, "hope"],
    [21, 12, 13, 40, 22, 37, 2, "wisdom"],

    [22, 2, 16, 49, 5, 25, 2, "covenant"],
    [22, 4, 7, 66, 19, 7, 2, "covenant"],
    [22, 8, 6, 46, 13, 8, 2, "wisdom"],

    // --- Prophètes Majeurs & Mineurs (23-39) ---
    [23, 2, 2, 33, 4, 1, 3, "kingdom"],
    [23, 6, 3, 66, 4, 8, 3, "worship"],
    [23, 6, 9, 40, 13, 14, 3, "gospel"],
    [23, 6, 10, 44, 28, 26, 2, "gospel"],
    [23, 7, 14, 40, 1, 23, 3, "messiah"],
    [23, 9, 6, 42, 1, 32, 3, "kingdom"],
    [23, 11, 1, 45, 15, 12, 3, "messiah"],
    [23, 11, 6, 23, 65, 25, 3, "kingdom"],
    [23, 25, 8, 46, 15, 54, 3, "hope"],
    [23, 25, 8, 66, 21, 4, 3, "hope"],
    [23, 28, 16, 60, 2, 6, 3, "messiah"],
    [23, 28, 16, 45, 9, 33, 2, "messiah"],
    [23, 29, 13, 40, 15, 8, 2, "worship"],
    [23, 35, 5, 40, 11, 5, 3, "kingdom"],
    [23, 40, 3, 41, 1, 3, 3, "messiah"],
    [23, 40, 8, 60, 1, 25, 2, "wisdom"],
    [23, 40, 13, 45, 11, 34, 2, "creation"],
    [23, 42, 1, 40, 12, 18, 3, "messiah"],
    [23, 43, 10, 43, 17, 3, 2, "worship"],
    [23, 45, 23, 50, 2, 10, 3, "kingdom"],
    [23, 49, 6, 44, 13, 47, 2, "gospel"],
    [23, 52, 7, 45, 10, 15, 2, "gospel"],
    [23, 53, 4, 40, 8, 17, 3, "ransom"],
    [23, 53, 5, 60, 2, 24, 3, "ransom"],
    [23, 53, 7, 44, 8, 32, 3, "ransom"],
    [23, 53, 12, 42, 22, 37, 2, "ransom"],
    [23, 54, 13, 43, 6, 45, 2, "wisdom"],
    [23, 55, 1, 66, 22, 17, 3, "hope"],
    [23, 61, 1, 42, 4, 18, 3, "messiah"],
    [23, 65, 17, 61, 3, 13, 3, "hope"],
    [23, 65, 17, 66, 21, 1, 3, "hope"],
    [23, 66, 1, 44, 7, 49, 2, "creation"],

    [24, 7, 11, 40, 21, 13, 2, "worship"],
    [24, 9, 24, 46, 1, 31, 2, "wisdom"],
    [24, 17, 10, 66, 2, 23, 2, "judgment"],
    [24, 23, 5, 42, 1, 69, 2, "kingdom"],
    [24, 25, 11, 27, 9, 2, 3, "judgment"],
    [24, 31, 15, 40, 2, 18, 2, "messiah"],
    [24, 31, 31, 58, 8, 8, 4, "covenant"],
    [24, 31, 33, 58, 10, 16, 3, "covenant"],
    [24, 31, 31, 42, 22, 20, 2, "covenant"],
    [24, 51, 8, 66, 18, 2, 3, "judgment"],
    [24, 51, 45, 66, 18, 4, 3, "judgment"],

    [25, 3, 22, 47, 1, 3, 2, "hope"],
    [25, 3, 25, 19, 37, 7, 2, "hope"],
    [25, 3, 40, 47, 13, 5, 1, "wisdom"],

    [26, 1, 5, 66, 4, 6, 3, "kingdom"],
    [26, 9, 4, 66, 7, 3, 2, "judgment"],
    [26, 34, 23, 43, 10, 11, 3, "kingdom"],
    [26, 36, 26, 47, 3, 3, 2, "covenant"],
    [26, 37, 27, 66, 21, 3, 3, "covenant"],
    [26, 38, 2, 66, 20, 8, 3, "judgment"],
    [26, 47, 1, 66, 22, 1, 3, "hope"],

    [27, 2, 44, 66, 11, 15, 4, "kingdom"],
    [27, 2, 44, 46, 15, 24, 3, "kingdom"],
    [27, 7, 13, 40, 24, 30, 3, "kingdom"],
    [27, 7, 13, 66, 1, 7, 3, "kingdom"],
    [27, 7, 27, 42, 1, 33, 2, "kingdom"],
    [27, 9, 27, 40, 24, 15, 3, "messiah"],
    [27, 12, 2, 43, 5, 28, 3, "hope"],
    [27, 12, 3, 40, 13, 43, 2, "hope"],

    [28, 2, 23, 45, 9, 25, 2, "covenant"],
    [28, 2, 23, 60, 2, 10, 2, "covenant"],
    [28, 6, 6, 40, 9, 13, 3, "worship"],
    [28, 11, 1, 40, 2, 15, 3, "messiah"],
    [28, 13, 14, 46, 15, 55, 3, "hope"],

    [29, 2, 28, 44, 2, 17, 3, "covenant"],
    [29, 2, 32, 45, 10, 13, 3, "ransom"],
    [29, 3, 13, 66, 14, 15, 2, "judgment"],

    [30, 5, 25, 44, 7, 42, 2, "judgment"],
    [30, 8, 11, 40, 5, 6, 2, "wisdom"],
    [30, 9, 11, 44, 15, 16, 3, "covenant"],

    [31, 1, 4, 24, 49, 16, 2, "judgment"],
    [31, 1, 21, 66, 11, 15, 2, "kingdom"],

    [32, 1, 17, 40, 12, 40, 3, "messiah"],
    [32, 3, 5, 42, 11, 32, 2, "gospel"],

    [33, 4, 1, 23, 2, 2, 3, "kingdom"],
    [33, 5, 2, 40, 2, 6, 3, "messiah"],
    [33, 6, 8, 40, 23, 23, 2, "wisdom"],
    [33, 7, 6, 40, 10, 35, 2, "gospel"],

    [34, 1, 15, 23, 52, 7, 2, "kingdom"],
    [34, 3, 1, 66, 18, 2, 2, "judgment"],

    [35, 2, 4, 45, 1, 17, 3, "ransom"],
    [35, 2, 4, 48, 3, 11, 2, "ransom"],
    [35, 2, 4, 58, 10, 38, 2, "hope"],
    [35, 1, 5, 44, 13, 41, 2, "judgment"],

    [36, 2, 3, 40, 5, 5, 2, "hope"],
    [36, 3, 8, 66, 16, 16, 2, "judgment"],
    [36, 3, 9, 44, 2, 4, 2, "worship"],

    [37, 2, 6, 58, 12, 26, 3, "kingdom"],
    [37, 2, 9, 66, 21, 22, 2, "kingdom"],

    [38, 3, 2, 65, 1, 9, 2, "judgment"],
    [38, 4, 6, 66, 11, 4, 2, "kingdom"],
    [38, 9, 9, 40, 21, 5, 3, "messiah"],
    [38, 9, 9, 43, 12, 15, 2, "messiah"],
    [38, 11, 12, 40, 26, 15, 2, "messiah"],
    [38, 12, 10, 43, 19, 37, 3, "messiah"],
    [38, 12, 10, 66, 1, 7, 2, "messiah"],
    [38, 13, 7, 40, 26, 31, 2, "messiah"],
    [38, 14, 8, 66, 22, 1, 2, "hope"],

    [39, 3, 1, 40, 11, 10, 3, "messiah"],
    [39, 3, 1, 41, 1, 2, 2, "messiah"],
    [39, 3, 16, 66, 20, 12, 2, "hope"],
    [39, 4, 5, 42, 1, 17, 2, "messiah"],

    // --- Évangiles, Actes, Lettres & Révélation (40-66) ---
    [40, 3, 17, 41, 1, 11, 2, "gospel"],
    [40, 4, 17, 41, 1, 15, 2, "kingdom"],
    [40, 5, 3, 42, 6, 20, 2, "gospel"],
    [40, 6, 10, 42, 11, 2, 3, "kingdom"],
    [40, 7, 12, 42, 6, 31, 2, "gospel"],
    [40, 16, 16, 41, 8, 29, 2, "messiah"],
    [40, 22, 37, 41, 12, 30, 2, "worship"],
    [40, 24, 14, 41, 13, 10, 3, "kingdom"],
    [40, 24, 3, 42, 21, 7, 3, "kingdom"],
    [40, 24, 36, 44, 1, 7, 2, "kingdom"],
    [40, 26, 28, 46, 11, 25, 3, "covenant"],
    [40, 28, 19, 44, 1, 8, 3, "gospel"],

    [41, 10, 45, 54, 2, 6, 3, "ransom"],
    [41, 12, 30, 42, 10, 27, 2, "worship"],
    [41, 16, 15, 51, 1, 23, 2, "gospel"],

    [42, 1, 32, 43, 18, 36, 2, "kingdom"],
    [42, 4, 18, 44, 10, 38, 2, "messiah"],
    [42, 22, 29, 66, 20, 4, 3, "kingdom"],
    [42, 23, 43, 66, 2, 7, 3, "hope"],

    [43, 1, 1, 62, 1, 1, 3, "creation"],
    [43, 1, 14, 58, 2, 14, 2, "messiah"],
    [43, 1, 29, 66, 5, 6, 3, "ransom"],
    [43, 3, 16, 45, 5, 8, 3, "ransom"],
    [43, 3, 16, 62, 4, 9, 3, "ransom"],
    [43, 5, 28, 46, 15, 22, 3, "hope"],
    [43, 10, 16, 66, 7, 9, 3, "kingdom"],
    [43, 13, 34, 62, 3, 23, 2, "worship"],
    [43, 14, 6, 44, 4, 12, 3, "ransom"],
    [43, 17, 3, 54, 2, 4, 2, "wisdom"],
    [43, 18, 36, 66, 11, 15, 2, "kingdom"],

    [44, 2, 33, 49, 4, 8, 2, "kingdom"],
    [44, 4, 12, 50, 2, 9, 2, "ransom"],
    [44, 10, 34, 45, 2, 11, 2, "gospel"],
    [44, 17, 24, 19, 146, 6, 2, "creation"],
    [44, 20, 28, 60, 5, 2, 2, "worship"],
    [44, 24, 15, 66, 20, 13, 3, "hope"],

    [45, 1, 20, 19, 19, 1, 3, "creation"],
    [45, 3, 23, 48, 3, 22, 2, "ransom"],
    [45, 5, 12, 46, 15, 21, 3, "ransom"],
    [45, 6, 23, 49, 2, 8, 3, "ransom"],
    [45, 8, 17, 48, 4, 7, 2, "kingdom"],
    [45, 8, 21, 66, 21, 4, 3, "hope"],
    [45, 12, 1, 60, 2, 5, 2, "worship"],
    [45, 13, 1, 56, 3, 1, 2, "wisdom"],
    [45, 15, 4, 46, 10, 11, 2, "wisdom"],

    [46, 8, 6, 51, 1, 16, 2, "creation"],
    [46, 10, 13, 59, 1, 13, 2, "wisdom"],
    [46, 11, 26, 42, 22, 19, 2, "covenant"],
    [46, 13, 8, 62, 4, 8, 2, "wisdom"],
    [46, 15, 24, 19, 110, 1, 3, "kingdom"],
    [46, 15, 52, 52, 4, 16, 2, "hope"],

    [47, 1, 3, 59, 1, 2, 2, "hope"],
    [47, 3, 17, 48, 5, 1, 2, "covenant"],
    [47, 4, 6, 1, 1, 3, 2, "creation"],
    [47, 5, 17, 66, 21, 5, 2, "hope"],
    [47, 12, 9, 50, 4, 13, 2, "wisdom"],

    [48, 3, 13, 60, 2, 24, 2, "ransom"],
    [48, 5, 22, 49, 5, 9, 2, "wisdom"],
    [48, 6, 7, 47, 9, 6, 2, "wisdom"],

    [49, 1, 10, 51, 1, 20, 3, "kingdom"],
    [49, 4, 24, 51, 3, 10, 3, "worship"],
    [49, 6, 12, 53, 3, 3, 2, "judgment"],

    [50, 2, 9, 58, 1, 4, 2, "kingdom"],
    [50, 4, 6, 60, 5, 7, 3, "wisdom"],

    [51, 1, 15, 58, 1, 3, 3, "creation"],
    [51, 3, 13, 49, 4, 32, 2, "wisdom"],
    [51, 4, 10, 57, 1, 24, 2, "gospel"],

    [52, 4, 16, 43, 5, 28, 2, "hope"],
    [52, 5, 2, 61, 3, 10, 3, "judgment"],
    [53, 1, 7, 66, 19, 11, 2, "judgment"],
    [53, 2, 3, 54, 4, 1, 2, "judgment"],

    [54, 2, 5, 58, 9, 15, 2, "ransom"],
    [54, 3, 16, 56, 1, 5, 2, "worship"],
    [55, 3, 1, 61, 3, 3, 3, "judgment"],
    [55, 3, 16, 61, 1, 21, 3, "wisdom"],
    [56, 2, 11, 54, 2, 4, 2, "ransom"],
    [57, 1, 10, 51, 4, 9, 2, "gospel"],
    [57, 1, 16, 49, 6, 9, 2, "wisdom"],

    [58, 1, 13, 19, 110, 1, 2, "kingdom"],
    [58, 4, 12, 49, 6, 17, 2, "wisdom"],
    [58, 9, 28, 60, 3, 18, 2, "ransom"],
    [58, 11, 1, 45, 8, 24, 2, "hope"],
    [58, 12, 1, 59, 5, 10, 2, "hope"],

    [59, 1, 5, 20, 2, 6, 2, "wisdom"],
    [59, 2, 26, 48, 5, 6, 2, "covenant"],
    [60, 1, 19, 66, 5, 9, 2, "ransom"],
    [60, 2, 9, 66, 5, 10, 2, "kingdom"],
    [61, 2, 4, 65, 1, 6, 3, "judgment"],
    [61, 3, 13, 66, 21, 1, 3, "hope"],

    [62, 2, 2, 58, 2, 17, 2, "ransom"],
    [62, 4, 8, 43, 13, 35, 2, "wisdom"],
    [62, 5, 14, 59, 5, 16, 2, "wisdom"],
    [63, 1, 5, 43, 13, 34, 2, "worship"],
    [63, 1, 9, 62, 2, 23, 2, "worship"],
    [64, 1, 4, 52, 2, 19, 1, "gospel"],
    [64, 1, 11, 60, 3, 11, 2, "wisdom"],
    [65, 1, 9, 66, 12, 7, 2, "judgment"],
    [65, 1, 14, 1, 5, 24, 2, "judgment"],

    [66, 1, 5, 51, 1, 18, 2, "messiah"],
    [66, 4, 11, 1, 1, 1, 2, "creation"],
    [66, 7, 17, 23, 49, 10, 2, "hope"],
    [66, 11, 15, 27, 7, 14, 3, "kingdom"],
    [66, 12, 9, 1, 3, 15, 4, "judgment"],
    [66, 14, 1, 19, 2, 6, 2, "kingdom"],
    [66, 18, 4, 24, 51, 45, 3, "judgment"],
    [66, 19, 16, 54, 6, 15, 2, "kingdom"],
    [66, 20, 4, 27, 7, 22, 3, "kingdom"],
    [66, 21, 4, 23, 25, 8, 3, "hope"],
    [66, 22, 1, 26, 47, 1, 3, "hope"]
  ];

  let uiBound = false;
  let containerMounted = false;
  let wolCache = null;

  // État d'exploration du graphe
  const viewState = {
    level: "books", // "books" | "chapters" | "verses"
    layout: "constellation", // "constellation" | "ring"
    bookNum: 19,
    chapter: 83,
    verse: 0, // 0 = tous les versets du chapitre
    filterSection: "all", // "all" | "hebrew" | "greek" | "bridge"
    filterTheme: "all",
    search: "",
    selectedNodeId: null,
    hoveredNodeId: null,
    history: []
  };

  let currentModel = {
    nodes: [],
    edges: [],
    nodeMap: new Map(),
    maxDegree: 1,
    wolStatus: ""
  };

  let activeChapterParsed = null;
  let activeScanAbort = null;
  let scanState = { running: false, bookNum: 0, done: 0, total: 0 };

  // État Canvas 2D (pan / zoom / drag / animation)
  const cam = {
    x: 0,
    y: 0,
    zoom: 1,
    targetZoom: 1,
    dragging: false,
    movedDist: 0,
    dragStartX: 0,
    dragStartY: 0,
    camStartX: 0,
    camStartY: 0,
    pinchDist: 0,
    pinchZoom: 1
  };
  let animFrameId = 0;
  let canvasEl = null;
  let tooltipEl = null;
  let resizeObs = null;
  let isPanningNode = null;

  function lang() {
    return window.DFWolGetLang ? window.DFWolGetLang() : "fr";
  }

  function esc(str) {
    return window.DFWolSearch?.escapeHtml
      ? window.DFWolSearch.escapeHtml(str || "")
      : String(str || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
  }

  function loadWolCache() {
    if (wolCache) return wolCache;
    try {
      const raw = localStorage.getItem(WOL_GRAPH_CACHE_KEY);
      wolCache = raw ? JSON.parse(raw) : {};
      if (!wolCache || typeof wolCache !== "object") wolCache = {};
    } catch (_) {
      wolCache = {};
    }
    return wolCache;
  }

  function saveWolCache() {
    try {
      const cache = loadWolCache();
      const keys = Object.keys(cache);
      if (keys.length > MAX_CACHED_CHAPTERS) {
        keys.sort((a, b) => (cache[a]?.ts || 0) - (cache[b]?.ts || 0));
        keys.slice(0, keys.length - MAX_CACHED_CHAPTERS).forEach((k) => delete cache[k]);
      }
      localStorage.setItem(WOL_GRAPH_CACHE_KEY, JSON.stringify(cache));
    } catch (_) {}
  }

  function cacheKeyForChapter(bNum, ch) {
    return `${Number(bNum)}:${Number(ch)}`;
  }

  // Extrait tous les renvois bibliques réels d'un chapitre WOL déjà parsé par reader-engine.js
  function extractChapterLinksFromParsed(parsed) {
    if (!parsed || !parsed.bookNum || !parsed.chapter || !window.DFWolBible) return {};
    const bookNum = Number(parsed.bookNum);
    const chNum = Number(parsed.chapter);
    const curLang = parsed.lang || lang();
    const book = window.DFWolBible.getBookByNumber(bookNum);
    const bookPrefix = window.DFWolBible.getBookDisplayName(book, curLang);
    const byVerse = {};

    const studyMap = parsed.studyByVerse || {};
    Object.keys(studyMap).forEach((vKey) => {
      const vn = Number(vKey);
      const st = studyMap[vn];
      if (!st) return;

      const targets = [];
      const seenTgt = new Set();
      const pushParsedRefs = (refs, kind) => {
        (refs || []).forEach((r) => {
          const tB = Number(r.bookNum);
          const tC = Number(r.chapter) || 1;
          const tV = Number(r.verseStart || r.verses?.[0] || 1);
          if (!tB || (tB === bookNum && tC === chNum && tV === vn)) return;
          const k = `${tB}:${tC}:${tV}`;
          if (seenTgt.has(k)) return;
          seenTgt.add(k);
          targets.push([tB, tC, tV, kind, r.label || ""]);
        });
      };

      (st.crossRefs || []).forEach((rawStr) => {
        const str = String(rawStr || "").trim();
        if (!str) return;
        let refs = window.DFWolBible.parseScriptureReferences(str, curLang);
        if ((!refs || refs.length === 0) && /^\d{1,3}\s*:\s*\d{1,3}/.test(str)) {
          refs = window.DFWolBible.parseScriptureReferences(`${bookPrefix} ${str}`, curLang);
        }
        pushParsedRefs(refs, "marginal");
      });

      (st.studyNotes || []).forEach((noteStr) => {
        if (!noteStr || noteStr.length < 4) return;
        const refs = window.DFWolBible.parseScriptureReferences(noteStr, curLang);
        pushParsedRefs(refs.slice(0, 6), "note");
      });

      if (targets.length > 0) {
        byVerse[vn] = targets;
      }
    });

    const cache = loadWolCache();
    cache[cacheKeyForChapter(bookNum, chNum)] = {
      ts: Date.now(),
      verses: byVerse
    };
    saveWolCache();
    return byVerse;
  }

  function getCachedChapterLinks(bNum, ch) {
    const cache = loadWolCache();
    return cache[cacheKeyForChapter(bNum, ch)]?.verses || null;
  }

  function getGroupColor(group, themeMode) {
    const g = GROUP_META[group] || GROUP_META.historical;
    return themeMode === "dark" ? g.colorDark : g.colorLight;
  }

  function currentThemeMode() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function pushGraphHistory() {
    viewState.history.push({
      level: viewState.level,
      bookNum: viewState.bookNum,
      chapter: viewState.chapter,
      verse: viewState.verse,
      selectedNodeId: viewState.selectedNodeId
    });
    if (viewState.history.length > 30) viewState.history.shift();
  }

  // ==========================================================================
  // 1. Constructeur Modèle Niveau 1 : 66 Livres
  // ==========================================================================

  function buildBookGraphModel() {
    const books = window.DFWolBible?.BIBLE_BOOKS || [];
    const curLang = lang();
    const tMode = currentThemeMode();
    const edgeMap = new Map();
    const degreeWeighted = new Map();
    const neighborsMap = new Map();

    books.forEach((b) => {
      degreeWeighted.set(b.num, 0);
      neighborsMap.set(b.num, new Set());
    });

    const addEdge = (sb, sc, sv, db, dc, dv, w, theme, sourceTag) => {
      if (sb === db || !sb || !db) return;
      if (viewState.filterTheme !== "all" && theme !== viewState.filterTheme) return;

      const sBook = window.DFWolBible.getBookByNumber(sb);
      const dBook = window.DFWolBible.getBookByNumber(db);
      if (viewState.filterSection === "hebrew" && (sBook.section !== "hebrew" || dBook.section !== "hebrew")) return;
      if (viewState.filterSection === "greek" && (sBook.section !== "greek" || dBook.section !== "greek")) return;
      if (viewState.filterSection === "bridge" && sBook.section === dBook.section) return;

      const a = Math.min(sb, db);
      const b = Math.max(sb, db);
      const ek = `${a}-${b}`;
      let edge = edgeMap.get(ek);
      if (!edge) {
        edge = {
          id: ek,
          source: `b:${a}`,
          target: `b:${b}`,
          aBook: a,
          bBook: b,
          weight: 0,
          samples: [],
          themes: new Set(),
          liveCount: 0
        };
        edgeMap.set(ek, edge);
      }
      edge.weight += w;
      if (sourceTag === "wol") edge.liveCount += 1;
      if (theme) edge.themes.add(theme);
      if (edge.samples.length < 6) {
        const dup = edge.samples.some((s) => s.sc === sc && s.sv === sv && s.dc === dc && s.dv === dv);
        if (!dup) edge.samples.push({ sb, sc, sv, db, dc, dv, theme });
      }
      degreeWeighted.set(sb, (degreeWeighted.get(sb) || 0) + w);
      degreeWeighted.set(db, (degreeWeighted.get(db) || 0) + w);
      neighborsMap.get(sb)?.add(db);
      neighborsMap.get(db)?.add(sb);
    };

    CURATED_ANCHORS.forEach(([sb, sc, sv, db, dc, dv, w, th]) => {
      addEdge(sb, sc, sv, db, dc, dv, w, th, "curated");
    });

    // Enrichissement par tous les chapitres WOL déjà mis en cache localement
    const cache = loadWolCache();
    Object.entries(cache).forEach(([k, entry]) => {
      const [sbStr, scStr] = k.split(":");
      const sb = Number(sbStr);
      const sc = Number(scStr);
      if (!sb || !entry?.verses) return;
      Object.entries(entry.verses).forEach(([vStr, list]) => {
        const sv = Number(vStr);
        (list || []).forEach(([db, dc, dv]) => {
          addEdge(sb, sc, sv, db, dc, dv, 1, "covenant", "wol");
        });
      });
    });

    // Filtrage texte / section des nœuds
    const searchQ = normalizeText(viewState.search);
    const filteredBooks = books.filter((b) => {
      if (viewState.filterSection === "hebrew" && b.section !== "hebrew") return false;
      if (viewState.filterSection === "greek" && b.section !== "greek") return false;
      if (searchQ) {
        const fr = normalizeText(b.name);
        const en = normalizeText(b.nameEn);
        const ab = normalizeText(b.abbr);
        if (!fr.includes(searchQ) && !en.includes(searchQ) && !ab.includes(searchQ)) return false;
      }
      return true;
    });
    const visibleBookSet = new Set(filteredBooks.map((b) => b.num));

    const maxDeg = Math.max(1, ...filteredBooks.map((b) => degreeWeighted.get(b.num) || 0));
    const nodes = filteredBooks.map((b, idx) => {
      const deg = degreeWeighted.get(b.num) || 0;
      const ratio = deg / maxDeg;
      const r = 10 + Math.pow(ratio, 0.68) * 24;
      const labelShort = curLang === "en" ? b.abbrEn || b.abbr : b.abbr;
      const labelFull = window.DFWolBible.getBookDisplayName(b, curLang);
      return {
        id: `b:${b.num}`,
        kind: "book",
        bookNum: b.num,
        section: b.section,
        group: b.group,
        label: labelShort,
        fullLabel: labelFull,
        subLabel: `${b.chapters} ch.`,
        degree: deg,
        neighborCount: neighborsMap.get(b.num)?.size || 0,
        radius: r,
        color: getGroupColor(b.group, tMode),
        orderIdx: idx,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0
      };
    });

    const edges = Array.from(edgeMap.values()).filter((e) => visibleBookSet.has(e.aBook) && visibleBookSet.has(e.bBook));
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    layoutNodes(nodes, edges, "books");

    const cachedChCount = Object.keys(cache).length;
    return {
      nodes,
      edges,
      nodeMap,
      maxDegree: maxDeg,
      wolStatus:
        cachedChCount > 0
          ? curLang === "en"
            ? `${cachedChCount} WOL chapters cached`
            : `${cachedChCount} chapitres WOL indexés`
          : curLang === "en"
            ? "Canonical map · open any book/chapter for live WOL refs"
            : "Carte canonique · cliquez un livre pour explorer ses chapitres & versets"
    };
  }

  // ==========================================================================
  // 2. Constructeur Modèle Niveau 2 : Chapitres d'un Livre
  // ==========================================================================

  function buildChapterGraphModel(bookNum) {
    const bNum = Number(bookNum) || 1;
    const book = window.DFWolBible.getBookByNumber(bNum);
    const curLang = lang();
    const tMode = currentThemeMode();
    const bookName = window.DFWolBible.getBookDisplayName(book, curLang);
    const shortBook = curLang === "en" ? book.abbrEn || book.abbr : book.abbr;

    const chConnCount = new Map();
    for (let ch = 1; ch <= book.chapters; ch++) chConnCount.set(ch, 0);

    const edgeMap = new Map();
    const chDetails = new Map(); // ch -> Map(targetKey -> { bookNum, ch, count, samples })

    const addChapterTarget = (ch, dstBook, dstCh, dstV, srcV, w, tag) => {
      if (ch < 1 || ch > book.chapters) return;
      const ek = dstBook === bNum ? `c:${Math.min(ch, dstCh)}-${Math.max(ch, dstCh)}` : `c:${ch}->x:${dstBook}:${dstCh}`;
      const srcId = `c:${bNum}:${ch}`;
      const dstId = dstBook === bNum ? `c:${bNum}:${dstCh}` : `xb:${dstBook}`;
      if (srcId === dstId) return;

      const edgeKey = srcId < dstId ? `${srcId}|${dstId}` : `${dstId}|${srcId}`;
      let edge = edgeMap.get(edgeKey);
      if (!edge) {
        edge = {
          id: edgeKey,
          source: srcId,
          target: dstId,
          srcCh: ch,
          dstBook,
          dstCh,
          weight: 0,
          samples: [],
          liveCount: 0
        };
        edgeMap.set(edgeKey, edge);
      }
      edge.weight += w;
      if (tag === "wol") edge.liveCount += 1;
      if (edge.samples.length < 5) {
        edge.samples.push({ srcCh: ch, srcV, dstBook, dstCh, dstV });
      }

      chConnCount.set(ch, (chConnCount.get(ch) || 0) + w);
      if (dstBook === bNum && dstCh !== ch) {
        chConnCount.set(dstCh, (chConnCount.get(dstCh) || 0) + w);
      }

      if (!chDetails.has(ch)) chDetails.set(ch, new Map());
      const dm = chDetails.get(ch);
      const dk = `${dstBook}:${dstCh}`;
      const prev = dm.get(dk) || { bookNum: dstBook, chapter: dstCh, count: 0, samples: [] };
      prev.count += w;
      if (prev.samples.length < 4) prev.samples.push({ srcV, dstV });
      dm.set(dk, prev);
    };

    // Liens canoniques touchant ce livre
    CURATED_ANCHORS.forEach(([sb, sc, sv, db, dc, dv, w, th]) => {
      if (viewState.filterTheme !== "all" && th !== viewState.filterTheme) return;
      if (sb === bNum) addChapterTarget(sc, db, dc, dv, sv, w, "curated");
      if (db === bNum) addChapterTarget(dc, sb, sc, sv, dv, w, "curated");
    });

    // Liens réels WOL en cache pour ce livre (ou entrants depuis d'autres livres cachés!)
    const cache = loadWolCache();
    let cachedForBook = 0;
    Object.entries(cache).forEach(([k, entry]) => {
      const [sbStr, scStr] = k.split(":");
      const sb = Number(sbStr);
      const sc = Number(scStr);
      if (!entry?.verses) return;
      if (sb === bNum) cachedForBook++;
      Object.entries(entry.verses).forEach(([vStr, list]) => {
        const sv = Number(vStr);
        (list || []).forEach(([db, dc, dv]) => {
          if (sb === bNum) addChapterTarget(sc, db, dc, dv, sv, 1, "wol");
          else if (db === bNum) addChapterTarget(dc, sb, sc, sv, dv, 1, "wol");
        });
      });
    });

    // Nœuds chapitres du livre sélectionné
    const chNums = [];
    const searchQ = normalizeText(viewState.search);
    for (let ch = 1; ch <= book.chapters; ch++) {
      if (searchQ && !`${ch}`.includes(searchQ) && !normalizeText(bookName).includes(searchQ)) continue;
      chNums.push(ch);
    }

    const chVals = Array.from(chConnCount.values());
    const maxChDeg = Math.max(1, ...chVals);
    const nodes = chNums.map((ch) => {
      const deg = chConnCount.get(ch) || 0;
      const hasWol = Boolean(getCachedChapterLinks(bNum, ch));
      const baseR = book.chapters > 60 ? 7.5 : book.chapters > 25 ? 9.5 : 12;
      const spanR = book.chapters > 60 ? 15 : 21;
      const r = baseR + Math.pow(deg / maxChDeg, 0.65) * spanR;
      return {
        id: `c:${bNum}:${ch}`,
        kind: "chapter",
        bookNum: bNum,
        chapter: ch,
        group: book.group,
        label: `${shortBook} ${ch}`,
        fullLabel: `${bookName} ${ch}`,
        subLabel: hasWol ? `WOL · ${deg} liens` : `${deg} liens`,
        hasWol,
        degree: deg,
        radius: r,
        color: getGroupColor(book.group, tMode),
        orderIdx: ch,
        chDetails: chDetails.get(ch) || new Map(),
        x: 0,
        y: 0,
        vx: 0,
        vy: 0
      };
    });

    // Nœuds satellites pour les livres externes fortement connectés (top 18)
    const extDegree = new Map();
    const allEdges = Array.from(edgeMap.values());
    allEdges.forEach((e) => {
      if (e.target.startsWith("xb:")) {
        const eb = Number(e.target.slice(3));
        extDegree.set(eb, (extDegree.get(eb) || 0) + e.weight);
      }
    });
    const topExtBooks = Array.from(extDegree.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 18)
      .map(([eb]) => eb);
    const extSet = new Set(topExtBooks);
    const maxExtDeg = Math.max(1, ...topExtBooks.map((eb) => extDegree.get(eb) || 0));

    topExtBooks.forEach((eb, i) => {
      const bObj = window.DFWolBible.getBookByNumber(eb);
      const deg = extDegree.get(eb) || 0;
      const r = 11 + Math.pow(deg / maxExtDeg, 0.7) * 15;
      nodes.push({
        id: `xb:${eb}`,
        kind: "ext-book",
        bookNum: eb,
        group: bObj.group,
        label: curLang === "en" ? bObj.abbrEn || bObj.abbr : bObj.abbr,
        fullLabel: window.DFWolBible.getBookDisplayName(bObj, curLang),
        subLabel: `${deg} liens`,
        degree: deg,
        radius: r,
        color: getGroupColor(bObj.group, tMode),
        orderIdx: 1000 + i,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0
      });
    });

    const visibleIds = new Set(nodes.map((n) => n.id));
    const edges = allEdges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target) && (!e.target.startsWith("xb:") || extSet.has(Number(e.target.slice(3)))));
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    layoutNodes(nodes, edges, "chapters");

    return {
      nodes,
      edges,
      nodeMap,
      maxDegree: Math.max(maxChDeg, maxExtDeg),
      cachedForBook,
      totalChapters: book.chapters,
      wolStatus:
        curLang === "en"
          ? `${cachedForBook}/${book.chapters} chapters indexed via WOL`
          : `${cachedForBook} / ${book.chapters} chapitres analysés (WOL)`
    };
  }

  // ==========================================================================
  // 3. Constructeur Modèle Niveau 3 : Versets d'un Chapitre (WOL en Direct)
  // ==========================================================================

  async function buildVerseGraphModel(bookNum, chapter) {
    const bNum = Number(bookNum) || 1;
    const ch = Number(chapter) || 1;
    const curLang = lang();
    const tMode = currentThemeMode();
    const book = window.DFWolBible.getBookByNumber(bNum);
    const bookName = window.DFWolBible.getBookDisplayName(book, curLang);
    const shortBook = curLang === "en" ? book.abbrEn || book.abbr : book.abbr;

    let parsed = null;
    if (window.DFWolReader?.fetchBibleChapterParsed) {
      try {
        parsed = await window.DFWolReader.fetchBibleChapterParsed(bNum, ch, curLang);
      } catch (_) {}
    }
    activeChapterParsed = parsed;

    // Extraire les renvois réels du chapitre WOL
    let byVerse = parsed ? extractChapterLinksFromParsed(parsed) : getCachedChapterLinks(bNum, ch) || {};

    // Fusion avec les ancres canoniques pour ce chapitre
    const mergedByVerse = new Map();
    const addVTarget = (vn, db, dc, dv, kind, label) => {
      if (!vn) return;
      if (!mergedByVerse.has(vn)) mergedByVerse.set(vn, []);
      const arr = mergedByVerse.get(vn);
      if (!arr.some((x) => x.bookNum === db && x.chapter === dc && x.verse === dv)) {
        const bObj = window.DFWolBible.getBookByNumber(db);
        const bDisp = window.DFWolBible.getBookDisplayName(bObj, curLang);
        arr.push({
          bookNum: db,
          chapter: dc,
          verse: dv,
          kind,
          label: label || `${bDisp} ${dc}:${dv}`
        });
      }
    };

    Object.entries(byVerse || {}).forEach(([vKey, list]) => {
      const vn = Number(vKey);
      (list || []).forEach(([db, dc, dv, kind, label]) => addVTarget(vn, db, dc, dv, kind, label));
    });

    CURATED_ANCHORS.forEach(([sb, sc, sv, db, dc, dv]) => {
      if (sb === bNum && sc === ch) addVTarget(sv, db, dc, dv, "canon", null);
      if (db === bNum && dc === ch) addVTarget(dv, sb, sc, sv, "canon", null);
    });

    const verseObjs = parsed?.verses?.length
      ? parsed.verses
      : Array.from({ length: Math.max(12, ...Array.from(mergedByVerse.keys()), viewState.verse || 1) }, (_, idx) => ({
          verse: idx + 1,
          text: ""
        }));

    const focusVerse = Number(viewState.verse) || 0;
    const searchQ = normalizeText(viewState.search);
    const activeVerses = verseObjs.filter((v) => {
      if (focusVerse > 0 && v.verse !== focusVerse) return false;
      if (searchQ && !`${v.verse}`.includes(searchQ) && !normalizeText(v.text).includes(searchQ)) return false;
      return true;
    });

    const maxVDeg = Math.max(1, ...activeVerses.map((v) => (mergedByVerse.get(v.verse) || []).length));
    const nodes = [];
    const targetMap = new Map(); // "t:b:ch:v" -> node
    const edges = [];

    activeVerses.forEach((vObj) => {
      const refs = mergedByVerse.get(vObj.verse) || [];
      const deg = refs.length;
      const r = focusVerse > 0 ? 28 : 9 + Math.pow(deg / maxVDeg, 0.7) * 20;
      const vNodeId = `v:${bNum}:${ch}:${vObj.verse}`;
      nodes.push({
        id: vNodeId,
        kind: "verse",
        bookNum: bNum,
        chapter: ch,
        verse: vObj.verse,
        verseText: vObj.text || "",
        group: book.group,
        label: `v.${vObj.verse}`,
        fullLabel: `${bookName} ${ch}:${vObj.verse}`,
        subLabel: `${deg} renvoi${deg > 1 ? "s" : ""}`,
        degree: deg,
        refs,
        radius: r,
        color: getGroupColor(book.group, tMode),
        orderIdx: vObj.verse,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0
      });

      refs.forEach((ref) => {
        // Pour garder le graphe lisible quand tout le chapitre est affiché, on regroupe par chapitre cible si > 40 liens totaux, sauf si un seul verset est ciblé
        const groupByChapter = focusVerse === 0 && activeVerses.length > 10;
        const tid = groupByChapter
          ? ref.bookNum === bNum && ref.chapter === ch
            ? `v:${bNum}:${ch}:${ref.verse}`
            : `tc:${ref.bookNum}:${ref.chapter}`
          : `tv:${ref.bookNum}:${ref.chapter}:${ref.verse}`;

        if (tid === vNodeId) return;

        if (!targetMap.has(tid) && !tid.startsWith("v:")) {
          const tb = window.DFWolBible.getBookByNumber(ref.bookNum);
          const tbShort = curLang === "en" ? tb.abbrEn || tb.abbr : tb.abbr;
          const tbName = window.DFWolBible.getBookDisplayName(tb, curLang);
          targetMap.set(tid, {
            id: tid,
            kind: groupByChapter ? "target-chapter" : "target-verse",
            bookNum: ref.bookNum,
            chapter: ref.chapter,
            verse: ref.verse,
            group: tb.group,
            label: groupByChapter ? `${tbShort} ${ref.chapter}` : `${tbShort} ${ref.chapter}:${ref.verse}`,
            fullLabel: groupByChapter ? `${tbName} ${ref.chapter}` : `${tbName} ${ref.chapter}:${ref.verse}`,
            subLabel: "",
            degree: 0,
            sourceVerses: new Set(),
            targetVersesList: [],
            radius: 12,
            color: getGroupColor(tb.group, tMode),
            orderIdx: 1000 + ref.bookNum * 200 + ref.chapter,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0
          });
        }
        const tNode = targetMap.get(tid);
        if (tNode) {
          tNode.degree += 1;
          tNode.sourceVerses.add(vObj.verse);
          if (!tNode.targetVersesList.some((x) => x.verse === ref.verse && x.fromVerse === vObj.verse)) {
            tNode.targetVersesList.push({ verse: ref.verse, fromVerse: vObj.verse, kind: ref.kind, label: ref.label });
          }
        }

        const existingEdge = edges.find((e) => e.source === vNodeId && e.target === tid);
        if (existingEdge) {
          existingEdge.weight += 1;
        } else {
          edges.push({
            id: `${vNodeId}->${tid}`,
            source: vNodeId,
            target: tid,
            weight: 1,
            samples: [{ srcV: vObj.verse, dstBook: ref.bookNum, dstCh: ref.chapter, dstV: ref.verse, kind: ref.kind }]
          });
        }
      });
    });

    const sortedTargets = Array.from(targetMap.values()).sort((a, b) => b.degree - a.degree).slice(0, 36);
    const keepTargets = new Set(sortedTargets.map((t) => t.id));
    const maxTDeg = Math.max(1, ...sortedTargets.map((t) => t.degree));
    sortedTargets.forEach((tn) => {
      tn.radius = 10 + Math.pow(tn.degree / maxTDeg, 0.7) * 14;
      tn.subLabel = `${tn.degree} lien${tn.degree > 1 ? "s" : ""}`;
      nodes.push(tn);
    });

    const filteredEdges = edges.filter((e) => e.target.startsWith("v:") || keepTargets.has(e.target));
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    layoutNodes(nodes, filteredEdges, "verses");

    const totalLinks = Array.from(mergedByVerse.values()).reduce((s, a) => s + a.length, 0);
    return {
      nodes,
      edges: filteredEdges,
      nodeMap,
      maxDegree: Math.max(maxVDeg, maxTDeg),
      parsed,
      mergedByVerse,
      wolStatus:
        parsed
          ? curLang === "en"
            ? `WOL Live · ${verseObjs.length} verses · ${totalLinks} cross-references`
            : `WOL Direct · ${verseObjs.length} versets · ${totalLinks} renvois`
          : `${verseObjs.length} versets · ${totalLinks} renvois`
    };
  }

  // ==========================================================================
  // 4. Algorithmes de Placement (Constellation Force + Anneau Canonique)
  // ==========================================================================

  function layoutNodes(nodes, edges, level) {
    if (!nodes.length) return;
    const isRing = viewState.layout === "ring";

    if (isRing) {
      if (level === "books") {
        const R = 330;
        nodes.forEach((n, i) => {
          const angle = -Math.PI / 2 + (i / nodes.length) * Math.PI * 2;
          n.x = Math.cos(angle) * R;
          n.y = Math.sin(angle) * R;
          n.ringAngle = angle;
        });
      } else {
        const primary = nodes.filter((n) => n.kind === "chapter" || n.kind === "verse");
        const secondary = nodes.filter((n) => n.kind !== "chapter" && n.kind !== "verse");
        const rIn = primary.length === 1 ? 0 : Math.max(130, Math.min(250, primary.length * 7));
        primary.forEach((n, i) => {
          const angle = -Math.PI / 2 + (i / Math.max(1, primary.length)) * Math.PI * 2;
          n.x = primary.length === 1 ? 0 : Math.cos(angle) * rIn;
          n.y = primary.length === 1 ? 0 : Math.sin(angle) * rIn;
          n.ringAngle = angle;
        });
        const rOut = primary.length === 1 ? 240 : rIn + 155;
        secondary.forEach((n, i) => {
          const angle = -Math.PI / 2 + (i / Math.max(1, secondary.length)) * Math.PI * 2;
          n.x = Math.cos(angle) * rOut;
          n.y = Math.sin(angle) * rOut;
          n.ringAngle = angle;
        });
      }
      return;
    }

    // Mode Constellation : placement initial par grappe canonique + simulation de force rapide
    if (level === "books") {
      const groupCenters = {
        pentateuch: [-210, -140],
        historical: [-230, 50],
        poetic: [-90, -170],
        prophets: [-90, 140],
        gospels: [120, -120],
        acts: [170, 0],
        letters: [230, 120],
        revelation: [120, 210]
      };
      const maxD = Math.max(1, ...nodes.map((n) => n.degree));
      nodes.forEach((n, idx) => {
        const c = groupCenters[n.group] || [0, 0];
        const pull = 1 - Math.min(0.65, (n.degree / maxD) * 0.65);
        const ang = (idx * 2.39996) % (Math.PI * 2);
        const spread = 55 + (idx % 5) * 18;
        n.x = c[0] * pull + Math.cos(ang) * spread;
        n.y = c[1] * pull + Math.sin(ang) * spread;
      });
    } else {
      const primary = nodes.filter((n) => n.kind === "chapter" || n.kind === "verse");
      const secondary = nodes.filter((n) => n.kind !== "chapter" && n.kind !== "verse");
      const innerR = primary.length === 1 ? 0 : Math.min(200, Math.max(105, primary.length * 4.5));
      primary.forEach((n, i) => {
        const a = -Math.PI / 2 + (i / Math.max(1, primary.length)) * Math.PI * 2;
        n.x = primary.length === 1 ? 0 : Math.cos(a) * innerR;
        n.y = primary.length === 1 ? 0 : Math.sin(a) * innerR;
      });
      const outerR = innerR + 170;
      secondary.forEach((n, i) => {
        const a = -Math.PI / 2 + (i / Math.max(1, secondary.length)) * Math.PI * 2;
        n.x = Math.cos(a) * outerR;
        n.y = Math.sin(a) * outerR;
      });
    }

    // Relaxation force-directed (sans jitter CPU après convergence)
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const iterations = nodes.length > 90 ? 55 : 95;
    for (let step = 0; step < iterations; step++) {
      const alpha = 0.28 * (1 - step / iterations);
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        let fx = -a.x * 0.015;
        let fy = -a.y * 0.015;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let distSq = dx * dx + dy * dy;
          if (distSq < 1) {
            dx = (i % 2 ? 1 : -1) * 1.5;
            dy = (j % 2 ? -1 : 1) * 1.5;
            distSq = dx * dx + dy * dy;
          }
          const minDist = a.radius + b.radius + (level === "books" ? 26 : 18);
          const dist = Math.sqrt(distSq);
          const rep = (2400 + (a.radius + b.radius) * 45) / distSq;
          const overlapPush = dist < minDist ? (minDist - dist) * 0.45 : 0;
          const push = (rep * alpha + overlapPush) / dist;
          fx += dx * push;
          fy += dy * push;
          b.vx -= dx * push;
          b.vy -= dy * push;
        }
        a.vx += fx;
        a.vy += fy;
      }

      edges.forEach((e) => {
        const s = nodeById.get(e.source);
        const t = nodeById.get(e.target);
        if (!s || !t) return;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        const targetDist = level === "books" ? Math.max(120, 260 - Math.min(120, e.weight * 8)) : 165;
        const f = ((dist - targetDist) / dist) * 0.055 * alpha * Math.min(3, 1 + e.weight * 0.15);
        s.vx += dx * f;
        s.vy += dy * f;
        t.vx -= dx * f;
        t.vy -= dy * f;
      });

      nodes.forEach((n) => {
        n.vx *= 0.6;
        n.vy *= 0.6;
        n.x += Math.max(-28, Math.min(28, n.vx));
        n.y += Math.max(-28, Math.min(28, n.vy));
      });
    }
  }

  // ==========================================================================
  // 5. Rendu Canvas 2D Haute Précision + Interactions
  // ==========================================================================

  function fitCameraToModel() {
    if (!canvasEl || !currentModel.nodes.length) {
      cam.x = 0;
      cam.y = 0;
      cam.zoom = 1;
      cam.targetZoom = 1;
      return;
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    currentModel.nodes.forEach((n) => {
      minX = Math.min(minX, n.x - n.radius - 28);
      maxX = Math.max(maxX, n.x + n.radius + 28);
      minY = Math.min(minY, n.y - n.radius - 24);
      maxY = Math.max(maxY, n.y + n.radius + 24);
    });
    const rect = canvasEl.getBoundingClientRect();
    const w = Math.max(260, rect.width || 600);
    const h = Math.max(240, rect.height || 460);
    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(120, maxY - minY);
    // Réserve 48 px en haut (HUD) et 56 px en bas (légende) pour éviter tout chevauchement
    const usableW = Math.max(160, w - 36);
    const usableH = Math.max(150, h - 98);
    const fitZoom = Math.max(0.3, Math.min(1.45, Math.min(usableW / spanX, usableH / spanY)));
    cam.x = (minX + maxX) / 2;
    cam.y = (minY + maxY) / 2 + 6 / fitZoom;
    cam.zoom = fitZoom;
    cam.targetZoom = fitZoom;
  }

  function screenToWorld(sx, sy) {
    if (!canvasEl) return { x: 0, y: 0 };
    const rect = canvasEl.getBoundingClientRect();
    return {
      x: (sx - rect.width / 2) / cam.zoom + cam.x,
      y: (sy - rect.height / 2) / cam.zoom + cam.y
    };
  }

  function hitTestNode(clientX, clientY) {
    if (!canvasEl) return null;
    const rect = canvasEl.getBoundingClientRect();
    const pt = screenToWorld(clientX - rect.left, clientY - rect.top);
    const pad = window.matchMedia?.("(pointer: coarse)")?.matches ? 10 / cam.zoom : 5 / cam.zoom;
    for (let i = currentModel.nodes.length - 1; i >= 0; i--) {
      const n = currentModel.nodes[i];
      const dx = pt.x - n.x;
      const dy = pt.y - n.y;
      const hitR = n.radius + pad;
      if (dx * dx + dy * dy <= hitR * hitR) return n;
    }
    return null;
  }

  function requestDraw() {
    if (animFrameId) return;
    animFrameId = requestAnimationFrame(() => {
      animFrameId = 0;
      drawCanvas();
    });
  }

  function drawCanvas() {
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width));
    const h = Math.max(200, Math.round(rect.height));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    if (canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
      canvasEl.width = Math.round(w * dpr);
      canvasEl.height = Math.round(h * dpr);
    }

    const ctx = canvasEl.getContext("2d");
    if (!ctx) return;

    if (Math.abs(cam.zoom - cam.targetZoom) > 0.002) {
      cam.zoom += (cam.targetZoom - cam.zoom) * 0.25;
      requestDraw();
    } else {
      cam.zoom = cam.targetZoom;
    }

    const dark = currentThemeMode() === "dark";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Arrière-plan subtil radial
    const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.72);
    if (dark) {
      bgGrad.addColorStop(0, "rgba(74, 109, 167, 0.14)");
      bgGrad.addColorStop(1, "rgba(15, 20, 32, 0.04)");
    } else {
      bgGrad.addColorStop(0, "rgba(74, 109, 167, 0.08)");
      bgGrad.addColorStop(1, "rgba(248, 250, 252, 0.02)");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    const activeId = viewState.selectedNodeId || viewState.hoveredNodeId;
    const connectedIds = new Set();
    if (activeId) {
      connectedIds.add(activeId);
      currentModel.edges.forEach((e) => {
        if (e.source === activeId) connectedIds.add(e.target);
        if (e.target === activeId) connectedIds.add(e.source);
      });
    }

    const maxW = Math.max(1, ...currentModel.edges.map((e) => e.weight || 1));

    // Dessin des arêtes (courbes douces)
    currentModel.edges.forEach((e) => {
      const s = currentModel.nodeMap.get(e.source);
      const t = currentModel.nodeMap.get(e.target);
      if (!s || !t) return;

      const isFocus = !activeId || e.source === activeId || e.target === activeId;
      const baseAlpha = activeId ? (isFocus ? 0.84 : 0.06) : viewState.layout === "ring" ? 0.28 : 0.24;
      const lineW = (isFocus && activeId ? 1.5 : 0.85) + (e.weight / maxW) * (isFocus && activeId ? 4.2 : 2.6);

      ctx.beginPath();
      if (viewState.layout === "ring") {
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(0, 0, t.x, t.y);
      } else {
        const mx = (s.x + t.x) / 2;
        const my = (s.y + t.y) / 2;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const curveOffset = 0.12;
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(mx - dy * curveOffset, my + dx * curveOffset, t.x, t.y);
      }

      if (isFocus && activeId) {
        const grad = ctx.createLinearGradient(s.x, s.y, t.x, t.y);
        grad.addColorStop(0, s.color);
        grad.addColorStop(1, t.color);
        ctx.strokeStyle = grad;
        ctx.globalAlpha = baseAlpha;
      } else {
        ctx.strokeStyle = dark ? "#93a8c8" : "#64748b";
        ctx.globalAlpha = baseAlpha;
      }
      ctx.lineWidth = lineW / Math.sqrt(Math.max(0.5, cam.zoom));
      ctx.stroke();
    });

    // Dessin des nœuds (triés par rayon croissant pour mettre les gros hubs devant proprement)
    const drawOrder = [...currentModel.nodes].sort((a, b) => a.radius - b.radius);
    drawOrder.forEach((n) => {
      const isSelected = n.id === viewState.selectedNodeId;
      const isHovered = n.id === viewState.hoveredNodeId;
      const isNeighbor = !activeId || connectedIds.has(n.id);

      ctx.globalAlpha = isNeighbor ? 1 : 0.22;

      // Halo lumineux pour le nœud actif / survolé
      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + 7, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.globalAlpha = isSelected ? 0.28 : 0.18;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.fillStyle = n.color;
      ctx.fill();

      ctx.lineWidth = (isSelected ? 3 : 1.5) / Math.sqrt(Math.max(0.5, cam.zoom));
      ctx.strokeStyle = isSelected ? (dark ? "#ffffff" : "#0f172a") : dark ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.88)";
      ctx.stroke();

      // Anneau discret vert si chapitre scanné en direct via WOL
      if (n.kind === "chapter" && n.hasWol) {
        ctx.beginPath();
        ctx.arc(n.x + n.radius * 0.68, n.y - n.radius * 0.68, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = "#10b981";
        ctx.fill();
      }

      // Étiquette du nœud
      const showLabel =
        isSelected ||
        isHovered ||
        (activeId && connectedIds.has(n.id)) ||
        n.radius >= 15 ||
        cam.zoom >= 0.92 ||
        currentModel.nodes.length <= 42;

      if (showLabel) {
        let fontSize = Math.max(9.5, Math.min(13.5, (n.radius >= 20 ? 12 : 10.5) / Math.max(0.7, Math.min(1.25, cam.zoom * 0.95))));
        ctx.font = `700 ${fontSize.toFixed(1)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const labelWidth = ctx.measureText(n.label).width;
        const fitsInside = n.radius >= 19 && labelWidth <= n.radius * 1.62;
        if (fitsInside) {
          ctx.fillStyle = "#ffffff";
          ctx.fillText(n.label, n.x, n.y - 2.5);
          ctx.font = `600 ${(fontSize * 0.78).toFixed(1)}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.fillText(String(n.degree), n.x, n.y + fontSize * 0.85);
        } else {
          if (n.radius >= 14 && labelWidth > n.radius * 2.4 && fontSize > 9.5) {
            fontSize = Math.max(9, fontSize * 0.9);
            ctx.font = `700 ${fontSize.toFixed(1)}px system-ui, -apple-system, sans-serif`;
          }
          const ly = n.y + n.radius + 9;
          ctx.fillStyle = dark ? "#e2e8f0" : "#1e293b";
          ctx.strokeStyle = dark ? "rgba(15, 20, 32, 0.88)" : "rgba(255, 255, 255, 0.94)";
          ctx.lineWidth = 3;
          ctx.lineJoin = "round";
          ctx.strokeText(n.label, n.x, ly);
          ctx.fillText(n.label, n.x, ly);
        }
      }
    });

    ctx.restore();
  }

  // ==========================================================================
  // 6. Scanner Batch WOL (Chapitres d'un livre en arrière-plan)
  // ==========================================================================

  async function scanBookChaptersWol(bookNum) {
    const bNum = Number(bookNum);
    if (!bNum || !window.DFWolReader?.fetchBibleChapterParsed) return;
    const book = window.DFWolBible.getBookByNumber(bNum);
    const curLang = lang();

    if (scanState.running && activeScanAbort) {
      activeScanAbort.aborted = true;
      scanState.running = false;
      renderGraphInspector();
      return;
    }

    const token = { aborted: false };
    activeScanAbort = token;
    scanState = { running: true, bookNum: bNum, done: 0, total: book.chapters };
    renderGraphHeaderAndControls();

    const chaptersToFetch = [];
    for (let ch = 1; ch <= book.chapters; ch++) {
      if (getCachedChapterLinks(bNum, ch)) {
        scanState.done++;
      } else {
        chaptersToFetch.push(ch);
      }
    }

    const concurrency = 3;
    let idx = 0;
    const workers = Array.from({ length: Math.min(concurrency, chaptersToFetch.length) }, async () => {
      while (idx < chaptersToFetch.length && !token.aborted) {
        const ch = chaptersToFetch[idx++];
        try {
          const p = await window.DFWolReader.fetchBibleChapterParsed(bNum, ch, curLang);
          extractChapterLinksFromParsed(p);
        } catch (_) {}
        scanState.done++;
        if (viewState.level === "chapters" && viewState.bookNum === bNum && (scanState.done % 3 === 0 || scanState.done === scanState.total)) {
          await reloadModel({ keepCamera: true });
        } else {
          updateScanButtonLabel();
        }
      }
    });

    await Promise.all(workers);
    if (!token.aborted) {
      scanState.running = false;
      await reloadModel({ keepCamera: true });
    }
  }

  function updateScanButtonLabel() {
    const btn = document.getElementById("bg-btn-scan-wol");
    if (!btn) return;
    if (scanState.running) {
      btn.textContent = `⏸ ${scanState.done}/${scanState.total}`;
    } else if (viewState.level === "chapters") {
      btn.textContent = `⚡ Scanner (${currentModel.cachedForBook || 0}/${currentModel.totalChapters || 0})`;
    }
  }

  // ==========================================================================
  // 7. Transitions de Profondeur (Livre -> Chapitres -> Versets)
  // ==========================================================================

  async function drillToBooks(opts = {}) {
    if (!opts.skipHistory && viewState.level !== "books") pushGraphHistory();
    viewState.level = "books";
    viewState.verse = 0;
    viewState.selectedNodeId = opts.selectBook ? `b:${opts.selectBook}` : viewState.selectedNodeId;
    await reloadModel({ keepCamera: false });
  }

  async function drillToBookChapters(bookNum, opts = {}) {
    const bNum = Number(bookNum) || 1;
    if (!opts.skipHistory) pushGraphHistory();
    viewState.level = "chapters";
    viewState.bookNum = bNum;
    viewState.verse = 0;
    viewState.selectedNodeId = opts.selectChapter ? `c:${bNum}:${opts.selectChapter}` : null;
    await reloadModel({ keepCamera: false });

    // Pour les livres courts non encore scannés, précharger les premiers chapitres ou tout le livre doucement
    const book = window.DFWolBible.getBookByNumber(bNum);
    if (book && book.chapters <= 6 && (currentModel.cachedForBook || 0) < book.chapters && !scanState.running && !opts.skipAutoScan) {
      scanBookChaptersWol(bNum);
    }
  }

  async function drillToChapterVerses(bookNum, chapter, verse = 0, opts = {}) {
    const bNum = Number(bookNum) || 1;
    const ch = Number(chapter) || 1;
    if (!opts.skipHistory) pushGraphHistory();
    viewState.level = "verses";
    viewState.bookNum = bNum;
    viewState.chapter = ch;
    viewState.verse = Number(verse) || 0;
    viewState.selectedNodeId = verse ? `v:${bNum}:${ch}:${verse}` : null;
    await reloadModel({ keepCamera: false });
  }

  async function reloadModel(opts = {}) {
    const statusEl = document.getElementById("bg-canvas-status");
    if (viewState.level === "verses" && statusEl) {
      statusEl.textContent = lang() === "en" ? "Loading live WOL cross-references..." : "Chargement des renvois WOL en direct…";
    }

    if (viewState.level === "books") {
      currentModel = buildBookGraphModel();
      if (!viewState.selectedNodeId && currentModel.nodes.length) {
        const topHub = [...currentModel.nodes].sort((a, b) => b.degree - a.degree)[0];
        viewState.selectedNodeId = topHub?.id || null;
      }
    } else if (viewState.level === "chapters") {
      currentModel = buildChapterGraphModel(viewState.bookNum);
      if (!viewState.selectedNodeId || !currentModel.nodeMap.has(viewState.selectedNodeId)) {
        const topCh = [...currentModel.nodes].filter((n) => n.kind === "chapter").sort((a, b) => b.degree - a.degree)[0];
        viewState.selectedNodeId = topCh?.id || null;
      }
    } else {
      currentModel = await buildVerseGraphModel(viewState.bookNum, viewState.chapter);
      if (!viewState.selectedNodeId || !currentModel.nodeMap.has(viewState.selectedNodeId)) {
        const topV = [...currentModel.nodes].filter((n) => n.kind === "verse").sort((a, b) => b.degree - a.degree)[0];
        viewState.selectedNodeId = topV?.id || null;
      }
    }

    if (!opts.keepCamera) fitCameraToModel();
    renderGraphHeaderAndControls();
    renderGraphInspector();
    requestDraw();
  }

  // ==========================================================================
  // 8. Rendu UI Contrôles & Inspecteur de Détail Synchronisé
  // ==========================================================================

  function ensureShellHtml() {
    const host = document.getElementById("bible-view-graph");
    if (!host || containerMounted) return;
    containerMounted = true;

    host.innerHTML = `
      <div class="bible-graph-shell">
        <div class="bible-graph-toolbar">
          <div class="bible-graph-breadcrumb" id="bg-breadcrumb"></div>
          <div class="bible-graph-controls-row">
            <select id="bg-book-select" class="select-input bg-select-sm" aria-label="Filtrer par livre"></select>
            <select id="bg-chapter-select" class="select-input bg-select-sm hidden" aria-label="Chapitre"></select>
            <input type="search" id="bg-search-input" class="text-input bg-search-sm" placeholder="Filtrer nœud ou thème…" aria-label="Filtrer le graphe" />
            <div class="btn-group bg-layout-group">
              <button type="button" class="pill-btn pill-xs active" data-bg-layout="constellation" title="Réseau par clusters">🕸️ Constellation</button>
              <button type="button" class="pill-btn pill-xs" data-bg-layout="ring" title="Anneau canonique avec arcs">⭕ Anneau</button>
              <button type="button" id="bg-btn-scan-wol" class="btn-secondary btn-xs hidden" title="Télécharger et indexer les renvois WOL des chapitres">⚡ Scanner WOL</button>
            </div>
          </div>
          <div class="bible-graph-filters" id="bg-filter-pills"></div>
        </div>

        <div class="bible-graph-split">
          <div class="bible-graph-stage" id="bg-canvas-stage">
            <canvas id="bg-canvas" aria-label="Graphe des connexions bibliques"></canvas>
            <div class="bg-hud-top-left" id="bg-canvas-status">—</div>
            <div class="bg-hud-top-right">
              <button type="button" id="bg-zoom-in" class="bg-hud-btn" title="Zoomer" aria-label="Zoomer">+</button>
              <button type="button" id="bg-zoom-out" class="bg-hud-btn" title="Dézoomer" aria-label="Dézoomer">−</button>
              <button type="button" id="bg-zoom-fit" class="bg-hud-btn" title="Recentrer le graphe" aria-label="Recentrer">⟲</button>
            </div>
            <div class="bg-legend-bar" id="bg-legend-bar"></div>
            <div class="bg-canvas-tooltip hidden" id="bg-tooltip"></div>
          </div>

          <aside class="bible-graph-inspector" id="bg-inspector" aria-live="polite"></aside>
        </div>
      </div>
    `;

    canvasEl = document.getElementById("bg-canvas");
    tooltipEl = document.getElementById("bg-tooltip");
    bindShellEvents();
  }

  function bindShellEvents() {
    if (uiBound) return;
    uiBound = true;

    const bookSel = document.getElementById("bg-book-select");
    const chSel = document.getElementById("bg-chapter-select");
    const searchInp = document.getElementById("bg-search-input");

    bookSel?.addEventListener("change", (e) => {
      const val = e.target.value;
      if (val === "all") drillToBooks();
      else drillToBookChapters(Number(val));
    });

    chSel?.addEventListener("change", (e) => {
      const val = e.target.value;
      if (val === "all") drillToBookChapters(viewState.bookNum);
      else drillToChapterVerses(viewState.bookNum, Number(val), 0);
    });

    searchInp?.addEventListener("input", (e) => {
      viewState.search = e.target.value || "";
      reloadModel({ keepCamera: false });
    });

    document.querySelectorAll("[data-bg-layout]").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewState.layout = btn.getAttribute("data-bg-layout");
        document.querySelectorAll("[data-bg-layout]").forEach((b) => b.classList.toggle("active", b === btn));
        layoutNodes(currentModel.nodes, currentModel.edges, viewState.level);
        fitCameraToModel();
        requestDraw();
      });
    });

    document.getElementById("bg-btn-scan-wol")?.addEventListener("click", () => {
      scanBookChaptersWol(viewState.bookNum);
    });

    document.getElementById("bg-zoom-in")?.addEventListener("click", () => {
      cam.targetZoom = Math.min(3.5, cam.targetZoom * 1.25);
      requestDraw();
    });
    document.getElementById("bg-zoom-out")?.addEventListener("click", () => {
      cam.targetZoom = Math.max(0.25, cam.targetZoom * 0.8);
      requestDraw();
    });
    document.getElementById("bg-zoom-fit")?.addEventListener("click", () => {
      fitCameraToModel();
      requestDraw();
    });

    // Interactions souris / roue / tactile sur le Canvas
    if (canvasEl) {
      canvasEl.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.14 : 0.88;
          cam.targetZoom = Math.max(0.25, Math.min(3.8, cam.targetZoom * factor));
          requestDraw();
        },
        { passive: false }
      );

      canvasEl.addEventListener("mousedown", (e) => {
        cam.dragging = true;
        cam.movedDist = 0;
        cam.dragStartX = e.clientX;
        cam.dragStartY = e.clientY;
        cam.camStartX = cam.x;
        cam.camStartY = cam.y;
        isPanningNode = null;
      });

      window.addEventListener("mousemove", (e) => {
        if (cam.dragging) {
          const dx = e.clientX - cam.dragStartX;
          const dy = e.clientY - cam.dragStartY;
          cam.movedDist = Math.hypot(dx, dy);
          cam.x = cam.camStartX - dx / cam.zoom;
          cam.y = cam.camStartY - dy / cam.zoom;
          requestDraw();
          return;
        }
        if (e.target === canvasEl) {
          const hit = hitTestNode(e.clientX, e.clientY);
          const nextId = hit ? hit.id : null;
          if (viewState.hoveredNodeId !== nextId) {
            viewState.hoveredNodeId = nextId;
            canvasEl.style.cursor = hit ? "pointer" : "grab";
            updateTooltip(hit, e.clientX, e.clientY);
            requestDraw();
          } else if (hit) {
            updateTooltip(hit, e.clientX, e.clientY);
          }
        } else if (viewState.hoveredNodeId) {
          viewState.hoveredNodeId = null;
          updateTooltip(null);
          requestDraw();
        }
      });

      window.addEventListener("mouseup", (e) => {
        if (!cam.dragging) return;
        cam.dragging = false;
        if (cam.movedDist < 6 && e.target === canvasEl) {
          const hit = hitTestNode(e.clientX, e.clientY);
          if (hit) handleNodeActivation(hit, e.detail >= 2);
        }
      });

      canvasEl.addEventListener("dblclick", (e) => {
        const hit = hitTestNode(e.clientX, e.clientY);
        if (hit) handleNodeActivation(hit, true);
      });

      // Touch pan + tap + pinch zoom
      canvasEl.addEventListener(
        "touchstart",
        (e) => {
          if (e.touches.length === 1) {
            const t = e.touches[0];
            cam.dragging = true;
            cam.movedDist = 0;
            cam.dragStartX = t.clientX;
            cam.dragStartY = t.clientY;
            cam.camStartX = cam.x;
            cam.camStartY = cam.y;
            cam.pinchDist = 0;
          } else if (e.touches.length === 2) {
            cam.dragging = false;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            cam.pinchDist = Math.hypot(dx, dy);
            cam.pinchZoom = cam.targetZoom;
          }
        },
        { passive: true }
      );

      canvasEl.addEventListener(
        "touchmove",
        (e) => {
          if (e.touches.length === 1 && cam.dragging) {
            const t = e.touches[0];
            const dx = t.clientX - cam.dragStartX;
            const dy = t.clientY - cam.dragStartY;
            cam.movedDist = Math.max(cam.movedDist, Math.hypot(dx, dy));
            if (cam.movedDist > 4) e.preventDefault();
            cam.x = cam.camStartX - dx / cam.zoom;
            cam.y = cam.camStartY - dy / cam.zoom;
            requestDraw();
          } else if (e.touches.length === 2 && cam.pinchDist > 0) {
            e.preventDefault();
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            cam.targetZoom = Math.max(0.25, Math.min(3.8, cam.pinchZoom * (dist / cam.pinchDist)));
            cam.zoom = cam.targetZoom;
            requestDraw();
          }
        },
        { passive: false }
      );

      canvasEl.addEventListener("touchend", (e) => {
        if (cam.dragging && cam.movedDist < 10 && e.changedTouches?.length === 1) {
          const t = e.changedTouches[0];
          const hit = hitTestNode(t.clientX, t.clientY);
          if (hit) handleNodeActivation(hit, false);
        }
        if (e.touches.length === 0) {
          cam.dragging = false;
          cam.pinchDist = 0;
        }
      });

      if (typeof ResizeObserver === "function") {
        resizeObs = new ResizeObserver(() => requestDraw());
        resizeObs.observe(canvasEl.parentElement);
      }
    }
  }

  function updateTooltip(node, clientX, clientY) {
    if (!tooltipEl || !canvasEl) return;
    if (!node) {
      tooltipEl.classList.add("hidden");
      return;
    }
    const r = canvasEl.getBoundingClientRect();
    const curLang = lang();
    const connWord = curLang === "en" ? "connections" : "connexions";
    tooltipEl.innerHTML = `<strong>${esc(node.fullLabel)}</strong><span>${node.degree} ${connWord}</span>`;
    tooltipEl.classList.remove("hidden");
    const tx = Math.max(10, Math.min(r.width - 170, clientX - r.left + 12));
    const ty = Math.max(10, Math.min(r.height - 54, clientY - r.top - 42));
    tooltipEl.style.left = `${tx}px`;
    tooltipEl.style.top = `${ty}px`;
  }

  function handleNodeActivation(node, doubleClick = false) {
    if (!node) return;
    const sameNode = viewState.selectedNodeId === node.id;
    viewState.selectedNodeId = node.id;

    if (doubleClick || sameNode) {
      if (node.kind === "book" || node.kind === "ext-book") {
        drillToBookChapters(node.bookNum);
        return;
      }
      if (node.kind === "chapter") {
        drillToChapterVerses(node.bookNum, node.chapter, 0);
        return;
      }
      if (node.kind === "target-chapter" || node.kind === "target-verse") {
        drillToChapterVerses(node.bookNum, node.chapter, node.verse || 0);
        return;
      }
    }

    renderGraphInspector();
    requestDraw();
  }

  function renderGraphHeaderAndControls() {
    const curLang = lang();
    const isEn = curLang === "en";
    const bc = document.getElementById("bg-breadcrumb");
    const book = window.DFWolBible.getBookByNumber(viewState.bookNum);
    const bName = window.DFWolBible.getBookDisplayName(book, curLang);

    if (bc) {
      const parts = [
        `<button type="button" class="bg-bc-btn ${viewState.level === "books" ? "is-current" : ""}" data-bg-bc="books">🌐 ${isEn ? "All 66 Books" : "66 Livres"}</button>`
      ];
      if (viewState.level === "chapters" || viewState.level === "verses") {
        parts.push(`<span class="bg-bc-sep">›</span>`);
        parts.push(`<button type="button" class="bg-bc-btn ${viewState.level === "chapters" ? "is-current" : ""}" data-bg-bc="chapters">📘 ${esc(bName)}</button>`);
      }
      if (viewState.level === "verses") {
        parts.push(`<span class="bg-bc-sep">›</span>`);
        parts.push(`<button type="button" class="bg-bc-btn is-current" data-bg-bc="verses">${isEn ? "Chapter" : "Chapitre"} ${viewState.chapter}${viewState.verse ? `:${viewState.verse}` : ""}</button>`);
      }
      bc.innerHTML = parts.join("");
      bc.querySelectorAll("[data-bg-bc]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const lvl = btn.getAttribute("data-bg-bc");
          if (lvl === "books") drillToBooks();
          else if (lvl === "chapters") drillToBookChapters(viewState.bookNum);
          else if (lvl === "verses" && viewState.verse > 0) drillToChapterVerses(viewState.bookNum, viewState.chapter, 0);
        });
      });
    }

    const bookSel = document.getElementById("bg-book-select");
    if (bookSel) {
      const opts = [
        `<option value="all">${isEn ? "🌐 All 66 Books" : "🌐 Tous les 66 livres"}</option>`,
        ...window.DFWolBible.BIBLE_BOOKS.map((b) => `<option value="${b.num}">${b.num}. ${esc(window.DFWolBible.getBookDisplayName(b, curLang))}</option>`)
      ];
      bookSel.innerHTML = opts.join("");
      bookSel.value = viewState.level === "books" ? "all" : String(viewState.bookNum);
    }

    const chSel = document.getElementById("bg-chapter-select");
    if (chSel) {
      chSel.classList.toggle("hidden", viewState.level === "books");
      if (viewState.level !== "books") {
        const chOpts = [
          `<option value="all">${isEn ? `All ${book.chapters} chapters` : `Tous les chapitres (${book.chapters})`}</option>`,
          ...Array.from({ length: book.chapters }, (_, i) => `<option value="${i + 1}">${isEn ? "Ch." : "Chap."} ${i + 1}</option>`)
        ];
        chSel.innerHTML = chOpts.join("");
        chSel.value = viewState.level === "verses" ? String(viewState.chapter) : "all";
      }
    }

    const scanBtn = document.getElementById("bg-btn-scan-wol");
    if (scanBtn) {
      scanBtn.classList.toggle("hidden", viewState.level !== "chapters");
      updateScanButtonLabel();
    }

    const filterRow = document.getElementById("bg-filter-pills");
    if (filterRow) {
      const secBtns =
        viewState.level === "books"
          ? [
              { id: "all", lbl: isEn ? "All" : "Tous" },
              { id: "hebrew", lbl: isEn ? "Hebrew" : "Hébreu (AT)" },
              { id: "greek", lbl: isEn ? "Greek" : "Grec (NT)" },
              { id: "bridge", lbl: isEn ? "OT ↔ NT Bridges" : "Ponts AT ↔ NT" }
            ]
              .map((s) => `<button type="button" class="pill-btn pill-xs ${viewState.filterSection === s.id ? "active" : ""}" data-bg-sec="${s.id}">${s.lbl}</button>`)
              .join("")
          : "";

      const themeSelect =
        viewState.level !== "verses"
          ? `<select id="bg-theme-select" class="select-input bg-select-xs" aria-label="Thème biblique">
               <option value="all">${isEn ? "All themes" : "Tous les thèmes"}</option>
               ${Object.entries(THEME_TAGS)
                 .map(([k, v]) => `<option value="${k}">${esc(isEn ? v.en : v.fr)}</option>`)
                 .join("")}
             </select>`
          : "";

      const curBible = window.DFWolReader?.getCurrentBibleState?.();
      const quickOpenBtn =
        curBible?.bookNum
          ? `<button type="button" id="bg-btn-open-active-ch" class="btn-ghost btn-xs">📖 ${esc(window.DFWolBible.getBookDisplayName(window.DFWolBible.getBookByNumber(curBible.bookNum), curLang))} ${curBible.chapter}</button>`
          : "";

      filterRow.innerHTML = `<div class="btn-group">${secBtns}${themeSelect}${quickOpenBtn}</div>`;
      filterRow.querySelectorAll("[data-bg-sec]").forEach((b) => {
        b.addEventListener("click", () => {
          viewState.filterSection = b.getAttribute("data-bg-sec");
          reloadModel({ keepCamera: false });
        });
      });
      const thSel = document.getElementById("bg-theme-select");
      if (thSel) {
        thSel.value = viewState.filterTheme;
        thSel.addEventListener("change", (e) => {
          viewState.filterTheme = e.target.value;
          reloadModel({ keepCamera: false });
        });
      }
      document.getElementById("bg-btn-open-active-ch")?.addEventListener("click", () => {
        if (curBible?.bookNum) drillToChapterVerses(curBible.bookNum, curBible.chapter, curBible.verse || 0);
      });
    }

    const statusEl = document.getElementById("bg-canvas-status");
    if (statusEl) statusEl.textContent = currentModel.wolStatus || "—";

    const leg = document.getElementById("bg-legend-bar");
    if (leg) {
      const tMode = currentThemeMode();
      const entries = Object.entries(GROUP_META).map(
        ([k, g]) => `<span class="bg-leg-item"><i style="background:${tMode === "dark" ? g.colorDark : g.colorLight}"></i>${esc(isEn ? g.labelEn : g.labelFr)}</span>`
      );
      entries.push(`<span class="bg-leg-size-hint">● ${isEn ? "Size = connections" : "Taille = connexions"}</span>`);
      leg.innerHTML = entries.join("");
    }
  }

  function renderGraphInspector() {
    const panel = document.getElementById("bg-inspector");
    if (!panel) return;
    const curLang = lang();
    const isEn = curLang === "en";
    const node = currentModel.nodeMap.get(viewState.selectedNodeId) || null;

    if (!node) {
      panel.innerHTML = `<p class="card-helper-text">${isEn ? "Tap any node to inspect its connections." : "Touchez un nœud du graphe pour explorer ses connexions."}</p>`;
      return;
    }

    const gMeta = GROUP_META[node.group] || GROUP_META.historical;
    const pct = Math.max(8, Math.round((node.degree / Math.max(1, currentModel.maxDegree)) * 100));

    // --- Inspecteur NIVEAU LIVRE ---
    if (node.kind === "book" || node.kind === "ext-book") {
      const conns = [];
      currentModel.edges.forEach((e) => {
        if (e.source === node.id || e.target === node.id) {
          const otherId = e.source === node.id ? e.target : e.source;
          const other = currentModel.nodeMap.get(otherId);
          if (other) conns.push({ other, weight: e.weight, samples: e.samples || [] });
        }
      });
      conns.sort((a, b) => b.weight - a.weight);

      panel.innerHTML = `
        <div class="bg-insp-card">
          <div class="bg-insp-head">
            <div>
              <span class="badge badge-blue" style="background:${node.color}22;color:${node.color};">${esc(isEn ? gMeta.labelEn : gMeta.labelFr)}</span>
              <h3>${esc(node.fullLabel)}</h3>
              <small>${node.subLabel} · <strong>${node.degree}</strong> ${isEn ? "weighted links" : "connexions"} (${conns.length} ${isEn ? "books" : "livres liés"})</small>
            </div>
          </div>
          <div class="bg-degree-bar"><span style="width:${pct}%;background:${node.color};"></span></div>
          <div class="btn-group" style="margin-top:0.6rem;">
            <button type="button" class="btn-primary btn-xs" id="bg-act-drill-chapters">📑 ${isEn ? "Explore chapters" : "Voir les chapitres"}</button>
            <button type="button" class="btn-secondary btn-xs" id="bg-act-read-node">📖 ${isEn ? "Read ch. 1" : "Lire chap. 1"}</button>
          </div>
        </div>

        <div class="bg-insp-section">
          <h4>🔗 ${isEn ? "Strongest book connections" : "Livres les plus connectés"} (${conns.length})</h4>
          <div class="bg-conn-list">
            ${conns
              .slice(0, 28)
              .map(({ other, weight, samples }) => {
                const sample = samples[0];
                let sampleTxt = "";
                if (sample) {
                  const sbObj = window.DFWolBible.getBookByNumber(sample.sb);
                  const dbObj = window.DFWolBible.getBookByNumber(sample.db);
                  const sbAbbr = curLang === "en" ? sbObj.abbrEn || sbObj.abbr : sbObj.abbr;
                  const dbAbbr = curLang === "en" ? dbObj.abbrEn || dbObj.abbr : dbObj.abbr;
                  sampleTxt = `${sbAbbr} ${sample.sc}:${sample.sv} ↔ ${dbAbbr} ${sample.dc}:${sample.dv}`;
                }
                return `
                  <div class="bg-conn-row">
                    <button type="button" class="bg-conn-main" data-bg-focus-node="${esc(other.id)}">
                      <span class="bg-conn-dot" style="background:${other.color}"></span>
                      <div>
                        <strong>${esc(other.fullLabel)}</strong>
                        ${sampleTxt ? `<small>${esc(sampleTxt)}</small>` : ""}
                      </div>
                    </button>
                    <div class="bg-conn-right">
                      <span class="bg-conn-weight">${weight}</span>
                      <button type="button" class="btn-ghost btn-xs" data-bg-drill-book="${other.bookNum}" title="Explorer">→</button>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `;

      document.getElementById("bg-act-drill-chapters")?.addEventListener("click", () => drillToBookChapters(node.bookNum));
      document.getElementById("bg-act-read-node")?.addEventListener("click", () => {
        window.DFWolOpenBibleAt && window.DFWolOpenBibleAt(node.bookNum, 1, 1, curLang);
      });
      panel.querySelectorAll("[data-bg-focus-node]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const nid = btn.getAttribute("data-bg-focus-node");
          if (viewState.level === "books") {
            viewState.selectedNodeId = nid;
            renderGraphInspector();
            requestDraw();
          } else {
            drillToBookChapters(Number(nid.split(":")[1]));
          }
        });
      });
      panel.querySelectorAll("[data-bg-drill-book]").forEach((btn) => {
        btn.addEventListener("click", () => drillToBookChapters(Number(btn.getAttribute("data-bg-drill-book"))));
      });
      return;
    }

    // --- Inspecteur NIVEAU CHAPITRE ---
    if (node.kind === "chapter") {
      const chTargets = Array.from(node.chDetails?.values() || []).sort((a, b) => b.count - a.count);
      const cachedV = getCachedChapterLinks(node.bookNum, node.chapter);
      const verseCountWithRefs = cachedV ? Object.keys(cachedV).length : 0;

      panel.innerHTML = `
        <div class="bg-insp-card">
          <div class="bg-insp-head">
            <div>
              <span class="badge badge-blue">${isEn ? "Chapter node" : "Chapitre"} · ${node.hasWol ? "WOL OK" : isEn ? "Canonical" : "Canon"}</span>
              <h3>${esc(node.fullLabel)}</h3>
              <small><strong>${node.degree}</strong> ${isEn ? "connections" : "connexions"} ${verseCountWithRefs ? `· ${verseCountWithRefs} ${isEn ? "verses with WOL refs" : "versets reliés (WOL)"}` : ""}</small>
            </div>
          </div>
          <div class="bg-degree-bar"><span style="width:${pct}%;background:${node.color};"></span></div>
          <div class="btn-group" style="margin-top:0.6rem;">
            <button type="button" class="btn-primary btn-xs" id="bg-act-drill-verses">🔬 ${isEn ? "Explore verses (WOL live)" : "Explorer par verset (WOL)"}</button>
            <button type="button" class="btn-secondary btn-xs" id="bg-act-read-ch">📖 ${isEn ? "Read chapter" : "Lire"}</button>
          </div>
        </div>

        <div class="bg-insp-section">
          <h4>🔗 ${isEn ? "Connected chapters" : "Chapitres reliés"} (${chTargets.length})</h4>
          ${
            chTargets.length === 0
              ? `<p class="card-helper-text">${isEn ? 'Tap "Explore verses (WOL live)" to fetch every marginal cross-reference of this chapter.' : 'Cliquez sur « Explorer par verset (WOL) » pour charger tous les renvois marginaux officiels de ce chapitre.'}</p>`
              : `<div class="bg-conn-list">
                  ${chTargets
                    .slice(0, 24)
                    .map((t) => {
                      const tb = window.DFWolBible.getBookByNumber(t.bookNum);
                      const tbName = window.DFWolBible.getBookDisplayName(tb, curLang);
                      const s0 = t.samples[0];
                      return `
                        <div class="bg-conn-row">
                          <button type="button" class="bg-conn-main" data-bg-open-ch="${t.bookNum}:${t.chapter}:${s0?.dstV || 1}">
                            <span class="bg-conn-dot" style="background:${getGroupColor(tb.group, currentThemeMode())}"></span>
                            <div>
                              <strong>${esc(tbName)} ${t.chapter}</strong>
                              ${s0 ? `<small>v.${s0.srcV} → ${esc(tbName)} ${t.chapter}:${s0.dstV}</small>` : ""}
                            </div>
                          </button>
                          <div class="bg-conn-right">
                            <span class="bg-conn-weight">${t.count}</span>
                            <button type="button" class="btn-ghost btn-xs" data-bg-read-jump="${t.bookNum}:${t.chapter}:${s0?.dstV || 1}" title="Lire">📖</button>
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>`
          }
        </div>
      `;

      document.getElementById("bg-act-drill-verses")?.addEventListener("click", () => drillToChapterVerses(node.bookNum, node.chapter, 0));
      document.getElementById("bg-act-read-ch")?.addEventListener("click", () => {
        window.DFWolOpenBibleAt && window.DFWolOpenBibleAt(node.bookNum, node.chapter, 1, curLang);
      });
      panel.querySelectorAll("[data-bg-open-ch]").forEach((b) => {
        b.addEventListener("click", () => {
          const [tb, tc, tv] = b.getAttribute("data-bg-open-ch").split(":").map(Number);
          drillToChapterVerses(tb, tc, tv || 0);
        });
      });
      panel.querySelectorAll("[data-bg-read-jump]").forEach((b) => {
        b.addEventListener("click", () => {
          const [tb, tc, tv] = b.getAttribute("data-bg-read-jump").split(":").map(Number);
          window.DFWolOpenBibleAt && window.DFWolOpenBibleAt(tb, tc, tv || 1, curLang);
        });
      });
      return;
    }

    // --- Inspecteur NIVEAU VERSET ---
    const allChapterVerses = Array.from(currentModel.nodeMap.values())
      .filter((n) => n.kind === "verse")
      .sort((a, b) => a.verse - b.verse);

    const verseStripHtml =
      allChapterVerses.length > 0
        ? `<div class="bg-verse-pills-wrap">
             <button type="button" class="pill-btn pill-xs ${viewState.verse === 0 ? "active" : ""}" data-bg-filter-v="0">${isEn ? "All" : "Tout"}</button>
             ${allChapterVerses
               .map(
                 (vn) =>
                   `<button type="button" class="pill-btn pill-xs ${node.id === vn.id ? "active" : ""}" data-bg-select-v="${vn.verse}">v.${vn.verse}${vn.degree > 0 ? ` <b>(${vn.degree})</b>` : ""}</button>`
               )
               .join("")}
           </div>`
        : "";

    if (node.kind === "verse") {
      const refs = node.refs || [];
      panel.innerHTML = `
        <div class="bg-insp-card">
          <div class="bg-insp-head">
            <div>
              <span class="badge badge-purple">${isEn ? `Verse · ${refs.length} cross-refs` : `Verset · ${refs.length} renvoi${refs.length > 1 ? "s" : ""}`}</span>
              <h3>${esc(node.fullLabel)}</h3>
            </div>
          </div>
          ${node.verseText ? `<blockquote class="bg-verse-quote">${esc(node.verseText)}</blockquote>` : ""}
          <div class="bg-degree-bar"><span style="width:${pct}%;background:${node.color};"></span></div>
          <div class="btn-group" style="margin-top:0.55rem;">
            <button type="button" class="btn-primary btn-xs" id="bg-act-isolate-v">${viewState.verse === node.verse ? (isEn ? "Show full chapter" : "Voir tout le chapitre") : (isEn ? "Isolate verse in graph" : "Isoler ce verset")}</button>
            <button type="button" class="btn-secondary btn-xs" id="bg-act-read-v">📖 ${isEn ? "Read & study" : "Lire & étudier"}</button>
          </div>
        </div>

        ${verseStripHtml}

        <div class="bg-insp-section">
          <h4>🔗 ${isEn ? "Connected passages" : "Passages bibliques reliés"} (${refs.length})</h4>
          ${
            refs.length === 0
              ? `<p class="card-helper-text">${isEn ? "No marginal cross-reference on this verse." : "Aucun renvoi marginal enregistré pour ce verset."}</p>`
              : `<div class="bg-conn-list">
                  ${refs
                    .map((r) => {
                      const tb = window.DFWolBible.getBookByNumber(r.bookNum);
                      const tbName = window.DFWolBible.getBookDisplayName(tb, curLang);
                      const kindLbl = r.kind === "marginal" ? (isEn ? "Marginal +" : "Renvoi marginal +") : r.kind === "note" ? (isEn ? "Study note *" : "Note d'étude *") : (isEn ? "Canonical link" : "Lien canonique");
                      return `
                        <div class="bg-conn-row">
                          <button type="button" class="bg-conn-main" data-bg-pivot-ref="${r.bookNum}:${r.chapter}:${r.verse}">
                            <span class="bg-conn-dot" style="background:${getGroupColor(tb.group, currentThemeMode())}"></span>
                            <div>
                              <strong>${esc(tbName)} ${r.chapter}:${r.verse}</strong>
                              <small>${esc(kindLbl)}</small>
                            </div>
                          </button>
                          <div class="bg-conn-right">
                            <button type="button" class="btn-ghost btn-xs" data-bg-pivot-ref="${r.bookNum}:${r.chapter}:${r.verse}" title="Ouvrir dans le graphe">🕸️</button>
                            <button type="button" class="btn-ghost btn-xs" data-bg-read-jump="${r.bookNum}:${r.chapter}:${r.verse}" title="Lire le verset">📖</button>
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>`
          }
        </div>
      `;

      document.getElementById("bg-act-isolate-v")?.addEventListener("click", () => {
        const nextV = viewState.verse === node.verse ? 0 : node.verse;
        drillToChapterVerses(node.bookNum, node.chapter, nextV, { skipHistory: true });
      });
      document.getElementById("bg-act-read-v")?.addEventListener("click", () => {
        window.DFWolOpenBibleAt && window.DFWolOpenBibleAt(node.bookNum, node.chapter, node.verse, curLang);
      });
    } else {
      // Nœud cible externe (`target-chapter` ou `target-verse`)
      const list = node.targetVersesList || [];
      panel.innerHTML = `
        <div class="bg-insp-card">
          <div class="bg-insp-head">
            <div>
              <span class="badge badge-amber">${isEn ? "Connected target" : "Passage lié"}</span>
              <h3>${esc(node.fullLabel)}</h3>
              <small>${node.degree} ${isEn ? "connections from this chapter" : "connexions depuis ce chapitre"}</small>
            </div>
          </div>
          <div class="btn-group" style="margin-top:0.55rem;">
            <button type="button" class="btn-primary btn-xs" id="bg-act-pivot-target">🕸️ ${isEn ? "Pivot graph here" : "Centrer le graphe ici"}</button>
            <button type="button" class="btn-secondary btn-xs" id="bg-act-read-target">📖 ${isEn ? "Read" : "Lire"}</button>
          </div>
        </div>
        ${verseStripHtml}
        <div class="bg-insp-section">
          <h4>🔗 ${isEn ? "Links" : "Correspondances"} (${list.length})</h4>
          <div class="bg-conn-list">
            ${list
              .map(
                (item) => `
                <div class="bg-conn-row">
                  <button type="button" class="bg-conn-main" data-bg-read-jump="${node.bookNum}:${node.chapter}:${item.verse}">
                    <span class="bg-conn-dot" style="background:${node.color}"></span>
                    <div>
                      <strong>v.${item.fromVerse} → ${esc(node.fullLabel)}${node.kind === "target-chapter" ? `:${item.verse}` : ""}</strong>
                      <small>${esc(item.kind)}</small>
                    </div>
                  </button>
                </div>
              `
              )
              .join("")}
          </div>
        </div>
      `;

      document.getElementById("bg-act-pivot-target")?.addEventListener("click", () => {
        drillToChapterVerses(node.bookNum, node.chapter, node.kind === "target-verse" ? node.verse : 0);
      });
      document.getElementById("bg-act-read-target")?.addEventListener("click", () => {
        window.DFWolOpenBibleAt && window.DFWolOpenBibleAt(node.bookNum, node.chapter, node.verse || 1, curLang);
      });
    }

    // Bind verse pills & cross-ref jumps
    panel.querySelectorAll("[data-bg-filter-v]").forEach((b) => {
      b.addEventListener("click", () => drillToChapterVerses(viewState.bookNum, viewState.chapter, 0, { skipHistory: true }));
    });
    panel.querySelectorAll("[data-bg-select-v]").forEach((b) => {
      b.addEventListener("click", () => {
        const vn = Number(b.getAttribute("data-bg-select-v"));
        viewState.selectedNodeId = `v:${viewState.bookNum}:${viewState.chapter}:${vn}`;
        renderGraphInspector();
        requestDraw();
      });
    });
    panel.querySelectorAll("[data-bg-pivot-ref]").forEach((b) => {
      b.addEventListener("click", () => {
        const [tb, tc, tv] = b.getAttribute("data-bg-pivot-ref").split(":").map(Number);
        drillToChapterVerses(tb, tc, tv || 0);
      });
    });
    panel.querySelectorAll("[data-bg-read-jump]").forEach((b) => {
      b.addEventListener("click", () => {
        const [tb, tc, tv] = b.getAttribute("data-bg-read-jump").split(":").map(Number);
        window.DFWolOpenBibleAt && window.DFWolOpenBibleAt(tb, tc, tv || 1, curLang);
      });
    });
  }

  // ==========================================================================
  // 9. API Publique & Synchronisation App
  // ==========================================================================

  let themeObs = null;

  function init() {
    ensureShellHtml();
    if (!themeObs && typeof MutationObserver === "function") {
      themeObs = new MutationObserver(() => {
        if (!containerMounted) return;
        const tMode = currentThemeMode();
        currentModel.nodes.forEach((n) => {
          n.color = getGroupColor(n.group, tMode);
        });
        renderGraphHeaderAndControls();
        renderGraphInspector();
        requestDraw();
      });
      themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-ui-style", "data-dfws-style"] });
    }
  }

  async function onShow(opts = {}) {
    ensureShellHtml();
    if (opts.bookNum && opts.chapter) {
      await drillToChapterVerses(opts.bookNum, opts.chapter, opts.verse || 0, { skipHistory: Boolean(opts.skipHistory) });
      return;
    }
    if (opts.bookNum) {
      await drillToBookChapters(opts.bookNum, { skipHistory: Boolean(opts.skipHistory) });
      return;
    }
    if (!currentModel.nodes.length) {
      await reloadModel({ keepCamera: false });
    } else {
      renderGraphHeaderAndControls();
      renderGraphInspector();
      requestDraw();
    }
  }

  function refreshForLanguage() {
    if (!containerMounted) return;
    reloadModel({ keepCamera: true });
  }

  function canGoBack() {
    return viewState.history.length > 0 || viewState.level !== "books";
  }

  async function goBack() {
    if (viewState.history.length > 0) {
      const prev = viewState.history.pop();
      viewState.level = prev.level;
      viewState.bookNum = prev.bookNum;
      viewState.chapter = prev.chapter;
      viewState.verse = prev.verse || 0;
      viewState.selectedNodeId = prev.selectedNodeId || null;
      await reloadModel({ keepCamera: false });
      return true;
    }
    if (viewState.level === "verses") {
      await drillToBookChapters(viewState.bookNum, { skipHistory: true });
      return true;
    }
    if (viewState.level === "chapters") {
      await drillToBooks({ skipHistory: true, selectBook: viewState.bookNum });
      return true;
    }
    return false;
  }

  return {
    init,
    onShow,
    refreshForLanguage,
    drillToBooks,
    drillToBookChapters,
    drillToChapterVerses,
    scanBookChaptersWol,
    canGoBack,
    goBack,
    getState: () => Object.assign({}, viewState),
    getModelStats: () => ({
      level: viewState.level,
      nodesCount: currentModel.nodes.length,
      edgesCount: currentModel.edges.length,
      maxDegree: currentModel.maxDegree
    })
  };
})();
