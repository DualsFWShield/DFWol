package org.dfwol.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

/**
 * MainActivity DFWol — Enregistre les plugins natifs (Widget, TTS Neuronal & DFWSLauncher) avant super.onCreate
 * et transmet les clics du widget + deep-links DFWS.
 */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DailyTextWidgetPlugin.class);
        registerPlugin(NeuralTtsPlugin.class);
        registerPlugin(GlyphMatrixPlugin.class);
        registerPlugin(DFWSLauncherPlugin.class);
        handleWidgetLaunchIntent(getIntent(), false);
        super.onCreate(savedInstanceState);
        handleDfwsSyncIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWidgetLaunchIntent(intent, true);
        handleDfwsSyncIntent(intent);
    }

    private void handleDfwsSyncIntent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        String token = data.getQueryParameter("dfws_sync");
        if (token != null && !token.isEmpty() && getBridge() != null && getBridge().getWebView() != null) {
            String quoted = JSONObject.quote(token);
            getBridge().getWebView().post(() ->
                getBridge().eval("window.DFWSEngine && window.DFWSEngine.applySyncToken && window.DFWSEngine.applySyncToken(" + quoted + ");", null)
            );
        }
    }

    private void handleWidgetLaunchIntent(Intent intent, boolean evalIfReady) {
        if (intent == null) return;
        String target = intent.getStringExtra(DailyTextWidgetProvider.EXTRA_TARGET);
        if (DailyTextWidgetProvider.TARGET_DAILY_TEXT.equals(target)) {
            DailyTextWidgetPlugin.setPendingTarget(DailyTextWidgetProvider.TARGET_DAILY_TEXT);
            if (evalIfReady && getBridge() != null && getBridge().getWebView() != null) {
                runOnUiThread(() -> {
                    try {
                        getBridge().eval("window.DFWolOpenDailyText && window.DFWolOpenDailyText()", null);
                    } catch (Throwable ignored) {}
                });
            }
        }
    }
}
