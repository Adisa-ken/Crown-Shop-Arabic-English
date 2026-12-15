import type { TesterPasscode } from '../types';

const PASSCODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type TesterPasscodeStatus = 'active' | 'paused' | 'expired' | 'revoked';

export interface VerifyTesterPasscodeResult {
  ok: boolean;
  matched?: TesterPasscode;
  reason?: 'empty' | 'invalid' | 'revoked' | 'paused' | 'expired';
}

export function normalizeTesterPasscode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');
}

function getCryptoApi(): Crypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle || typeof c.getRandomValues !== 'function') {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return c;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function generateSaltHex(byteLength = 16): string {
  const c = getCryptoApi();
  const buf = new Uint8Array(byteLength);
  c.getRandomValues(buf);
  return bytesToHex(buf);
}

export function generateRandomTesterPasscode(): string {
  const c = getCryptoApi();
  const buf = new Uint8Array(8);
  c.getRandomValues(buf);
  let chars = '';
  for (let i = 0; i < buf.length; i += 1) {
    chars += PASSCODE_ALPHABET[buf[i] % PASSCODE_ALPHABET.length];
  }
  return `SC-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

export function maskTesterPasscode(rawCode: string): string {
  const normalized = normalizeTesterPasscode(rawCode);
  if (normalized.length <= 4) {
    return '••••';
  }
  const tail = normalized.slice(-4);
  return `SC-••••-${tail}`;
}

export async function hashTesterPasscode(rawCode: string, saltHex: string): Promise<string> {
  const c = getCryptoApi();
  const normalized = normalizeTesterPasscode(rawCode);
  const payload = new TextEncoder().encode(`${saltHex}:${normalized}`);
  const digest = await c.subtle.digest('SHA-256', payload);
  return bytesToHex(new Uint8Array(digest));
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function computePasscodeExpiryIso(
  expiresInDays: number | null | undefined,
  nowMs = Date.now()
): string | undefined {
  if (!expiresInDays || expiresInDays <= 0 || !Number.isFinite(expiresInDays)) {
    return undefined;
  }
  return new Date(nowMs + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
}

export function getTesterPasscodeStatus(
  record: TesterPasscode,
  nowMs = Date.now()
): TesterPasscodeStatus {
  if (record.revokedAt) return 'revoked';
  if (record.expiresAt) {
    const expMs = Date.parse(record.expiresAt);
    if (Number.isFinite(expMs) && expMs <= nowMs) {
      return 'expired';
    }
  }
  if (!record.active) return 'paused';
  return 'active';
}

export function isTesterPasscodeUsable(
  record: TesterPasscode,
  nowMs = Date.now()
): boolean {
  return getTesterPasscodeStatus(record, nowMs) === 'active';
}

export async function createTesterPasscodeRecord(input: {
  label: string;
  expiresInDays?: number | null;
  customCode?: string;
  nowMs?: number;
}): Promise<{ record: TesterPasscode; plaintextCode: string }> {
  const nowMs = input.nowMs ?? Date.now();
  const cleanLabel = input.label.trim() || 'Client Reviewer';
  const plaintextCode = input.customCode?.trim()
    ? input.customCode.trim().toUpperCase()
    : generateRandomTesterPasscode();
  const salt = generateSaltHex(16);
  const codeHash = await hashTesterPasscode(plaintextCode, salt);
  const expiresAt = computePasscodeExpiryIso(input.expiresInDays, nowMs);

  const record: TesterPasscode = {
    id: `tp-${nowMs}-${salt.slice(0, 6)}`,
    label: cleanLabel,
    codeHint: maskTesterPasscode(plaintextCode),
    codeHash,
    salt,
    active: true,
    createdAt: new Date(nowMs).toISOString(),
    ...(expiresAt ? { expiresAt } : {}),
  };

  return { record, plaintextCode };
}

export async function verifyTesterPasscodeAgainstList(
  rawCode: string,
  passcodes: TesterPasscode[] | undefined,
  nowMs = Date.now()
): Promise<VerifyTesterPasscodeResult> {
  const normalized = normalizeTesterPasscode(rawCode);
  if (!normalized || normalized.length < 4) {
    return { ok: false, reason: 'empty' };
  }
  const list = Array.isArray(passcodes) ? passcodes : [];
  let matchedInactiveReason: Exclude<VerifyTesterPasscodeResult['reason'], undefined | 'empty'> | null =
    null;

  for (const record of list) {
    if (!record?.salt || !record?.codeHash) continue;
    const candidateHash = await hashTesterPasscode(normalized, record.salt);
    if (constantTimeEqualHex(candidateHash, record.codeHash)) {
      const status = getTesterPasscodeStatus(record, nowMs);
      if (status === 'active') {
        return { ok: true, matched: record };
      }
      matchedInactiveReason = status;
    }
  }

  return { ok: false, reason: matchedInactiveReason ?? 'invalid' };
}

export function revokeTesterPasscode(
  passcodes: TesterPasscode[] | undefined,
  id: string,
  nowIso = new Date().toISOString()
): TesterPasscode[] {
  return (passcodes || []).map((item) =>
    item.id === id ? { ...item, active: false, revokedAt: nowIso } : item
  );
}

export function toggleTesterPasscodeActive(
  passcodes: TesterPasscode[] | undefined,
  id: string
): TesterPasscode[] {
  return (passcodes || []).map((item) => {
    if (item.id !== id || item.revokedAt) return item;
    return { ...item, active: !item.active };
  });
}

export function deleteTesterPasscode(
  passcodes: TesterPasscode[] | undefined,
  id: string
): TesterPasscode[] {
  return (passcodes || []).filter((item) => item.id !== id);
}

export function buildTesterInviteText(input: {
  shopName: string;
  label: string;
  plaintextCode: string;
  inviteUrl: string;
  expiresAt?: string;
}): string {
  const lines = [
    `${input.shopName} — Admin Dashboard Preview Access`,
    `Access Label: ${input.label}`,
    `Passcode: ${input.plaintextCode}`,
    `Preview Link: ${input.inviteUrl}`,
  ];
  if (input.expiresAt) {
    lines.push(`Expires: ${new Date(input.expiresAt).toLocaleDateString()}`);
  }
  lines.push('Open the link above and enter your passcode—no owner email or password needed.');
  return lines.join('\n');
}
