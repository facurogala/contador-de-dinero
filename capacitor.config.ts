import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.contadordinero.app',
  appName: 'Contador de Dinero',
  webDir: 'dist',
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#0b0c0c',
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#141516',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#141516',
  },
};

export default config;
