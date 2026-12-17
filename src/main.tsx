import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

// Only register PWA service worker if running in top-level window (not inside iframe or sandbox)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const isTopWindow = (() => {
    try {
      return window.self === window.top;
    } catch {
      return false; // Cross-origin iframe
    }
  })();

  if (isTopWindow) {
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          void updateSW(true);
        },
        onRegisterError(error: unknown) {
          console.warn('[VoiceForge PWA] Service worker registration deferred or failed:', error);
        },
      });
    } catch (err: unknown) {
      console.warn('[VoiceForge PWA] Service worker registration skipped:', err);
    }
  } else {
    // Inside preview iframes, ensure no previously registered SW serves a stale cached shell
    try {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          for (const reg of registrations) {
            void reg.unregister();
          }
        })
        .catch(() => {});
      if ('caches' in window) {
        void caches
          .keys()
          .then((keys) => {
            for (const key of keys) {
              if (key.includes('workbox') || key.includes('voiceforge-pages')) {
                void caches.delete(key);
              }
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore iframe storage restrictions
    }
  }
}

const rootElement = document.getElementById('root');
if (rootElement) {
  try {
    createRoot(rootElement).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>,
    );
  } catch (err: unknown) {
    console.error('[VoiceForge] Failed to render root component:', err);
    rootElement.innerHTML = `
      <div style="padding: 24px; background: #090C12; color: #F87171; font-family: sans-serif; height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center;">
        <h2 style="font-size: 20px; font-weight: bold; margin-bottom: 8px;">VoiceForge Studio Initialization Error</h2>
        <p style="font-size: 14px; color: #94A3B8; max-width: 480px; text-align: center; margin-bottom: 16px;">${err instanceof Error ? err.message : String(err)}</p>
        <button onclick="window.location.reload()" style="background: #F59E0B; color: #030712; border: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; cursor: pointer;">Reload Studio</button>
      </div>
    `;
  }
} else {
  console.error('[VoiceForge] Failed to find root element #root');
}
