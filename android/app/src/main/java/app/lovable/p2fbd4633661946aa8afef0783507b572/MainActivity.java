package app.lovable.p2fbd4633661946aa8afef0783507b572;

import android.os.Bundle;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.ImageView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private ImageView pipPanel;
    private Bitmap placeholder;
    private long lastFrameAt;
    private OnBackPressedCallback exitProtection;
    private final Handler pipHandler = new Handler(Looper.getMainLooper());
    private final Runnable staleCheck = new Runnable() {
        @Override public void run() {
            if (pipPanel != null && pipPanel.getVisibility() == View.VISIBLE) {
                if (SystemClock.elapsedRealtime() - lastFrameAt > 5000) pipPanel.setImageBitmap(placeholder);
                pipHandler.postDelayed(this, 1000);
            }
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MotorGuardPlugin.class);
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        exitProtection = new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (bridge != null) bridge.triggerWindowJSEvent("motorExitRequested", "{}");
            }
        };
        getOnBackPressedDispatcher().addCallback(this, exitProtection);
        pipPanel = new ImageView(this);
        pipPanel.setScaleType(ImageView.ScaleType.FIT_CENTER);
        pipPanel.setBackgroundColor(getColor(R.color.ic_launcher_background));
        pipPanel.setVisibility(View.GONE);
        addContentView(pipPanel, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    public void preparePip(Bitmap frame, Bitmap emptyFrame) {
        placeholder = emptyFrame;
        updatePipFrame(frame);
        pipPanel.setVisibility(View.VISIBLE);
        pipHandler.removeCallbacks(staleCheck);
        pipHandler.postDelayed(staleCheck, 1000);
    }

    public void setExitProtection(boolean enabled) {
        if (exitProtection != null) exitProtection.setEnabled(enabled);
    }

    public void updatePipFrame(Bitmap frame) {
        if (pipPanel == null || frame == null) return;
        lastFrameAt = SystemClock.elapsedRealtime();
        pipPanel.setImageBitmap(frame);
    }

    public void restoreDashboard() {
        if (pipPanel != null) pipPanel.setVisibility(View.GONE);
        pipHandler.removeCallbacks(staleCheck);
    }

    @Override
    public void onPictureInPictureModeChanged(boolean active, Configuration config) {
        super.onPictureInPictureModeChanged(active, config);
        if (!active) restoreDashboard();
        if (bridge != null) bridge.triggerWindowJSEvent("motorPipChanged", "{\"active\":" + active + "}");
    }

    @Override
    public void onDestroy() {
        pipHandler.removeCallbacks(staleCheck);
        super.onDestroy();
    }
}
