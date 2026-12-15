import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTesterInviteText,
  computePasscodeExpiryIso,
  constantTimeEqualHex,
  createTesterPasscodeRecord,
  deleteTesterPasscode,
  generateRandomTesterPasscode,
  getTesterPasscodeStatus,
  hashTesterPasscode,
  isTesterPasscodeUsable,
  maskTesterPasscode,
  normalizeTesterPasscode,
  revokeTesterPasscode,
  toggleTesterPasscodeActive,
  verifyTesterPasscodeAgainstList,
} from './testerPasscodes';

test('normalizeTesterPasscode strips whitespace/dashes and uppercases', () => {
  assert.equal(normalizeTesterPasscode(' sc-ab12-cd34 '), 'SCAB12CD34');
  assert.equal(normalizeTesterPasscode('sc ab 12 cd 34'), 'SCAB12CD34');
});

test('generateRandomTesterPasscode produces SC-XXXX-XXXX with valid charset', () => {
  const code = generateRandomTesterPasscode();
  assert.match(code, /^SC-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
});

test('maskTesterPasscode hides everything except last 4 chars', () => {
  assert.equal(maskTesterPasscode('SC-AB12-CD34'), 'SC-••••-CD34');
  assert.equal(maskTesterPasscode('123'), '••••');
});

test('createTesterPasscodeRecord stores salted hash without plaintext and verifies cleanly', async () => {
  const now = Date.UTC(2026, 11, 15, 10, 0, 0);
  const { record, plaintextCode } = await createTesterPasscodeRecord({
    label: 'Acme Client Review',
    expiresInDays: 7,
    nowMs: now,
  });

  assert.equal(record.label, 'Acme Client Review');
  assert.equal(record.active, true);
  assert.ok(record.salt.length === 32);
  assert.ok(record.codeHash.length === 64);
  assert.ok(!JSON.stringify(record).includes(plaintextCode));
  assert.equal(record.codeHint, maskTesterPasscode(plaintextCode));

  const valid = await verifyTesterPasscodeAgainstList(plaintextCode, [record], now + 1000);
  assert.equal(valid.ok, true);
  assert.equal(valid.matched?.id, record.id);

  // Case-insensitive & dash-insensitive verification
  const lowercase = await verifyTesterPasscodeAgainstList(
    plaintextCode.toLowerCase().replace(/-/g, ' '),
    [record],
    now + 1000
  );
  assert.equal(lowercase.ok, true);

  const wrong = await verifyTesterPasscodeAgainstList('SC-ZZZZ-9999', [record], now + 1000);
  assert.equal(wrong.ok, false);
  assert.equal(wrong.reason, 'invalid');
});

test('paused, expired, and revoked tester passcodes are rejected with accurate reasons', async () => {
  const now = Date.UTC(2026, 11, 15, 10, 0, 0);
  const { record, plaintextCode } = await createTesterPasscodeRecord({
    label: 'Beta Reviewer',
    expiresInDays: 1,
    nowMs: now,
  });

  // Paused
  const pausedList = toggleTesterPasscodeActive([record], record.id);
  assert.equal(getTesterPasscodeStatus(pausedList[0], now), 'paused');
  assert.equal(isTesterPasscodeUsable(pausedList[0], now), false);
  const pausedRes = await verifyTesterPasscodeAgainstList(plaintextCode, pausedList, now);
  assert.equal(pausedRes.ok, false);
  assert.equal(pausedRes.reason, 'paused');

  // Resumed then expired
  const resumedList = toggleTesterPasscodeActive(pausedList, record.id);
  assert.equal(getTesterPasscodeStatus(resumedList[0], now), 'active');
  const afterExpiry = now + 2 * 24 * 60 * 60 * 1000;
  assert.equal(getTesterPasscodeStatus(resumedList[0], afterExpiry), 'expired');
  const expiredRes = await verifyTesterPasscodeAgainstList(plaintextCode, resumedList, afterExpiry);
  assert.equal(expiredRes.ok, false);
  assert.equal(expiredRes.reason, 'expired');

  // Revoked cannot be resumed and rejects immediately
  const revokedList = revokeTesterPasscode([record], record.id, new Date(now + 5000).toISOString());
  assert.equal(getTesterPasscodeStatus(revokedList[0], now), 'revoked');
  const toggleAfterRevoke = toggleTesterPasscodeActive(revokedList, record.id);
  assert.equal(toggleAfterRevoke[0].active, false);
  const revokedRes = await verifyTesterPasscodeAgainstList(plaintextCode, revokedList, now + 6000);
  assert.equal(revokedRes.ok, false);
  assert.equal(revokedRes.reason, 'revoked');

  // Delete removes record cleanly
  assert.equal(deleteTesterPasscode(revokedList, record.id).length, 0);
});

test('hashTesterPasscode and constantTimeEqualHex behave deterministically', async () => {
  const h1 = await hashTesterPasscode('SC-TEST-1234', 'deadbeef');
  const h2 = await hashTesterPasscode('sc test 1234', 'deadbeef');
  const h3 = await hashTesterPasscode('SC-TEST-1234', 'cafebabe');

  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(constantTimeEqualHex(h1, h2), true);
  assert.equal(constantTimeEqualHex(h1, h3), false);
  assert.equal(constantTimeEqualHex('', ''), false);
});

test('computePasscodeExpiryIso and buildTesterInviteText format outputs properly', () => {
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);
  assert.equal(computePasscodeExpiryIso(0, base), undefined);
  assert.equal(computePasscodeExpiryIso(null, base), undefined);
  assert.equal(computePasscodeExpiryIso(7, base), new Date(base + 7 * 86400_000).toISOString());

  const invite = buildTesterInviteText({
    shopName: 'Smartcuts Barbershop',
    label: 'Client QA',
    plaintextCode: 'SC-AB12-CD34',
    inviteUrl: 'https://smartcuts.example/?tester=1',
  });
  assert.match(invite, /Smartcuts Barbershop/);
  assert.match(invite, /Client QA/);
  assert.match(invite, /SC-AB12-CD34/);
  assert.match(invite, /\?tester=1/);
});
