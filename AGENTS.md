# Architecture
- Keep Bluetooth connections single-flight and cancel retry timers on intentional disconnect or unmount to avoid duplicate reader sessions.
- Gate telemetry and alarms on fresh real readings or explicitly enabled session-only simulation; never infer parked status from missing speed data.
- Use OBD mode 09 VIN only for vehicle identity; let users supply model names because standard OBD does not reliably return make/model.
- Start opt-in PiP from the explicit Connect tap, independently of Bluetooth pairing; browser user activation expires during pairing and PiP failure must not prevent connection.
- Bundle the Android APK from local `dist/` by default (`capacitor.config.ts`) so the app runs offline in the vehicle; enable sandbox live-reload only via `CAP_LIVE_RELOAD=true`.
- On native Android, route BLE through `@capacitor-community/bluetooth-le`, PiP through `Activity.enterPictureInPictureMode`, and background monitoring/alarms through `MonitorService` (`MotorGuardPlugin`) so reconnects and alarms survive WebView limits and screen lock.