package app.lovable.p2fbd4633661946aa8afef0783507b572;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Rational;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MotorGuard")
public class MotorGuardPlugin extends Plugin {

    @PluginMethod
    public void startMonitor(PluginCall call) {
        Context ctx = getContext();
        Activity activity = getActivity();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && activity != null) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(activity, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 9001);
            }
        }
        Intent intent = new Intent(ctx, MonitorService.class);
        intent.setAction(MonitorService.ACTION_START);
        intent.putExtra(MonitorService.EXTRA_TITLE, call.getString("title", "Motor Protegido"));
        intent.putExtra(MonitorService.EXTRA_TEXT, call.getString("text", "Vigiando temperatura do motor"));
        ContextCompat.startForegroundService(ctx, intent);
        call.resolve();
    }

    @PluginMethod
    public void updateMonitor(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, MonitorService.class);
        intent.setAction(MonitorService.ACTION_UPDATE);
        intent.putExtra(MonitorService.EXTRA_TITLE, call.getString("title", "Motor Protegido"));
        intent.putExtra(MonitorService.EXTRA_TEXT, call.getString("text", "Vigiando temperatura do motor"));
        ctx.startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void stopMonitor(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, MonitorService.class);
        intent.setAction(MonitorService.ACTION_STOP);
        ctx.startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void playAlarm(PluginCall call) {
        String kind = call.getString("kind", "critical");
        MonitorService.playAlarmTone("critical".equals(kind));
        call.resolve();
    }

    @PluginMethod
    public void enterPip(PluginCall call) {
        Activity activity = getActivity();
        JSObject ret = new JSObject();
        if (activity == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            ret.put("entered", false);
            call.resolve(ret);
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                PictureInPictureParams params = new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(16, 10))
                    .build();
                boolean ok = activity.enterPictureInPictureMode(params);
                ret.put("entered", ok);
                call.resolve(ret);
            } catch (Exception e) {
                ret.put("entered", false);
                call.resolve(ret);
            }
        });
    }
}