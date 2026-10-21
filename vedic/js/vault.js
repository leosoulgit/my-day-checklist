/*
 * Encrypted local vault.
 * - Passphrase → PBKDF2-SHA256 (600,000 iterations, random 16-byte salt) → AES-256-GCM key.
 * - The key is non-extractable and lives only in memory while unlocked.
 * - Only ciphertext is ever written to localStorage. There is no server and no recovery:
 *   if the passphrase is lost, the data is unrecoverable by anyone.
 */
(function (G) {
  'use strict';
  const STORE = 'vedic.vault.v1';
  const ITER = 600000;
  const AAD = new TextEncoder().encode('vedic-vault-v1');
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));

  let key = null;
  let data = null;
  let meta = null;

  function storage() {
    try { return G.localStorage; } catch (e) { return null; }
  }

  async function deriveKey(pass, salt, iter) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function encryptBlob() {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, enc.encode(JSON.stringify(data)));
    return JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter: meta.iter, salt: meta.salt, iv: b64(iv), ct: b64(ct) });
  }

  const Vault = {
    exists() { const s = storage(); return !!(s && s.getItem(STORE)); },
    isUnlocked() { return !!key; },
    get data() { return data; },

    async create(pass) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      key = await deriveKey(pass, salt, ITER);
      meta = { iter: ITER, salt: b64(salt) };
      data = { profiles: [], settings: {} };
      await this.save();
    },

    async unlock(pass, blobText) {
      const raw = blobText || (storage() && storage().getItem(STORE));
      if (!raw) throw new Error('No vault found');
      const blob = JSON.parse(raw);
      if (blob.v !== 1) throw new Error('Unsupported vault version');
      const k = await deriveKey(pass, unb64(blob.salt), blob.iter);
      let plain;
      try {
        plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv), additionalData: AAD }, k, unb64(blob.ct));
      } catch (e) {
        throw new Error('Wrong passphrase (or the vault was tampered with)');
      }
      key = k;
      meta = { iter: blob.iter, salt: blob.salt };
      data = JSON.parse(dec.decode(plain));
      data.profiles = data.profiles || [];
      data.settings = data.settings || {};
      if (blobText) await this.save();
    },

    async save() {
      if (!key) throw new Error('Vault is locked');
      const s = storage();
      if (!s) throw new Error('Browser storage is unavailable — use “Export backup” to keep your data');
      s.setItem(STORE, await encryptBlob());
    },

    async changePassphrase(next) {
      if (!key) throw new Error('Vault is locked');
      const salt = crypto.getRandomValues(new Uint8Array(16));
      key = await deriveKey(next, salt, ITER);
      meta = { iter: ITER, salt: b64(salt) };
      await this.save();
    },

    lock() { key = null; data = null; meta = null; },

    exportBlob() { const s = storage(); return s && s.getItem(STORE); },

    wipe() { const s = storage(); if (s) s.removeItem(STORE); this.lock(); },
  };

  G.Vault = Vault;
})(typeof globalThis !== 'undefined' ? globalThis : window);
