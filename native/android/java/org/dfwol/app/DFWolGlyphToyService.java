package org.dfwol.app;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class DFWolGlyphToyService extends Service {

    private static final String TAG = "DFWolGlyphToyService";
    private static final String PREFS_NAME = "dfwol_glyph";
    private static final String CLASS_MANAGER = "com.nothing.ketchum.GlyphMatrixManager";
    private static final String CLASS_CALLBACK = "com.nothing.ketchum.GlyphMatrixManager$Callback";
    private static final String CLASS_GLYPH = "com.nothing.ketchum.Glyph";
    private static final String CLASS_COMMON = "com.nothing.ketchum.Common";
    private static final String CLASS_TOY = "com.nothing.ketchum.GlyphToy";
    private static final int MAX_HARDWARE_BRIGHTNESS = 4095;
    private static final List<String> DEFAULT_MODES = Arrays.asList("streak", "reading", "daily");

    private Object managerInstance = null;
    private Object callbackProxy = null;
    private volatile boolean serviceConnected = false;
    private volatile int matrixSize = 25;
    private int currentModeIndex = 0;

    private final int msgGlyphToy = readToyInt("MSG_GLYPH_TOY", 1);
    private final String keyToyData = readToyString("MSG_GLYPH_TOY_DATA", "data");
    private final String eventChange = readToyString("EVENT_CHANGE", "change");
    private final String eventAod = readToyString("EVENT_AOD", "aod");
    private final String eventActionDown = readToyString("EVENT_ACTION_DOWN", "action_down");

    private final Handler serviceHandler = new Handler(Looper.getMainLooper()) {
        @Override
        public void handleMessage(Message msg) {
            if (msg.what == msgGlyphToy) {
                Bundle bundle = msg.getData();
                String event = bundle != null ? bundle.getString(keyToyData, "") : "";
                if (eventChange.equals(event)) {
                    triggerHaptic(VibrationEffect.EFFECT_HEAVY_CLICK, 35L);
                    SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
                    List<String> modes = parseGlyphModes(readJson(prefs));
                    currentModeIndex = (currentModeIndex + 1) % modes.size();
                    renderCurrentMode();
                } else if (eventActionDown.equals(event)) {
                    triggerHaptic(VibrationEffect.EFFECT_TICK, 15L);
                } else if (eventAod.equals(event)) {
                    renderCurrentMode();
                }
            } else {
                super.handleMessage(msg);
            }
        }
    };

    private final Messenger serviceMessenger = new Messenger(serviceHandler);

    @Override
    public IBinder onBind(Intent intent) {
        initGlyphManager();
        return serviceMessenger.getBinder();
    }

    @Override
    public boolean onUnbind(Intent intent) {
        shutdownGlyphManager();
        return false;
    }

    @Override
    public void onDestroy() {
        shutdownGlyphManager();
        super.onDestroy();
    }

    private void initGlyphManager() {
        if (Build.VERSION.SDK_INT < 33) return;
        try {
            int detected = readCommonMatrixLength();
            if (detected >= 5 && detected <= 64) matrixSize = detected;
            Class<?> managerCls = Class.forName(CLASS_MANAGER);
            Class<?> callbackCls = Class.forName(CLASS_CALLBACK);
            managerInstance = managerCls.getMethod("getInstance", Context.class).invoke(null, getApplicationContext());
            if (managerInstance == null) return;
            callbackProxy = Proxy.newProxyInstance(
                callbackCls.getClassLoader(),
                new Class<?>[]{callbackCls},
                (proxy, method, args) -> {
                    String name = method.getName();
                    if ("onServiceConnected".equals(name)) {
                        serviceConnected = true;
                        try {
                            managerCls.getMethod("register", String.class).invoke(managerInstance, resolveDeviceTarget());
                        } catch (Throwable t) {
                            Log.e(TAG, "register failed", t);
                        }
                        renderCurrentMode();
                        triggerHaptic(VibrationEffect.EFFECT_TICK, 12L);
                        return null;
                    } else if ("onServiceDisconnected".equals(name)) {
                        serviceConnected = false;
                        return null;
                    } else if ("equals".equals(name)) {
                        return args != null && args.length > 0 && proxy == args[0];
                    } else if ("hashCode".equals(name)) {
                        return System.identityHashCode(proxy);
                    } else if ("toString".equals(name)) {
                        return TAG + "Callback";
                    }
                    return null;
                }
            );
            managerCls.getMethod("init", callbackCls).invoke(managerInstance, callbackProxy);
        } catch (Throwable t) {
            Log.e(TAG, "initGlyphManager failed", t);
        }
    }

    private void shutdownGlyphManager() {
        if (managerInstance != null) {
            try { managerInstance.getClass().getMethod("turnOff").invoke(managerInstance); } catch (Throwable ignored) {}
            try { managerInstance.getClass().getMethod("unInit").invoke(managerInstance); } catch (Throwable ignored) {}
        }
        serviceConnected = false;
        managerInstance = null;
        callbackProxy = null;
    }

    private void triggerHaptic(int predefinedEffect, long fallbackMs) {
        try {
            Vibrator vibrator = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vibrator = vm.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                vibrator.vibrate(VibrationEffect.createPredefined(predefinedEffect));
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(fallbackMs, VibrationEffect.DEFAULT_AMPLITUDE));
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

    private void renderCurrentMode() {
        if (!serviceConnected || managerInstance == null) return;
        int size = matrixSize;
        int[] frame = new int[size * size];
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        JSONObject json = readJson(prefs);
        List<String> modes = parseGlyphModes(json);
        int safeIdx = ((currentModeIndex % modes.size()) + modes.size()) % modes.size();
        currentModeIndex = safeIdx;
        String activeMode = modes.get(safeIdx);

        renderModeFrame(frame, size, activeMode, json, prefs);
        applyCircularMask(frame, size);
        pushFrame(frame);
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
            int clamped = Math.max(0, Math.min(255, brightness));
            frame[y * size + x] = (clamped * MAX_HARDWARE_BRIGHTNESS) / 255;
        }
    }

    private void applyCircularMask(int[] frame, int size) {
        double center = (size - 1) / 2.0;
        double maxR = center + 0.5;
        for (int y = 0; y < size; y++) {
            for (int x = 0; x < size; x++) {
                double dx = x - center;
                double dy = y - center;
                if (Math.sqrt(dx * dx + dy * dy) > maxR) frame[y * size + x] = 0;
            }
        }
    }

    private void pushFrame(int[] frame) {
        if (!serviceConnected || managerInstance == null) return;
        try {
            Class<?> cls = managerInstance.getClass();
            try {
                cls.getMethod("setMatrixFrame", int[].class).invoke(managerInstance, new Object[]{frame});
            } catch (NoSuchMethodException ignored) {
                cls.getMethod("setAppMatrixFrame", int[].class).invoke(managerInstance, new Object[]{frame});
            }
        } catch (Throwable t) {
            Log.e(TAG, "pushFrame failed", t);
        }
    }

    private String resolveDeviceTarget() {
        boolean is25111p = invokeCommonBoolean("is25111p");
        String fieldName = is25111p ? "DEVICE_25111p" : "DEVICE_23112";
        String fallback = is25111p ? "A069P" : "A024";
        try {
            Object val = Class.forName(CLASS_GLYPH).getField(fieldName).get(null);
            if (val instanceof String && !((String) val).isEmpty()) return (String) val;
        } catch (Throwable ignored) {}
        return fallback;
    }

    private int readCommonMatrixLength() {
        try {
            Object res = Class.forName(CLASS_COMMON).getMethod("getDeviceMatrixLength").invoke(null);
            if (res instanceof Number) return ((Number) res).intValue();
        } catch (Throwable ignored) {}
        return -1;
    }

    private boolean invokeCommonBoolean(String methodName) {
        try {
            return Boolean.TRUE.equals(Class.forName(CLASS_COMMON).getMethod(methodName).invoke(null));
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static int readToyInt(String fieldName, int fallback) {
        try {
            Object val = Class.forName(CLASS_TOY).getField(fieldName).get(null);
            if (val instanceof Number) return ((Number) val).intValue();
        } catch (Throwable ignored) {}
        return fallback;
    }

    private static String readToyString(String fieldName, String fallback) {
        try {
            Object val = Class.forName(CLASS_TOY).getField(fieldName).get(null);
            if (val instanceof String && !((String) val).isEmpty()) return (String) val;
        } catch (Throwable ignored) {}
        return fallback;
    }
}
