import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.hiren.myspaceos',
  appName: 'MySpace OS',
  webDir: 'dist',
  server: {
    url: 'https://dashcrft.netlify.app',
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0f172a',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_myspace',
      iconColor: '#4f46e5',
    },
  },
};

export default config;
