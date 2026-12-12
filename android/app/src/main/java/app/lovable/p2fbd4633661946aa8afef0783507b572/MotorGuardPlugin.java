package app.lovable.p2fbd4633661946aa8afef0783507b572;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.view.WindowManager;
import android.util.Rational;
import android.util.Base64;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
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
    public void getAppVersion(PluginCall call) {
        try {
            android.content.pm.PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            JSObject result = new JSObject();
            result.put("versionName", info.versionName);
            result.put("versionCode", Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? info.getLongVersionCode() : info.versionCode);
            call.resolve(result);
        } catch (Exception e) { call.reject("Não foi possível ler a versão instalada"); }
    }

    @PluginMethod
    public void openApk(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.matches("https://github\\.com/neympm-gif/motor-mind-diagnostic/releases/download/android-[0-9]+/motor-protegido-[0-9]+\\.apk")) {
            call.reject("Download não autorizado"); return;
        }
        Activity activity = getActivity();
        if (activity == null) { call.reject("Activity unavailable"); return; }
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)));
                call.resolve();
            } catch (Exception e) { call.reject("Não foi possível abrir o download"); }
        });
    }

    @PluginMethod
    public void setScreenAwake(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) { call.reject("Activity unavailable"); return; }
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        activity.runOnUiThread(() -> {
            if (enabled) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @PluginMethod
    public void setExitProtection(PluginCall call) {
        Activity activity = getActivity();
        if (!(activity instanceof MainActivity)) { call.reject("Activity unavailable"); return; }
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        activity.runOnUiThread(() -> {
            ((MainActivity) activity).setExitProtection(enabled);
            call.resolve();
        });
    }

    @PluginMethod
    public void finishApp(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) { call.reject("Activity unavailable"); return; }
        activity.runOnUiThread(() -> {
            activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
            activity.finishAndRemoveTask();
        });
    }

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
    public void updatePipFrame(PluginCall call) {
        Activity activity = getActivity();
        Bitmap frame = decodeFrame(call.getString("frame", ""));
        if (activity instanceof MainActivity && frame != null) {
            activity.runOnUiThread(() -> ((MainActivity) activity).updatePipFrame(frame));
        }
        call.resolve();
    }

    private Bitmap decodeFrame(String frame) {
        if (frame == null || !frame.startsWith("data:image/png;base64,") || frame.length() > 1000000) return null;
        try {
            byte[] bytes = Base64.decode(frame.substring(frame.indexOf(',') + 1), Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (Exception e) { return null; }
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
                Bitmap frame = decodeFrame(call.getString("frame", ""));
                Bitmap placeholder = decodeFrame(call.getString("placeholder", ""));
                if (!(activity instanceof MainActivity) || frame == null || placeholder == null) {
                    ret.put("entered", false);
                    call.resolve(ret);
                    return;
                }
                ((MainActivity) activity).preparePip(frame, placeholder);
                PictureInPictureParams params = new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(7, 5))
                    .build();
                boolean ok = activity.enterPictureInPictureMode(params);
                if (!ok) ((MainActivity) activity).restoreDashboard();
                ret.put("entered", ok);
                call.resolve(ret);
            } catch (Exception e) {
                if (activity instanceof MainActivity) ((MainActivity) activity).restoreDashboard();
                ret.put("entered", false);
                call.resolve(ret);
            }
        });
    }
}