package org.dfwol.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Plugin Capacitor permettant :
 * 1) De rafraîchir immédiatement le widget Android
 * 2) De récupérer la cible d'ouverture ("daily_text") lors d'un clic sur le widget
 */
@CapacitorPlugin(name = "DailyTextWidget")
public class DailyTextWidgetPlugin extends Plugin {

    private static volatile String pendingTarget = null;

    public static void setPendingTarget(String target) {
        pendingTarget = target;
    }

    @PluginMethod
    public void consumePendingTarget(PluginCall call) {
        String target = pendingTarget;
        pendingTarget = null;
        JSObject ret = new JSObject();
        ret.put("target", target);
        call.resolve(ret);
    }

    @PluginMethod
    public void refreshWidget(PluginCall call) {
        Context context = getContext();
        JSObject payload = call.getData();
        if (payload != null && (payload.has("scriptureText") || payload.has("theme") || payload.has("displayMode"))) {
            context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
                .edit()
                .putString("dfwol_daily_text_widget_payload", payload.toString())
                .commit();
        }

        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, DailyTextWidgetProvider.class));
        if (ids != null) {
            for (int appWidgetId : ids) {
                DailyTextWidgetProvider.updateAppWidget(context, manager, appWidgetId);
            }
        }

        Intent intent = new Intent(context, DailyTextWidgetProvider.class);
        intent.setAction(DailyTextWidgetProvider.ACTION_REFRESH_WIDGET);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        context.sendBroadcast(intent);

        JSObject ret = new JSObject();
        ret.put("updated", true);
        ret.put("widgetCount", ids != null ? ids.length : 0);
        call.resolve(ret);
    }

    @PluginMethod
    public void updateGlyphState(PluginCall call) {
        Context ctx = getContext();
        JSObject data = call.getData();
        ctx.getSharedPreferences("dfwol_glyph", Context.MODE_PRIVATE)
            .edit()
            .putString("widget_data_json", data != null ? data.toString() : "{}")
            .commit();
        DFWolGlyphWidgetProvider.updateAllWidgets(ctx);
        JSObject ret = new JSObject();
        ret.put("updated", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPinWidget(PluginCall call) {
        Context ctx = getContext();
        String kind = call.getString("kind", "daily");
        boolean supported = false;
        boolean requested = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            if (mgr != null && mgr.isRequestPinAppWidgetSupported()) {
                supported = true;
                Class<?> cls = "glyph".equalsIgnoreCase(kind) ? DFWolGlyphWidgetProvider.class : DailyTextWidgetProvider.class;
                requested = mgr.requestPinAppWidget(new ComponentName(ctx, cls), null, null);
            }
        }
        JSObject ret = new JSObject();
        ret.put("supported", supported);
        ret.put("requested", requested);
        call.resolve(ret);
    }
}