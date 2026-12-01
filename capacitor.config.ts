import type { CapacitorConfig } from '@capacitor/cli';

const useLiveReload = process.env.CAP_LIVE_RELOAD === 'true';

const config: CapacitorConfig = {
  appId: 'app.lovable.p2fbd4633661946aa8afef0783507b572',
  appName: 'Motor Protegido',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
  },
  ...(useLiveReload
    ? {
        server: {
          url: 'https://2fbd4633-6619-46aa-8afe-f0783507b572.lovableproject.com?forceHideBadge=true',
          cleartext: true,
        },
      }
    : {}),
};

export default config;