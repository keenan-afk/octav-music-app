package com.octav.music;

import android.content.ComponentName;
import android.content.Context;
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

        for (String candidate : ALIASES) {
            int state = candidate.equals(alias)
                ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;

            ComponentName component = new ComponentName(packageName, packageName + candidate);
            if (pm.getComponentEnabledSetting(component) != state) {
                pm.setComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP);
            }
        }

        JSObject result = new JSObject();
        result.put("applied", alias);
        call.resolve(result);
    }
}
