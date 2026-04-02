export type BaleThemeParams = {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
  header_bg_color?: string;
  bottom_bar_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  section_separator_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
};

export type BaleWebApp = {
  initData: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name: string;
      username?: string;
      allows_write_to_pm?: boolean;
    };
  };
  themeParams?: BaleThemeParams;
  colorScheme?: 'light' | 'dark';
  isMiniAppSupported?: boolean;
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  requestContact?: (
    callback?: (shared: boolean, phoneNumber?: string) => void,
  ) => void;
};

declare global {
  interface Window {
    Bale?: {
      WebApp?: BaleWebApp;
    };
    BaleWebApp?: {
      postEvent?: (eventName: string, payload: string) => void;
    };
  }
}

function hasMiniAppLaunchParams() {
  const launchState = `${window.location.search}&${window.location.hash}`;
  return /tgWebApp(?:Platform|Version|Data|StartParam)=/i.test(launchState);
}

function hasNativeBaleBridge() {
  return typeof window.BaleWebApp?.postEvent === 'function';
}

export function getBaleWebApp() {
  const webApp = window.Bale?.WebApp ?? null;
  if (!webApp) {
    return null;
  }

  if (webApp.isMiniAppSupported || hasMiniAppLaunchParams() || hasNativeBaleBridge()) {
    return webApp;
  }

  return null;
}

export function applyBaleTheme(webApp: BaleWebApp | null) {
  if (!webApp?.themeParams) {
    return;
  }

  const root = document.documentElement;
  const themeEntries = Object.entries(webApp.themeParams);
  themeEntries.forEach(([key, value]) => {
    if (!value) {
      return;
    }

    root.style.setProperty(`--bale-${key.replace(/_/g, '-')}`, value);
  });

  root.dataset.colorScheme = webApp.colorScheme ?? 'light';
}

export function initializeBaleMiniApp() {
  const webApp = getBaleWebApp();
  if (!webApp) {
    return null;
  }

  try {
    applyBaleTheme(webApp);
    webApp.ready();
    webApp.expand();
    webApp.enableClosingConfirmation?.();
    webApp.setHeaderColor?.('bg_color');
    return webApp;
  } catch {
    return null;
  }
}

export function requestBalePhoneNumber() {
  const webApp = getBaleWebApp();
  if (!webApp?.requestContact) {
    return Promise.resolve<string | null>(null);
  }

  return new Promise<string | null>((resolve) => {
    webApp.requestContact?.((shared, phoneNumber) => {
      if (!shared || !phoneNumber) {
        resolve(null);
        return;
      }
      resolve(phoneNumber);
    });
  });
}

export function buildExternalBrowserUrl(currentUrl = window.location.href) {
  const nextUrl = new URL(currentUrl, window.location.origin);

  Array.from(nextUrl.searchParams.keys()).forEach((key) => {
    if (/^tgWebApp/i.test(key)) {
      nextUrl.searchParams.delete(key);
    }
  });

  const currentHash = nextUrl.hash.startsWith('#')
    ? nextUrl.hash.slice(1)
    : nextUrl.hash;

  if (currentHash) {
    const hashParams = new URLSearchParams(currentHash);
    let hashChanged = false;

    Array.from(hashParams.keys()).forEach((key) => {
      if (/^tgWebApp/i.test(key)) {
        hashParams.delete(key);
        hashChanged = true;
      }
    });

    if (hashChanged) {
      const normalizedHash = hashParams.toString();
      nextUrl.hash = normalizedHash ? `#${normalizedHash}` : '';
    }
  }

  return nextUrl.toString();
}

export function openInBaleExternalBrowser(url: string) {
  const webApp = getBaleWebApp();
  if (!webApp?.openLink) {
    return false;
  }

  try {
    webApp.openLink(url);
    return true;
  } catch {
    return false;
  }
}
