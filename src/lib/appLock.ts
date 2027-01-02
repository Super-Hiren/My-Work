export const APP_LOCK_STORAGE_KEY = 'myspace_os_app_lock_v1';

export interface AppLockConfig {
  enabled: boolean;
  salt: string; // base64
  pinHash: string; // base64 SHA-256(salt + ':' + pin)
  autoLockMinutes: number; // 0 = only on reload / manual lock
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function generateSaltBase64(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToBase64(bytes);
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export async function hashPinWithSalt(pin: string, saltBase64: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`myspace-pin:${saltBase64}:${pin}`);
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return bytesToBase64(new Uint8Array(digest));
  }
  // Fallback deterministic hash only for restricted non-secure test environments
  let h1 = 0x811c9dc5;
  for (let i = 0; i < data.length; i += 1) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fb_${(h1 >>> 0).toString(16)}`;
}

export function loadAppLockConfig(): AppLockConfig | null {
  try {
    const raw = localStorage.getItem(APP_LOCK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (
      parsed &&
      typeof parsed.enabled === 'boolean' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.pinHash === 'string' &&
      parsed.salt.length > 0 &&
      parsed.pinHash.length > 0
    ) {
      return {
        enabled: parsed.enabled,
        salt: parsed.salt,
        pinHash: parsed.pinHash,
        autoLockMinutes:
          typeof parsed.autoLockMinutes === 'number' && parsed.autoLockMinutes >= 0
            ? parsed.autoLockMinutes
            : 5,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAppLockConfig(config: AppLockConfig | null): void {
  try {
    if (!config) {
      localStorage.removeItem(APP_LOCK_STORAGE_KEY);
    } else {
      localStorage.setItem(APP_LOCK_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function setupAppLockPin(
  pin: string,
  autoLockMinutes: number = 5
): Promise<AppLockConfig> {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const salt = generateSaltBase64();
  const pinHash = await hashPinWithSalt(pin, salt);
  const config: AppLockConfig = {
    enabled: true,
    salt,
    pinHash,
    autoLockMinutes,
  };
  saveAppLockConfig(config);
  return config;
}

export async function verifyAppLockPin(
  pin: string,
  config: AppLockConfig | null = loadAppLockConfig()
): Promise<boolean> {
  if (!config || !config.enabled || !isValidPin(pin)) return false;
  const computed = await hashPinWithSalt(pin, config.salt);
  return computed === config.pinHash;
}

export function updateAppLockTimeout(autoLockMinutes: number): AppLockConfig | null {
  const existing = loadAppLockConfig();
  if (!existing) return null;
  const updated: AppLockConfig = {
    ...existing,
    autoLockMinutes: Math.max(0, autoLockMinutes),
  };
  saveAppLockConfig(updated);
  return updated;
}

export function disableAppLock(): void {
  saveAppLockConfig(null);
}
