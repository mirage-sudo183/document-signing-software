/**
 * Encryption utilities using Web Crypto API
 * AES-256-GCM encryption/decryption for client-side document security
 */

// IV length for AES-GCM (12 bytes is recommended)
const IV_LENGTH = 12;

/**
 * Generate a random AES-256 encryption key
 */
export async function generateEncryptionKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    {
      name: 'AES-GCM',
      length: 256,
    },
    true, // extractable - needed for export
    ['encrypt', 'decrypt']
  );
}

/**
 * Export key to base64 string (for URL fragment sharing)
 */
export async function exportKey(key: CryptoKey): Promise<string> {
  const rawKey = await crypto.subtle.exportKey('raw', key);
  const keyBytes = new Uint8Array(rawKey);
  return btoa(String.fromCharCode(...keyBytes));
}

/**
 * Import key from base64 string
 */
export async function importKey(keyString: string): Promise<CryptoKey> {
  const keyBytes = Uint8Array.from(atob(keyString), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    'raw',
    keyBytes,
    {
      name: 'AES-GCM',
      length: 256,
    },
    true,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt data with AES-256-GCM
 * @param data - The data to encrypt as ArrayBuffer
 * @param key - The encryption key
 * @returns Object containing ciphertext and initialization vector
 */
export async function encryptData(
  data: ArrayBuffer,
  key: CryptoKey
): Promise<{ ciphertext: ArrayBuffer; iv: Uint8Array }> {
  // Generate random IV for each encryption
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));

  const ciphertext = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    data
  );

  return { ciphertext, iv };
}

/**
 * Decrypt data with AES-256-GCM
 * @param ciphertext - The encrypted data
 * @param iv - The initialization vector used during encryption
 * @param key - The decryption key
 * @returns Decrypted data as ArrayBuffer
 */
export async function decryptData(
  ciphertext: ArrayBuffer,
  iv: Uint8Array,
  key: CryptoKey
): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv as Uint8Array<ArrayBuffer>,
    },
    key,
    ciphertext
  );
}

/**
 * Generate SHA-256 hash of data
 * @param data - The data to hash
 * @returns Hex-encoded hash string
 */
export async function hashData(data: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = new Uint8Array(hashBuffer);
  return Array.from(hashArray)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Combine IV and ciphertext into single buffer for storage
 * Format: [IV_LENGTH (1 byte)][IV (IV_LENGTH bytes)][ciphertext]
 * @param ciphertext - The encrypted data
 * @param iv - The initialization vector
 * @returns Packed ArrayBuffer
 */
export function packEncryptedData(
  ciphertext: ArrayBuffer,
  iv: Uint8Array
): ArrayBuffer {
  const packed = new Uint8Array(1 + iv.length + ciphertext.byteLength);

  // First byte: IV length
  packed[0] = iv.length;

  // Next bytes: IV
  packed.set(iv, 1);

  // Remaining bytes: ciphertext
  packed.set(new Uint8Array(ciphertext), 1 + iv.length);

  return packed.buffer;
}

/**
 * Extract IV and ciphertext from packed buffer
 * @param packed - The packed ArrayBuffer
 * @returns Object containing ciphertext and iv
 */
export function unpackEncryptedData(
  packed: ArrayBuffer
): { ciphertext: ArrayBuffer; iv: Uint8Array } {
  const packedArray = new Uint8Array(packed);

  // First byte is IV length
  const ivLength = packedArray[0];

  // Extract IV - create a new Uint8Array from the slice
  const iv = new Uint8Array(packedArray.slice(1, 1 + ivLength));

  // Extract ciphertext
  const ciphertext = packedArray.slice(1 + ivLength).buffer;

  return { ciphertext, iv };
}

/**
 * Utility: Convert ArrayBuffer to base64 string
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * Utility: Convert base64 string to ArrayBuffer
 */
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * High-level: Encrypt data and return packed buffer with key
 * Convenience function that combines key generation, encryption, and packing
 */
export async function encryptDocument(
  data: ArrayBuffer
): Promise<{ encryptedData: ArrayBuffer; key: CryptoKey; keyString: string }> {
  const key = await generateEncryptionKey();
  const keyString = await exportKey(key);
  const { ciphertext, iv } = await encryptData(data, key);
  const encryptedData = packEncryptedData(ciphertext, iv);

  return { encryptedData, key, keyString };
}

/**
 * High-level: Decrypt packed buffer with key string
 * Convenience function that combines key import, unpacking, and decryption
 */
export async function decryptDocument(
  encryptedData: ArrayBuffer,
  keyString: string
): Promise<ArrayBuffer> {
  const key = await importKey(keyString);
  const { ciphertext, iv } = unpackEncryptedData(encryptedData);
  return decryptData(ciphertext, iv, key);
}
