import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveConnectLinks } from './connectLinks';

test('resolveConnectLinks falls back to Smartcuts Riyadh social and contact defaults', () => {
  const resolved = resolveConnectLinks();
  assert.ok(resolved.instagramUrl.includes('instagram.com/smartcuts.riyadh'));
  assert.ok(resolved.tiktokUrl.includes('tiktok.com/@smartcuts.riyadh'));
  assert.ok(resolved.googleBusinessUrl.includes('maps.google.com'));
  assert.ok(resolved.websiteUrl.startsWith('https://'));
  assert.equal(resolved.phoneHref, 'tel:+966582840145');
  assert.ok(resolved.whatsappHref.startsWith('https://wa.me/966582840145?text='));
});

test('resolveConnectLinks normalizes bare URLs, WhatsApp digits, and disables cleared links', () => {
  const resolved = resolveConnectLinks({
    instagramUrl: 'instagram.com/riyadh.cuts',
    tiktokUrl: '',
    googleBusinessUrl: 'g.page/r/smartcuts-riyadh/review',
    websiteUrl: 'smartcuts.sa',
    phoneNumber: '+966 50 999 1122',
    whatsappNumber: '+966 50 999 1122',
  });
  assert.equal(resolved.instagramUrl, 'https://instagram.com/riyadh.cuts');
  assert.equal(resolved.tiktokUrl, '');
  assert.equal(resolved.googleBusinessUrl, 'https://g.page/r/smartcuts-riyadh/review');
  assert.equal(resolved.websiteUrl, 'https://smartcuts.sa');
  assert.equal(resolved.phoneHref, 'tel:+966509991122');
  assert.ok(resolved.whatsappHref.startsWith('https://wa.me/966509991122?text='));
});
