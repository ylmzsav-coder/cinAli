package com.cinali.okey;

import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.android.installreferrer.api.ReferrerDetails;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Reklam ölçümü: Google Play yükleme kaynağı (Install Referrer), ör. "utm_source=tiktok&utm_campaign=ucak-video".
 * JS: Capacitor.Plugins.InstallReferrer.get() → { referrer }  (src/attribution.ts)
 */
@CapacitorPlugin(name = "InstallReferrer")
public class InstallReferrerPlugin extends Plugin {
    @PluginMethod
    public void get(PluginCall call) {
        final InstallReferrerClient client = InstallReferrerClient.newBuilder(getContext()).build();
        client.startConnection(new InstallReferrerStateListener() {
            @Override
            public void onInstallReferrerSetupFinished(int code) {
                JSObject r = new JSObject();
                try {
                    if (code == InstallReferrerClient.InstallReferrerResponse.OK) {
                        ReferrerDetails d = client.getInstallReferrer();
                        r.put("referrer", d.getInstallReferrer());
                    }
                    call.resolve(r);
                } catch (Exception e) {
                    call.reject("referrer", e);
                } finally {
                    client.endConnection();
                }
            }

            @Override
            public void onInstallReferrerServiceDisconnected() { /* bir sonraki açılışta yeniden denenir */ }
        });
    }
}
