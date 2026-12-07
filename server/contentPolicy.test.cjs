const test = require('node:test');
const assert = require('node:assert/strict');
const { checkContent, CONTENT_REJECTED } = require('./contentPolicy');
test('normal conversation and innocent substrings are allowed', () => {
  for (const s of ['Hi, how are you?', 'I like classical music', 'The bridge was fun', 'I will kill time before dinner', 'Scunthorpe', '']) assert.equal(checkContent(s).allowed, true, s);
});
test('threats, abusive terms, sexual solicitations and normalization are filtered', () => {
  for (const s of ['I will kill you', 'Send me nudes', 'go fuck yourself', 'ＦＵＣＫ', 'f\u200buck', 'f u c k', 'trade child nudes']) assert.equal(checkContent(s).allowed, false, s);
});
test('invalid inputs are rejected, and errors do not echo user text', () => {
  assert.equal(checkContent(null).allowed, false);
  assert.equal(checkContent('a'.repeat(2001)).allowed, false);
  assert.ok(CONTENT_REJECTED.includes('revise'));
});
