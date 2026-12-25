import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * Configures native Android/iOS status bar styling when running inside Capacitor.
 */
export async function initNativeChrome(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setStyle({ style: Style.Light });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#07130f' });
    }
  } catch {
    // Ignore on platforms where StatusBar plugin is unavailable
  }
}
