import { useEffect, useRef } from 'react';

const CHANNEL_NAME = 'arthx_live_sync';
const STORAGE_KEY = 'arthx_stock_sync_ts';
const CUSTOM_EVENT = 'arthx:stock-sync';

let channel = null;
function getChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!channel) {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return channel;
}

/**
 * Broadcasts that stock prices / listings changed so all open Admin, Broker,
 * User, and Public views refresh immediately across tabs (same browser).
 */
export function notifyStockDataChanged(detail = {}) {
  if (typeof window === 'undefined') return;
  const payload = { ...detail, ts: Date.now(), nonce: Math.random().toString(36).slice(2) };

  try {
    getChannel()?.postMessage(payload);
  } catch {
    // ignore
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }

  try {
    window.dispatchEvent(new CustomEvent(CUSTOM_EVENT, { detail: payload }));
  } catch {
    // ignore
  }
}

/**
 * Keeps a view synchronized with backend stock price updates via:
 * 1) Instant cross-tab BroadcastChannel + localStorage events
 * 2) Same-tab custom events
 * 3) Window focus / tab visibilitychange refresh
 * 4) Lightweight silent background polling (default 5s) for cross-device sync
 */
export function useLiveSync(onRefresh, { intervalMs = 5000, enabled = true } = {}) {
  const cbRef = useRef(onRefresh);
  const inFlightRef = useRef(false);

  useEffect(() => {
    cbRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;

    const trigger = () => {
      if (inFlightRef.current) return;
      const fn = cbRef.current;
      if (typeof fn !== 'function') return;
      try {
        const result = fn();
        if (result && typeof result.finally === 'function') {
          inFlightRef.current = true;
          result.finally(() => {
            inFlightRef.current = false;
          });
        }
      } catch {
        inFlightRef.current = false;
      }
    };

    const bc = getChannel();
    const onMessage = () => trigger();
    if (bc) bc.addEventListener('message', onMessage);

    const onStorage = (event) => {
      if (event.key === STORAGE_KEY) trigger();
    };
    const onCustom = () => trigger();
    const onFocus = () => trigger();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') trigger();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener(CUSTOM_EVENT, onCustom);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    const timer =
      intervalMs > 0
        ? window.setInterval(() => {
            if (document.visibilityState === 'visible') trigger();
          }, intervalMs)
        : null;

    return () => {
      if (bc) bc.removeEventListener('message', onMessage);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(CUSTOM_EVENT, onCustom);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      if (timer) window.clearInterval(timer);
    };
  }, [intervalMs, enabled]);
}
