import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.taviswhite.KappaKonnect',
  appName: 'KappaKonnect',
  webDir: 'dist',
  // Same as the launch screen, so nothing flashes white while the app starts.
  backgroundColor: '#000000',
};

export default config;
