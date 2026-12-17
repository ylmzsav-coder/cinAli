package com.cinali.okey;

import android.content.pm.ActivityInfo;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Ekran yönü: oyun yatay (sensorLandscape); Akış sayfaları açıkken dikey (sensorPortrait).
 * JS: Capacitor.Plugins.Orientation.set({ portrait: true | false })
 */
@CapacitorPlugin(name = "Orientation")
public class OrientationPlugin extends Plugin {
    @PluginMethod
    public void set(PluginCall call) {
        boolean portrait = Boolean.TRUE.equals(call.getBoolean("portrait", false));
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(portrait
                ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            call.resolve();
        });
    }
}
