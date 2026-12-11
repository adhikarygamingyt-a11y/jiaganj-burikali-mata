import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

let initialized = false;
let lastBackPress = 0;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function initAndroidBridge(onBackExitPrompt?: (msg: string) => void) {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (Capacitor.isNativePlatform()) {
    try {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#0b0608' });
    } catch {
      // ignore on unsupported WebViews
    }

    try {
      await SplashScreen.hide({ fadeOutDuration: 350 });
    } catch {
      // ignore if splash plugin unavailable
    }

    try {
      await CapApp.addListener('backButton', ({ canGoBack }) => {
        // Give open modals, lightboxes, chatbot, or overlays a chance to close first
        const ev = new CustomEvent('bkm:android-back', { cancelable: true });
        const notCancelled = window.dispatchEvent(ev);
        if (!notCancelled) return;

        if (canGoBack && window.location.pathname !== '/') {
          window.history.back();
          return;
        }
        if (window.location.pathname !== '/') {
          window.location.assign('/');
          return;
        }

        const now = Date.now();
        if (now - lastBackPress < 2000) {
          void CapApp.exitApp();
        } else {
          lastBackPress = now;
          onBackExitPrompt?.('Press back again to exit');
        }
      });
    } catch {
      // ignore listener errors
    }
  }
}

export async function getInitialOnlineState(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await Network.getStatus();
      return status.connected;
    } catch {
      // fall through to navigator.onLine
    }
  }
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export function subscribeNetworkStatus(cb: (connected: boolean) => void): () => void {
  const onOnline = () => cb(true);
  const onOffline = () => cb(false);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);

  let removeCapListener: (() => void) | null = null;
  if (Capacitor.isNativePlatform()) {
    void Network.addListener('networkStatusChange', (status) => {
      cb(status.connected);
    }).then((handle) => {
      removeCapListener = () => void handle.remove();
    }).catch(() => {});
  }

  return () => {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    removeCapListener?.();
  };
}
