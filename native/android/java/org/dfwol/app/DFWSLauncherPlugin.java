package org.dfwol.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "DFWSLauncher")
public class DFWSLauncherPlugin extends Plugin {

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (url == null) return null;
        String scheme = url.getScheme();
        if (scheme == null) return null;
        if (scheme.equals("http") || scheme.equals("https")) {
            String host = url.getHost();
            if (host != null && !host.equals("localhost") && !host.equals("127.0.0.1")) {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, url);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(i);
                    return true;
                } catch (Throwable ignored) {}
            }
        }
        return null;
    }

    @PluginMethod
    public void isInstalled(PluginCall call) {
        JSArray ids = call.getArray("packageIds");
        String single = call.getString("packageId");
        PackageManager pm = getContext().getPackageManager();
        String found = null;
        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) {
                String pkg = ids.optString(i, null);
                if (pkg != null && isPkgInstalled(pm, pkg)) {
                    found = pkg;
                    break;
                }
            }
        } else if (single != null && isPkgInstalled(pm, single)) {
            found = single;
        }
        JSObject ret = new JSObject();
        ret.put("installed", found != null);
        ret.put("packageId", found);
        call.resolve(ret);
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        JSArray ids = call.getArray("packageIds");
        String scheme = call.getString("scheme", "");
        String syncToken = call.getString("syncToken", "");
        String fallbackUrl = call.getString("url", "");
        PackageManager pm = getContext().getPackageManager();

        String installedPkg = null;
        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) {
                String pkg = ids.optString(i, null);
                if (pkg != null && isPkgInstalled(pm, pkg)) {
                    installedPkg = pkg;
                    break;
                }
            }
        }

        if (installedPkg != null) {
            if (scheme != null && !scheme.isEmpty() && syncToken != null && !syncToken.isEmpty()) {
                try {
                    Uri deepUri = Uri.parse(scheme + "://open?dfws_sync=" + Uri.encode(syncToken));
                    Intent deepIntent = new Intent(Intent.ACTION_VIEW, deepUri);
                    deepIntent.setPackage(installedPkg);
                    deepIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (deepIntent.resolveActivity(pm) != null) {
                        getContext().startActivity(deepIntent);
                        JSObject ret = new JSObject();
                        ret.put("opened", true);
                        ret.put("mode", "deep-link");
                        ret.put("packageId", installedPkg);
                        call.resolve(ret);
                        return;
                    }
                } catch (Throwable ignored) {}
            }
            Intent launchIntent = pm.getLaunchIntentForPackage(installedPkg);
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(launchIntent);
                JSObject ret = new JSObject();
                ret.put("opened", true);
                ret.put("mode", "native");
                ret.put("packageId", installedPkg);
                call.resolve(ret);
                return;
            }
        }

        if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
            try {
                Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(browserIntent);
                JSObject ret = new JSObject();
                ret.put("opened", true);
                ret.put("mode", "browser");
                call.resolve(ret);
                return;
            } catch (Throwable err) {
                call.reject("Unable to open URL", err.getMessage());
                return;
            }
        }

        call.reject("App not installed and no fallback URL provided");
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String rawName = call.getString("filename", "dfwol-export.json");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String data = call.getString("data", "");
        String encoding = call.getString("encoding", "utf8");

        if (data == null) {
            call.reject("Missing file data");
            return;
        }

        String safeName = new File(rawName != null ? rawName : "dfwol-export.json").getName()
            .replace('/', '_')
            .replace('\\', '_')
            .trim();
        if (safeName.isEmpty()) {
            safeName = "dfwol-export.json";
        }

        byte[] bytes;
        try {
            if ("base64".equalsIgnoreCase(encoding)) {
                String cleanB64 = data;
                int commaIdx = cleanB64.indexOf(',');
                if (cleanB64.startsWith("data:") && commaIdx != -1) {
                    cleanB64 = cleanB64.substring(commaIdx + 1);
                }
                bytes = Base64.decode(cleanB64, Base64.DEFAULT);
            } else {
                bytes = data.getBytes(StandardCharsets.UTF_8);
            }
        } catch (Throwable err) {
            call.reject("Failed to encode file data", err.getMessage());
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                ContentResolver resolver = getContext().getContentResolver();
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    try (OutputStream out = resolver.openOutputStream(uri)) {
                        if (out == null) {
                            throw new IOException("Unable to open MediaStore output stream");
                        }
                        out.write(bytes);
                        out.flush();
                    }
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    resolver.update(uri, done, null, null);

                    JSObject ret = new JSObject();
                    ret.put("saved", true);
                    ret.put("mode", "downloads");
                    ret.put("filename", safeName);
                    ret.put("uri", uri.toString());
                    call.resolve(ret);
                    return;
                }
            } catch (Throwable ignored) {
                // Fall back to FileProvider share sheet below
            }
        }

        try {
            File outDir = new File(getContext().getCacheDir(), "exports");
            if (!outDir.exists()) {
                outDir.mkdirs();
            }
            File outFile = new File(outDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }
            Uri shareUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                outFile
            );
            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(mimeType);
            shareIntent.putExtra(Intent.EXTRA_STREAM, shareUri);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            Intent chooser = Intent.createChooser(shareIntent, safeName);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);

            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("mode", "share");
            ret.put("filename", safeName);
            call.resolve(ret);
        } catch (Throwable err) {
            call.reject("Unable to save or share file", err.getMessage());
        }
    }

    private boolean isPkgInstalled(PackageManager pm, String pkg) {
        try {
            pm.getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }
}
