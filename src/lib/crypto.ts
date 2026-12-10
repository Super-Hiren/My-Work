import type { EncryptedVaultRecord, VaultItem } from '../types/workspace';

const PBKDF2_ITERATIONS = 100000;
const VAULT_MAGIC = 'MYSPACE_VAULT_V1';

interface DecryptedVaultEnvelope {
  magic: string;
  items: VaultItem[];
}

function getCrypto(): Crypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is not available in this browser context.');
  }
  return globalThis.crypto;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const cryptoApi = getCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultItems(
  items: VaultItem[],
  password: string
): Promise<EncryptedVaultRecord> {
  const cryptoApi = getCrypto();
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);

  const envelope: DecryptedVaultEnvelope = {
    magic: VAULT_MAGIC,
    items,
  };
  const encoded = new TextEncoder().encode(JSON.stringify(envelope));
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );

  return {
    version: 1,
    algorithm: 'AES-GCM',
    kdf: 'PBKDF2',
    hash: 'SHA-256',
    iterations: PBKDF2_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuffer)),
    updatedAt: new Date().toISOString(),
  };
}

export async function decryptVaultItems(
  record: EncryptedVaultRecord,
  password: string
): Promise<VaultItem[]> {
  const cryptoApi = getCrypto();
  const salt = fromBase64(record.salt);
  const iv = fromBase64(record.iv);
  const ciphertext = fromBase64(record.ciphertext);
  const key = await deriveAesKey(password, salt, record.iterations || PBKDF2_ITERATIONS);

  try {
    const plainBuffer = await cryptoApi.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    const decoded = new TextDecoder().decode(plainBuffer);
    const parsed = JSON.parse(decoded) as DecryptedVaultEnvelope;
    if (!parsed || parsed.magic !== VAULT_MAGIC || !Array.isArray(parsed.items)) {
      throw new Error('Invalid vault payload.');
    }
    return parsed.items;
  } catch {
    throw new Error('Incorrect master password or corrupted vault data.');
  }
}

export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}

export function generateStrongPassword(options: PasswordGeneratorOptions): string {
  const cryptoApi = getCrypto();
  const pools: string[] = [];
  if (options.uppercase) pools.push('ABCDEFGHJKLMNPQRSTUVWXYZ');
  if (options.lowercase) pools.push('abcdefghijkmnopqrstuvwxyz');
  if (options.numbers) pools.push('23456789');
  if (options.symbols) pools.push('!@#$%^&*()-_=+[]{}');

  if (pools.length === 0) {
    pools.push('abcdefghijkmnopqrstuvwxyz23456789');
  }

  const allChars = pools.join('');
  const length = Math.max(8, Math.min(64, options.length));
  const result: string[] = [];

  // Guarantee at least one character from each selected character set
  for (const pool of pools) {
    const rand = new Uint32Array(1);
    cryptoApi.getRandomValues(rand);
    result.push(pool[rand[0] % pool.length]);
  }

  while (result.length < length) {
    const rand = new Uint32Array(1);
    cryptoApi.getRandomValues(rand);
    result.push(allChars[rand[0] % allChars.length]);
  }

  // Fisher-Yates shuffle using crypto.getRandomValues
  for (let i = result.length - 1; i > 0; i--) {
    const rand = new Uint32Array(1);
    cryptoApi.getRandomValues(rand);
    const j = rand[0] % (i + 1);
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }

  return result.join('');
}
