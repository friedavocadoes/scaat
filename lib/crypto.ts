import type { MessagePayload } from "@/lib/types";

/**
 * End-to-end encryption primitives, implemented with the Web Crypto API.
 *
 * Identity: RSA-OAEP (2048-bit, SHA-256) keypair.
 * At rest:  the private key JWK is encrypted with AES-GCM-256 using a key
 *           derived from the user's 6-digit PIN via PBKDF2-SHA256 (100k reps).
 * Rooms:    random AES-GCM-256 room key, RSA-OAEP-wrapped per member.
 * Messages: AES-GCM-256 with a fresh 12-byte IV per message.
 */

const RSA_ALGORITHM: RsaHashedKeyGenParams = {
  name: "RSA-OAEP",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256",
};

const RSA_IMPORT: RsaHashedImportParams = { name: "RSA-OAEP", hash: "SHA-256" };
const PBKDF2_ITERATIONS = 100_000;

function subtle(): SubtleCrypto {
  if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) {
    throw new Error("Web Crypto is not available in this browser");
  }
  return globalThis.crypto.subtle;
}

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function bytesToBase64(value: ArrayBuffer | Uint8Array): string {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

export async function generateIdentityKeyPair(): Promise<CryptoKeyPair> {
  return subtle().generateKey(RSA_ALGORITHM, true, ["encrypt", "decrypt"]);
}

export async function exportPublicKeyJwk(
  publicKey: CryptoKey,
): Promise<JsonWebKey> {
  return subtle().exportKey("jwk", publicKey);
}

export async function importPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return subtle().importKey("jwk", jwk, RSA_IMPORT, false, ["encrypt"]);
}

async function derivePinKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await subtle().importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle().deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Wraps the private key with a PIN-derived key. Returns base64(iv + ciphertext) and salt. */
export async function wrapPrivateKeyWithPin(
  privateKey: CryptoKey,
  pin: string,
): Promise<{ encryptedPrivateKey: string; salt: string }> {
  const jwk = await subtle().exportKey("jwk", privateKey);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const kek = await derivePinKey(pin, salt);
  const ciphertext = await subtle().encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    kek,
    new TextEncoder().encode(JSON.stringify(jwk)),
  );
  return {
    encryptedPrivateKey: bytesToBase64(
      concatBytes(iv, new Uint8Array(ciphertext)),
    ),
    salt: bytesToBase64(salt),
  };
}

export async function unwrapPrivateKeyWithPin(
  encryptedPrivateKey: string,
  saltBase64: string,
  pin: string,
): Promise<CryptoKey> {
  const salt = base64ToBytes(saltBase64);
  const packed = base64ToBytes(encryptedPrivateKey);
  const iv = packed.slice(0, 12);
  const ciphertext = packed.slice(12);
  const kek = await derivePinKey(pin, salt);
  let jwkJson: string;
  try {
    const plaintext = await subtle().decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      kek,
      ciphertext as BufferSource,
    );
    jwkJson = new TextDecoder().decode(plaintext);
  } catch {
    throw new Error("Incorrect PIN");
  }
  const jwk = JSON.parse(jwkJson) as JsonWebKey;
  return subtle().importKey("jwk", jwk, RSA_IMPORT, false, ["decrypt"]);
}

/**
 * After wrapping the private key for storage, replace the extractable key in
 * memory with a non-extractable one so raw key material cannot be read back.
 */
export async function hardenPrivateKey(privateKey: CryptoKey): Promise<CryptoKey> {
  const jwk = await subtle().exportKey("jwk", privateKey);
  return subtle().importKey("jwk", jwk, RSA_IMPORT, false, ["decrypt"]);
}

export async function generateRoomKey(): Promise<CryptoKey> {
  return subtle().generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
}

export async function exportRoomKey(roomKey: CryptoKey): Promise<string> {
  return bytesToBase64(await subtle().exportKey("raw", roomKey));
}

export async function importRoomKey(rawBase64: string): Promise<CryptoKey> {
  return subtle().importKey(
    "raw",
    base64ToBytes(rawBase64) as BufferSource,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

export async function wrapRoomKeyFor(
  roomKey: CryptoKey,
  recipientPublicKeyJwk: JsonWebKey,
): Promise<string> {
  const raw = await subtle().exportKey("raw", roomKey);
  const publicKey = await importPublicKey(recipientPublicKeyJwk);
  const wrapped = await subtle().encrypt({ name: "RSA-OAEP" }, publicKey, raw);
  return bytesToBase64(wrapped);
}

export async function unwrapRoomKey(
  wrappedBase64: string,
  privateKey: CryptoKey,
): Promise<CryptoKey> {
  const raw = await subtle().decrypt(
    { name: "RSA-OAEP" },
    privateKey,
    base64ToBytes(wrappedBase64) as BufferSource,
  );
  return subtle().importKey("raw", raw, { name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptMessagePayload(
  roomKey: CryptoKey,
  payload: MessagePayload,
): Promise<{ ciphertext: string; iv: string }> {
  const iv = randomBytes(12);
  const ciphertext = await subtle().encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    roomKey,
    new TextEncoder().encode(JSON.stringify(payload)),
  );
  return { ciphertext: bytesToBase64(ciphertext), iv: bytesToBase64(iv) };
}

export async function decryptMessagePayload(
  roomKey: CryptoKey,
  ciphertext: string,
  iv: string,
): Promise<MessagePayload> {
  const plaintext = await subtle().decrypt(
    { name: "AES-GCM", iv: base64ToBytes(iv) as BufferSource },
    roomKey,
    base64ToBytes(ciphertext) as BufferSource,
  );
  return JSON.parse(new TextDecoder().decode(plaintext)) as MessagePayload;
}
