import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { GlobalErrorBoundary } from './components/ui/GlobalErrorBoundary.tsx';
import { applyPerformanceClassesToDocument } from './utils/devicePerformance';
import './index.css';
import 'katex/dist/katex.min.css';

// Detect device hardware tier early so CSS & WebGL defaults adapt before first paint
applyPerformanceClassesToDocument();

// Register PWA service worker in production; clear stale workers in development so Vite never serves cached HTML/JS
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    try {
      registerSW({
        immediate: true,
        onRegisterError(error) {
          console.warn('[PWA] Service worker registration skipped:', error);
        },
      });
    } catch (swErr) {
      console.warn('[PWA] Service worker initialization error:', swErr);
    }
  } else {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        if (regs.length > 0) {
          regs.forEach((r) => r.unregister().catch(() => {}));
        }
      })
      .catch(() => {});
    if (typeof caches !== 'undefined') {
      caches
        .keys()
        .then((keys) => {
          keys
            .filter((k) => k.includes('workbox') || k.includes('precache'))
            .forEach((k) => caches.delete(k).catch(() => {}));
        })
        .catch(() => {});
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const key = 'jee_preload_reload_once';
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        event.preventDefault();
        window.location.reload();
      }
    } catch {
      // Ignore storage errors in sandboxed iframes
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const msg = String(event.reason?.message || event.reason || '');
    // Ignore benign abort/HMR/autoplay promise rejections in embedded environments
    if (
      event.reason?.name === 'AbortError' ||
      /aborted|NotAllowedError|ResizeObserver|WebSocket/i.test(msg)
    ) {
      event.preventDefault();
    } else {
      console.warn('[Physics Studio] Caught unhandled promise rejection:', event.reason);
      event.preventDefault();
    }
  });
}

const rootElement = document.getElementById('root');
if (rootElement) {
  try {
    createRoot(rootElement).render(
      <StrictMode>
        <GlobalErrorBoundary variant="fullscreen" label="JEE 3D Physics Studio">
          <ThemeProvider>
            <App />
          </ThemeProvider>
        </GlobalErrorBoundary>
      </StrictMode>,
    );
    try {
      sessionStorage.removeItem('jee_preload_reload_once');
    } catch {}
    // Ensure initial HTML preloader is cleanly removed once React starts mounting
    const preloader = document.getElementById('app-preloader');
    if (preloader) {
      preloader.remove();
    }
  } catch (mountErr) {
    console.error('[Physics Studio] Failed to mount root application:', mountErr);
  }
}
