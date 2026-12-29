package mwk.rotracker;

import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "KwachaWidget")
public class KwachaWidgetPlugin extends Plugin {

    @PluginMethod
    public void set(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences("kwacha_widget", Context.MODE_PRIVATE)
            .edit().putString("balance", call.getString("balance", "")).apply();
        KwachaWidget.refresh(c);
        call.resolve();
    }

    @PluginMethod
    public void consume(PluginCall call) {
        Intent i = getActivity().getIntent();
        String action = i == null ? null : i.getStringExtra("kwacha");
        if (i != null && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) action = null;
        if (i != null) i.removeExtra("kwacha");
        JSObject out = new JSObject();
        out.put("action", action == null ? "" : action);
        call.resolve(out);
    }
}
