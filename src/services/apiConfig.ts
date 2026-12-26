const DEFAULT_HOSTED_BACKEND =
  'https://ais-pre-3mntvlzntmqeeyeq2u35ui-628138878695.asia-southeast1.run.app';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (configured && configured.trim()) {
    return configured.replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined') {
    const isCapacitorShell =
      window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:' ||
      Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

    if (isCapacitorShell) {
      return DEFAULT_HOSTED_BACKEND;
    }
  }

  return '';
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalized}`;
}

export function wsUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (base) {
    return `${base.replace(/^http/i, 'ws')}${normalized}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${normalized}`;
}
