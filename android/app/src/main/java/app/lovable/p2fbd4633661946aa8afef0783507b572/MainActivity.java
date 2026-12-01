package app.lovable.p2fbd4633661946aa8afef0783507b572;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MotorGuardPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
