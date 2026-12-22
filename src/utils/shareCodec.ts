import { PigmentId } from '../types/xiaoHan';

const PIGMENT_IDS: readonly (PigmentId | null)[] = [
  null,
  'red',
  'pink',
  'yellow',
  'purple',
  'white',
];

const PIGMENT_TO_DIGIT: Record<string, bigint> = {
  red: 1n,
  pink: 2n,
  yellow: 3n,
  purple: 4n,
  white: 5n,
};

const TOTAL_PETALS = 81;
const BYTE_LENGTH = 27; // ceil(log2(6^81) / 8) = 27 bytes -> 36 base64url chars
const MAX_VALUE = 6n ** BigInt(TOTAL_PETALS);
const CODE_PATTERN = /^[A-Za-z0-9_-]{36}$/;

const B64_URL_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const B64_URL_LOOKUP: Record<string, number> = (() => {
  const map: Record<string, number> = {};
  for (let i = 0; i < B64_URL_CHARS.length; i++) {
    map[B64_URL_CHARS[i]] = i;
  }
  return map;
})();

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += B64_URL_CHARS[(triple >> 18) & 63];
    out += B64_URL_CHARS[(triple >> 12) & 63];
    out += B64_URL_CHARS[(triple >> 6) & 63];
    out += B64_URL_CHARS[triple & 63];
  }
  return out;
}

function base64UrlToBytes(code: string): Uint8Array | null {
  if (!CODE_PATTERN.test(code)) return null;
  const bytes = new Uint8Array(BYTE_LENGTH);
  let outIdx = 0;
  for (let i = 0; i < code.length; i += 4) {
    const c0 = B64_URL_LOOKUP[code[i]];
    const c1 = B64_URL_LOOKUP[code[i + 1]];
    const c2 = B64_URL_LOOKUP[code[i + 2]];
    const c3 = B64_URL_LOOKUP[code[i + 3]];
    if (c0 === undefined || c1 === undefined || c2 === undefined || c3 === undefined) {
      return null;
    }
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    bytes[outIdx++] = (triple >> 16) & 255;
    bytes[outIdx++] = (triple >> 8) & 255;
    bytes[outIdx++] = triple & 255;
  }
  return bytes;
}

/**
 * Encodes all 81 petal pigment selections into a deterministic 36-char URL-safe token.
 */
export function encodePetalsToCode(
  petals: ReadonlyArray<{ coloredBy: PigmentId | null }>
): string {
  let value = 0n;
  for (let i = TOTAL_PETALS - 1; i >= 0; i--) {
    const p = petals[i];
    const digit = p && p.coloredBy ? PIGMENT_TO_DIGIT[p.coloredBy] ?? 0n : 0n;
    value = value * 6n + digit;
  }

  const bytes = new Uint8Array(BYTE_LENGTH);
  let remaining = value;
  for (let i = BYTE_LENGTH - 1; i >= 0; i--) {
    bytes[i] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }

  return bytesToBase64Url(bytes);
}

/**
 * Decodes a 36-char URL-safe artwork token back into 81 petal pigment selections.
 * Returns null if the token is malformed or out of range.
 */
export function decodeCodeToPigments(code: string | null | undefined): (PigmentId | null)[] | null {
  if (!code || typeof code !== 'string') return null;
  const trimmed = code.trim();
  const bytes = base64UrlToBytes(trimmed);
  if (!bytes) return null;

  let value = 0n;
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8n) | BigInt(bytes[i]);
  }
  if (value >= MAX_VALUE) return null;

  const result: (PigmentId | null)[] = new Array(TOTAL_PETALS);
  for (let i = 0; i < TOTAL_PETALS; i++) {
    const digit = Number(value % 6n);
    value /= 6n;
    result[i] = PIGMENT_IDS[digit] ?? null;
  }
  return result;
}
