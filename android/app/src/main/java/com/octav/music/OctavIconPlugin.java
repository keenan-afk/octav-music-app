package com.octav.music;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Arrays;
import java.util.List;

@CapacitorPlugin(name = "OctavIcon")
public class OctavIconPlugin extends Plugin {

    private static final String PREFS_NAME = "octav_icon_prefs";
    private static final String KEY_TARGET_ALIAS = "target_alias";

    private static final List<String> ALIASES = Arrays.asList(
        ".MainActivityObsidian",
        ".MainActivityLight",
        ".MainActivityEmerald",
        ".MainActivityMono"
    );

    @PluginMethod
    public void setIcon(PluginCall call) {
        String alias = call.getString("alias");
        if (alias == null || !ALIASES.contains(alias)) {
            call.reject("Invalid icon alias");
            return;
        }

        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        String packageName = context.getPackageName();

        // Enable chosen alias immediately without disabling the currently active task alias synchronously,
        // preventing Android OS from killing the active foreground activity mid-session.
        ComponentName targetComp = new ComponentName(packageName, packageName + alias);
        if (pm.getComponentEnabledSetting(targetComp) != PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
            pm.setComponentEnabledSetting(
                targetComp,
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP
            );
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_TARGET_ALIAS, alias).apply();

        JSObject result = new JSObject();
        result.put("applied", alias);
        call.resolve(result);
    }

    /**
     * Called when MainActivity goes to background (onStop) so disabling old launcher aliases
     * happens safely outside an active foreground tap without dismissing Settings.
     */
    public static void applyPendingAliasCleanup(Context context) {
        if (context == null) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String targetAlias = prefs.getString(KEY_TARGET_ALIAS, null);
            if (targetAlias == null || !ALIASES.contains(targetAlias)) return;

            PackageManager pm = context.getPackageManager();
            String packageName = context.getPackageName();

            ComponentName targetComp = new ComponentName(packageName, packageName + targetAlias);
            if (pm.getComponentEnabledSetting(targetComp) != PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                pm.setComponentEnabledSetting(
                    targetComp,
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    PackageManager.DONT_KILL_APP
                );
            }

            for (String candidate : ALIASES) {
                if (candidate.equals(targetAlias)) continue;
                ComponentName comp = new ComponentName(packageName, packageName + candidate);
                if (pm.getComponentEnabledSetting(comp) != PackageManager.COMPONENT_ENABLED_STATE_DISABLED) {
                    pm.setComponentEnabledSetting(
                        comp,
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    );
                }
            }
        } catch (Exception ignored) {}
    }
}
