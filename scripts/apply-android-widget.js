/**
 * Injecte de manière idempotente le widget natif "Texte du Jour", le MainActivity personnalisé
 * et la configuration de signature/versioning dans le projet Android généré par Capacitor.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const NATIVE_ANDROID = path.join(ROOT, "native", "android");
const NATIVE_JAVA = path.join(NATIVE_ANDROID, "java");
const NATIVE_RES_XML = path.join(NATIVE_ANDROID, "res", "xml", "daily_text_widget_info.xml");
const ANDROID_MAIN = path.join(ROOT, "android", "app", "src", "main");
const BUILD_GRADLE = path.join(ROOT, "android", "app", "build.gradle");
const PKG_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

function copyRecursiveSync(src, dest) {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    fs.readdirSync(src).forEach((entry) => {
      copyRecursiveSync(path.join(src, entry), path.join(dest, entry));
    });
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

if (!fs.existsSync(NATIVE_JAVA) || !fs.existsSync(NATIVE_RES_XML)) {
  console.error("[DFWol] Erreur critique : les sources du widget dans native/android/ sont manquantes !");
  console.error("  Attendu :", NATIVE_JAVA);
  console.error("  Attendu :", NATIVE_RES_XML);
  process.exit(1);
}

if (!fs.existsSync(ANDROID_MAIN)) {
  console.error("[DFWol] Erreur : le dossier android/app/src/main est introuvable. Lancez d'abord 'npx cap add android'.");
  process.exit(1);
}

// 1. Nettoyer d'abord les icônes par défaut de Capacitor (ic_launcher*) pour éviter tout conflit AAPT2 (.webp/.png)
const androidResDir = path.join(ANDROID_MAIN, "res");
if (fs.existsSync(androidResDir)) {
  fs.readdirSync(androidResDir).forEach((sub) => {
    if (sub.startsWith("mipmap-") || sub.startsWith("drawable")) {
      const subPath = path.join(androidResDir, sub);
      if (fs.statSync(subPath).isDirectory()) {
        fs.readdirSync(subPath).forEach((file) => {
          if (file.startsWith("ic_launcher")) {
            fs.rmSync(path.join(subPath, file), { force: true });
          }
        });
      }
    }
  });
}

// 2. Copier les sources Java et ressources XML/Drawable/Mipmap
copyRecursiveSync(NATIVE_JAVA, path.join(ANDROID_MAIN, "java"));
copyRecursiveSync(path.join(NATIVE_ANDROID, "res"), androidResDir);

const requiredPaths = [
  path.join(ANDROID_MAIN, "res", "xml", "daily_text_widget_info.xml"),
  path.join(ANDROID_MAIN, "res", "drawable", "ic_launcher_monochrome.xml"),
  path.join(ANDROID_MAIN, "res", "drawable", "ic_stat_dfwol.xml"),
  path.join(ANDROID_MAIN, "res", "mipmap-anydpi-v26", "ic_launcher.xml"),
  path.join(ANDROID_MAIN, "res", "mipmap-xxxhdpi", "ic_launcher.png"),
  path.join(ANDROID_MAIN, "res", "mipmap-xxxhdpi", "ic_launcher_foreground.png"),
  path.join(ANDROID_MAIN, "java", "org", "dfwol", "app", "NeuralTtsPlugin.java")
];
for (const reqPath of requiredPaths) {
  if (!fs.existsSync(reqPath)) {
    console.error("[DFWol] Erreur : ressource/source critique introuvable après copie ->", reqPath);
    process.exit(1);
  }
}
console.log("[DFWol] Sources Java (Widget + NeuralTTS) et icônes/ressources copiées et vérifiées.");

// 2. Injecter le <receiver> du widget dans AndroidManifest.xml
const manifestPath = path.join(ANDROID_MAIN, "AndroidManifest.xml");
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, "utf8");
  if (!manifest.includes("DailyTextWidgetProvider")) {
    const receiverBlock = `
        <receiver
            android:name=".DailyTextWidgetProvider"
            android:exported="true"
            android:label="DFWol — Texte du Jour">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="org.dfwol.app.ACTION_REFRESH_DAILY_TEXT_WIDGET" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/daily_text_widget_info" />
        </receiver>
    </application>`;
    manifest = manifest.replace("</application>", receiverBlock);
  }
  if (!manifest.includes('android:scheme="dfws-dfwol"')) {
    const deepFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="dfws-dfwol" android:host="open" />
            </intent-filter>`;
    manifest = manifest.replace("</activity>", `${deepFilter}\n        </activity>`);
  }
  if (!manifest.includes("<queries>")) {
    const pkgs = [
      "be.dualsfwshield.dfwstore","be.beerdex.app.online","be.beerdex.app.offline","co.median.android.yeenpjz",
      "com.dualsfwshield.dfwatch","org.dfwol.app","be.dualsfwshield.dfwshare","be.dualsfwshield.dfwmaps",
      "be.dualsfwshield.dfwvoid","be.dualsfwshield.dfwupdown","be.dualsfwshield.dfwcode","be.dualsfwshield.dfwblur",
      "be.dualsfwshield.dfwchess","be.dualsfwshield.dfwspotify","be.dualsfwshield.dfwprofiler","be.dualsfwshield.dfwpersona"
    ].map((id) => `        <package android:name="${id}" />`).join("\n");
    manifest = manifest.replace("</manifest>", `\n    <queries>\n${pkgs}\n        <intent><action android:name="android.intent.action.VIEW" /><category android:name="android.intent.category.BROWSABLE" /><data android:scheme="https" /></intent>\n    </queries>\n</manifest>`);
  }
  fs.writeFileSync(manifestPath, manifest, "utf8");
  console.log("[DFWol] AndroidManifest.xml mis à jour (Widget + deep-link + queries).");
}

// 3. Configurer versionCode, versionName et signature release dans android/app/build.gradle
if (fs.existsSync(BUILD_GRADLE)) {
  let gradle = fs.readFileSync(BUILD_GRADLE, "utf8");
  const rawCode = Number(process.env.ANDROID_VERSION_CODE || "1");
  const versionCode = Number.isFinite(rawCode) ? 100 + rawCode : 101;
  const versionName = process.env.ANDROID_VERSION_NAME || PKG_JSON.version || "3.0.0";

  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);

  if (!gradle.includes("DFWOL_SIGNING_CONFIG")) {
    const signingBlock = `
    // DFWOL_SIGNING_CONFIG
    signingConfigs {
        release {
            if (System.getenv("KEYSTORE_FILE")) {
                storeFile file(System.getenv("KEYSTORE_FILE"))
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASSWORD")
            }
        }
    }
    buildTypes {`;
    gradle = gradle.replace(/buildTypes\s*\{/, signingBlock);

    gradle = gradle.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{)/,
      `$1\n            if (System.getenv("KEYSTORE_FILE")) { signingConfig signingConfigs.release }`
    );
  }

  fs.writeFileSync(BUILD_GRADLE, gradle, "utf8");
  console.log(`[DFWol] build.gradle mis à jour (versionCode=${versionCode}, versionName=${versionName}).`);
}


// Nothing Glyph Matrix SDK + Toy + 2x2 Glyph Widget
const aarSrc = path.join(NATIVE_ANDROID, "libs", "GlyphMatrixSDK.aar");
const aarDstDir = path.join(ROOT, "android", "app", "libs");
if (fs.existsSync(aarSrc)) {
  fs.mkdirSync(aarDstDir, { recursive: true });
  fs.copyFileSync(aarSrc, path.join(aarDstDir, "GlyphMatrixSDK.aar"));
}
if (fs.existsSync(manifestPath)) {
  let m = fs.readFileSync(manifestPath, "utf8");
  if (!m.includes("xmlns:tools=")) m = m.replace("<manifest ", '<manifest xmlns:tools="http://schemas.android.com/tools" ');
  if (!m.includes('tools:overrideLibrary="com.nothing.thirdparty"')) {
    m = m.replace("<application", '<uses-sdk tools:overrideLibrary="com.nothing.thirdparty" />\n    <uses-permission android:name="com.nothing.ketchum.permission.ENABLE" />\n    <uses-permission android:name="android.permission.VIBRATE" />\n    <application');
  }
  if (m.includes("<queries>") && !m.includes('<package android:name="com.nothing.thirdparty"')) {
    m = m.replace("<queries>", '<queries>\n        <package android:name="com.nothing.thirdparty" />');
  }
  if (!m.includes("NothingKey")) {
    m = m.replace("</application>", '        <meta-data android:name="NothingKey" android:value="test" />\n    </application>');
  }
  if (!m.includes("DFWolGlyphToyService")) {
    m = m.replace("</application>", `        <service
            android:name=".DFWolGlyphToyService"
            android:exported="true">
            <intent-filter>
                <action android:name="com.nothing.glyph.TOY" />
            </intent-filter>
            <meta-data android:name="com.nothing.glyph.toy.name" android:resource="@string/glyph_toy_name" />
            <meta-data android:name="com.nothing.glyph.toy.image" android:resource="@drawable/ic_glyph_toy_dfwol" />
            <meta-data android:name="com.nothing.glyph.toy.summary" android:resource="@string/glyph_toy_summary" />
            <meta-data android:name="com.nothing.glyph.toy.aod_support" android:value="1" />
        </service>
        <receiver
            android:name=".DFWolGlyphWidgetProvider"
            android:exported="true"
            android:label="DFWol Glyph">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="org.dfwol.app.ACTION_GLYPH_CYCLE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/dfwol_glyph_widget_info" />
        </receiver>
    </application>`);
  }
  fs.writeFileSync(manifestPath, m, "utf8");
}
if (fs.existsSync(BUILD_GRADLE)) {
  let g = fs.readFileSync(BUILD_GRADLE, "utf8");
  if (!g.includes("GlyphMatrixSDK.aar")) {
    g = g.replace(/dependencies\s*\{/, "dependencies {\n    implementation files('libs/GlyphMatrixSDK.aar')");
    fs.writeFileSync(BUILD_GRADLE, g, "utf8");
  }
}
const proguardPath = path.join(ROOT, "android", "app", "proguard-rules.pro");
const pgRules = "\n-keep class com.nothing.ketchum.** { *; }\n-dontwarn com.nothing.ketchum.**\n-keep class com.nothing.thirdparty.** { *; }\n-dontwarn com.nothing.thirdparty.**\n-keepclassmembers class * extends com.getcapacitor.Plugin {\n    @com.getcapacitor.PluginMethod <methods>;\n}\n";
if (fs.existsSync(proguardPath)) {
  const pg = fs.readFileSync(proguardPath, "utf8");
  if (!pg.includes("com.nothing.ketchum")) fs.writeFileSync(proguardPath, pg + pgRules, "utf8");
} else {
  fs.writeFileSync(proguardPath, pgRules, "utf8");
}
const rootGradlePath = path.join(ROOT, "android", "build.gradle");
if (fs.existsSync(rootGradlePath)) {
  let rg = fs.readFileSync(rootGradlePath, "utf8");
  if (!rg.includes("maven-central.storage-download.googleapis.com")) {
    rg = rg.replace(/mavenCentral\(\)/g, "maven { url 'https://maven-central.storage-download.googleapis.com/maven2' }\n        mavenCentral()");
    fs.writeFileSync(rootGradlePath, rg, "utf8");
  }
}
