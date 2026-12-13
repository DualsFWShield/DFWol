package org.dfwol.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.widget.RemoteViews;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class DFWolGlyphWidgetProvider extends AppWidgetProvider {

    private static final String PREFS_NAME = "dfwol_glyph";
    private static final String PREF_MODE_PREFIX = "glyph_widget_mode_";
    private static final String ACTION_GLYPH_CYCLE = "org.dfwol.app.ACTION_GLYPH_CYCLE";
    private static final int MATRIX_SIZE = 25;
    private static final List<String> DEFAULT_MODES = Arrays.asList("streak", "reading", "daily");

    public static void updateAllWidgets(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;
        int[] ids = mgr.getAppWidgetIds(new ComponentName(context, DFWolGlyphWidgetProvider.class));
        if (ids != null && ids.length > 0) {
            Intent intent = new Intent(context, DFWolGlyphWidgetProvider.class);
            intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            context.sendBroadcast(intent);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_GLYPH_CYCLE.equals(intent.getAction())) {
            int appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                List<String> modes = parseGlyphModes(readJson(prefs));
                int cur = prefs.getInt(PREF_MODE_PREFIX + appWidgetId, 0);
                int next = ((cur + 1) % modes.size() + modes.size()) % modes.size();
                prefs.edit().putInt(PREF_MODE_PREFIX + appWidgetId, next).apply();
                triggerTapHaptic(context);
                updateWidget(context, AppWidgetManager.getInstance(context), appWidgetId, null);
            }
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId, null);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        updateWidget(context, appWidgetManager, appWidgetId, newOptions);
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        SharedPreferences.Editor ed = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit();
        for (int id : appWidgetIds) ed.remove(PREF_MODE_PREFIX + id);
        ed.apply();
    }

    private void updateWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle optionsOverride) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            Bundle options = optionsOverride != null ? optionsOverride : appWidgetManager.getAppWidgetOptions(appWidgetId);
            float density = context.getResources().getDisplayMetrics().density;
            int minW = Math.max(110, options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 180));
            int minH = Math.max(110, options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 180));
            int maxW = Math.max(minW, options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, minW));
            int maxH = Math.max(minH, options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, minH));
            int dialDp = Math.max(Math.min(minW, maxH), Math.min(maxW, minH));
            int sizePx = Math.max(560, Math.min(840, Math.round(dialDp * density)));

            JSONObject json = readJson(prefs);
            List<String> modes = parseGlyphModes(json);
            int rawIdx = prefs.getInt(PREF_MODE_PREFIX + appWidgetId, 0);
            int modeIdx = ((rawIdx % modes.size()) + modes.size()) % modes.size();
            String activeMode = modes.get(modeIdx);

            int[] pixels = new int[MATRIX_SIZE * MATRIX_SIZE];
            boolean[] accentMask = new boolean[MATRIX_SIZE * MATRIX_SIZE];
            renderModeFrame(pixels, MATRIX_SIZE, activeMode, json, prefs);
            applyCircularMask(pixels, accentMask, MATRIX_SIZE);

            Bitmap dialBitmap = renderDialBitmap(pixels, accentMask, modeIdx, modes.size(), sizePx);
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_dfwol_glyph);
            setHighResBitmap(views, R.id.glyph_widget_canvas, dialBitmap);

            Intent cycleIntent = new Intent(context, DFWolGlyphWidgetProvider.class);
            cycleIntent.setAction(ACTION_GLYPH_CYCLE);
            cycleIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            PendingIntent cyclePi = PendingIntent.getBroadcast(
                context,
                4400 + (appWidgetId & 0x0FFF),
                cycleIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.glyph_widget_canvas, cyclePi);

            Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent openPi = PendingIntent.getActivity(
                    context,
                    4302,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                views.setOnClickPendingIntent(R.id.glyph_widget_open_btn, openPi);
            }

            try {
                appWidgetManager.updateAppWidget(appWidgetId, views);
            } catch (Throwable t) {
                RemoteViews fallback = new RemoteViews(context.getPackageName(), R.layout.widget_dfwol_glyph);
                fallback.setImageViewResource(R.id.glyph_widget_canvas, R.drawable.ic_glyph_toy_dfwol);
                fallback.setOnClickPendingIntent(R.id.glyph_widget_canvas, cyclePi);
                appWidgetManager.updateAppWidget(appWidgetId, fallback);
            }
        } catch (Throwable ignored) {}
    }

    private Bitmap renderDialBitmap(int[] pixels, boolean[] accentMask, int modeIndex, int modeCount, int sizePx) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        float s = sizePx / 420f;
        float cx = sizePx / 2f;
        float cy = sizePx / 2f;
        float outerR = sizePx / 2f - 4f * s;

        Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        bgPaint.setShader(new RadialGradient(
            cx, cy - outerR * 0.12f, outerR,
            new int[]{Color.parseColor("#1D2129"), Color.parseColor("#0D0F13")},
            new float[]{0f, 1f},
            Shader.TileMode.CLAMP
        ));
        canvas.drawCircle(cx, cy, outerR, bgPaint);

        Paint rimPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        rimPaint.setStyle(Paint.Style.STROKE);
        rimPaint.setStrokeWidth(2.2f * s);
        rimPaint.setColor(Color.argb(64, 255, 255, 255));
        canvas.drawCircle(cx, cy, outerR - 1.5f * s, rimPaint);

        float gridSpan = sizePx * 0.78f;
        float cell = gridSpan / MATRIX_SIZE;
        float startX = (sizePx - gridSpan) / 2f;
        float startY = (sizePx - gridSpan) / 2f;
        float dotR = cell * 0.36f;

        Paint dotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        int accentColor = Color.parseColor("#4A6DA7");

        double center = (MATRIX_SIZE - 1) / 2.0;
        double maxR = center + 0.5;
        for (int y = 0; y < MATRIX_SIZE; y++) {
            for (int x = 0; x < MATRIX_SIZE; x++) {
                double dx = x - center;
                double dy = y - center;
                if (Math.sqrt(dx * dx + dy * dy) > maxR) continue;
                int br = Math.max(0, Math.min(255, pixels[y * MATRIX_SIZE + x]));
                float px = startX + (x + 0.5f) * cell;
                float py = startY + (y + 0.5f) * cell;
                if (br > 18) {
                    dotPaint.setColor(accentMask[y * MATRIX_SIZE + x] ? accentColor : Color.argb(br, 245, 248, 255));
                } else {
                    dotPaint.setColor(Color.argb(26, 255, 255, 255));
                }
                canvas.drawCircle(px, py, dotR, dotPaint);
            }
        }

        if (modeCount > 1) {
            Paint indPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            float halfSpan = (modeCount - 1) / 2f;
            for (int m = 0; m < modeCount; m++) {
                float mx = cx + (m - halfSpan) * (12f * s);
                float my = sizePx - (18f * s);
                boolean active = (m == modeIndex);
                indPaint.setColor(active ? Color.parseColor("#FF3030") : Color.argb(75, 255, 255, 255));
                canvas.drawCircle(mx, my, active ? 3.2f * s : 1.8f * s, indPaint);
            }
        }
        return bmp;
    }

    private void setHighResBitmap(RemoteViews views, int viewId, Bitmap bitmap) {
        try {
            ByteArrayOutputStream png = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, png);
            byte[] bytes = png.toByteArray();
            if (bytes.length > 160_000) {
                ByteArrayOutputStream webp = new ByteArrayOutputStream();
                Bitmap.CompressFormat fmt = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? Bitmap.CompressFormat.WEBP_LOSSY
                    : Bitmap.CompressFormat.WEBP;
                bitmap.compress(fmt, 88, webp);
                bytes = webp.toByteArray();
            }
            views.setImageViewIcon(viewId, Icon.createWithData(bytes, 0, bytes.length));
        } finally {
            bitmap.recycle();
        }
    }

    private void triggerTapHaptic(Context context) {
        try {
            Vibrator vibrator = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vibrator = vm.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator != null && vibrator.hasVibrator() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                vibrator.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
            }
        } catch (Throwable ignored) {}
    }

    private JSONObject readJson(SharedPreferences prefs) {
        String jsonStr = prefs.getString("widget_data_json", "");
        if (jsonStr == null || jsonStr.isEmpty()) return null;
        try { return new JSONObject(jsonStr); } catch (Throwable ignored) { return null; }
    }

    private List<String> parseGlyphModes(JSONObject json) {
        if (json == null) return DEFAULT_MODES;
        JSONArray arr = json.optJSONArray("glyph_modes");
        if (arr == null || arr.length() == 0) return DEFAULT_MODES;
        List<String> modes = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            String m = arr.optString(i, "");
            if (("streak".equals(m) || "reading".equals(m) || "daily".equals(m)) && !modes.contains(m)) modes.add(m);
        }
        return modes.isEmpty() ? DEFAULT_MODES : modes;
    }

    
    private void renderModeFrame(int[] frame, int size, String mode, JSONObject json, SharedPreferences prefs) {
        int streak = json != null ? json.optInt("streakDays", 1) : 1;
        int pct = json != null ? json.optInt("readingPct", 0) : 0;
        String dateLabel = json != null ? json.optString("shortDate", "DAY") : "DAY";

        if ("reading".equals(mode)) {
            drawTextCentered(frame, size, "BIBLE", 3, 180);
            drawTextCentered(frame, size, pct + "%", 10, 255);
            drawBar(frame, size, 17, pct / 100.0);
        } else if ("daily".equals(mode)) {
            // Open book icon
            int mid = size / 2;
            for (int y = 4; y <= 10; y++) {
                for (int dx = 1; dx <= 5; dx++) {
                    setPixel(frame, size, mid - dx, y, 220);
                    setPixel(frame, size, mid + dx, y, 220);
                }
            }
            setPixel(frame, size, mid, 5, 110);
            setPixel(frame, size, mid, 9, 110);
            String clean = dateLabel.replaceAll("[^0-9A-Za-z/]", "");
            if (clean.isEmpty()) clean = "TEXT";
            if (clean.length() > 5) clean = clean.substring(0, 5);
            drawTextCentered(frame, size, clean, 13, 255);
        } else {
            drawTextCentered(frame, size, "STUDY", 3, 180);
            drawTextCentered(frame, size, streak + "D", 10, 255);
            drawBar(frame, size, 17, Math.min(1.0, streak / 30.0));
        }
    }

    private void drawBar(int[] frame, int size, int y, double ratio) {
        int x0 = 5;
        int x1 = size - 6;
        int w = x1 - x0 + 1;
        int filled = (int) Math.round(Math.max(0.0, Math.min(1.0, ratio)) * w);
        for (int i = 0; i < w; i++) {
            int br = i < filled ? 255 : 48;
            setPixel(frame, size, x0 + i, y, br);
            setPixel(frame, size, x0 + i, y + 1, br);
        }
    }

    private void drawTextCentered(int[] frame, int size, String rawText, int startY, int brightness) {
        if (rawText == null) return;
        String text = rawText.toUpperCase(Locale.US);
        int totalW = 0;
        for (int i = 0; i < text.length(); i++) {
            totalW += getGlyphWidth(text.charAt(i)) + (i < text.length() - 1 ? 1 : 0);
        }
        int curX = (size - totalW) / 2;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            int[] glyph = getGlyph3x5(c);
            int gw = getGlyphWidth(c);
            for (int row = 0; row < 5; row++) {
                int bits = glyph[row];
                for (int col = 0; col < gw; col++) {
                    if (((bits >> (gw - 1 - col)) & 1) == 1) {
                        setPixel(frame, size, curX + col, startY + row, brightness);
                    }
                }
            }
            curX += gw + 1;
        }
    }

    private int getGlyphWidth(char c) {
        return (c == '.' || c == ':' || c == '!' || c == 'I') ? 1 : (c == ' ' ? 2 : 3);
    }

    private int[] getGlyph3x5(char c) {
        switch (c) {
            case '0': return new int[]{7, 5, 5, 5, 7};
            case '1': return new int[]{2, 6, 2, 2, 7};
            case '2': return new int[]{7, 1, 7, 4, 7};
            case '3': return new int[]{7, 1, 7, 1, 7};
            case '4': return new int[]{5, 5, 7, 1, 1};
            case '5': return new int[]{7, 4, 7, 1, 7};
            case '6': return new int[]{7, 4, 7, 5, 7};
            case '7': return new int[]{7, 1, 1, 2, 2};
            case '8': return new int[]{7, 5, 7, 5, 7};
            case '9': return new int[]{7, 5, 7, 1, 7};
            case 'A': return new int[]{2, 5, 7, 5, 5};
            case 'B': return new int[]{6, 5, 6, 5, 6};
            case 'C': return new int[]{7, 4, 4, 4, 7};
            case 'D': return new int[]{6, 5, 5, 5, 6};
            case 'E': return new int[]{7, 4, 6, 4, 7};
            case 'F': return new int[]{7, 4, 6, 4, 4};
            case 'G': return new int[]{7, 4, 5, 5, 7};
            case 'H': return new int[]{5, 5, 7, 5, 5};
            case 'I': return new int[]{1, 1, 1, 1, 1};
            case 'J': return new int[]{1, 1, 1, 5, 7};
            case 'K': return new int[]{5, 5, 6, 5, 5};
            case 'L': return new int[]{4, 4, 4, 4, 7};
            case 'M': return new int[]{5, 7, 7, 5, 5};
            case 'N': return new int[]{5, 7, 7, 7, 5};
            case 'O': return new int[]{7, 5, 5, 5, 7};
            case 'P': return new int[]{7, 5, 7, 4, 4};
            case 'Q': return new int[]{7, 5, 5, 7, 1};
            case 'R': return new int[]{7, 5, 6, 5, 5};
            case 'S': return new int[]{7, 4, 7, 1, 7};
            case 'T': return new int[]{7, 2, 2, 2, 2};
            case 'U': return new int[]{5, 5, 5, 5, 7};
            case 'V': return new int[]{5, 5, 5, 2, 2};
            case 'W': return new int[]{5, 5, 7, 7, 5};
            case 'X': return new int[]{5, 5, 2, 5, 5};
            case 'Y': return new int[]{5, 5, 2, 2, 2};
            case 'Z': return new int[]{7, 1, 2, 4, 7};
            case '.': return new int[]{0, 0, 0, 0, 1};
            case ':': return new int[]{0, 1, 0, 1, 0};
            case '+': return new int[]{0, 2, 7, 2, 0};
            case '-': return new int[]{0, 0, 7, 0, 0};
            case '%': return new int[]{5, 1, 2, 4, 5};
            case '/': return new int[]{1, 1, 2, 4, 4};
            case '!': return new int[]{1, 1, 1, 0, 1};
            case '?': return new int[]{7, 1, 2, 0, 2};
            default:  return new int[]{0, 0, 0, 0, 0};
        }
    }

    private void setPixel(int[] frame, int size, int x, int y, int brightness) {
        if (x >= 0 && x < size && y >= 0 && y < size) {
            frame[y * size + x] = Math.max(0, Math.min(255, brightness));
        }
    }

    private void applyCircularMask(int[] frame, boolean[] accentMask, int size) {
        double center = (size - 1) / 2.0;
        double maxR = center + 0.5;
        for (int y = 0; y < size; y++) {
            for (int x = 0; x < size; x++) {
                double dx = x - center;
                double dy = y - center;
                if (Math.sqrt(dx * dx + dy * dy) > maxR) {
                    frame[y * size + x] = 0;
                    accentMask[y * size + x] = false;
                }
            }
        }
    }
}
