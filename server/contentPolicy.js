'use strict';

// A narrow, deterministic baseline. Do not log or retain rejected private text.
// No paid moderation API, network call or external dependency.
const rules = [
  ['threat', /\b(?:i\s+(?:will|am\s+going\s+to|gonna)\s+(?:kill|rape|shoot|stab)\s+you|(?:kill|hurt)\s+yourself|i\s+will\s+find\s+and\s+kill\s+you)\b/i],
  ['sexual-solicitation', /\b(?:send\s+(?:me\s+)?(?:your\s+)?(?:nudes|naked\s+(?:pics|photos|pictures))|show\s+me\s+your\s+(?:genitals|private\s+parts)|(?:sell|buy|trade)\s+(?:child|underage)\s+(?:porn|nudes))\b/i],
  ['harassment', /\b(?:you\s+(?:worthless|disgusting)\s+(?:bitch|whore|slut)|go\s+fuck\s+yourself|fuck\s+you|you\s+fucking\s+idiot)\b/i],
  ['explicit-abuse', /\b(?:child\s+porn(?:ography)?|revenge\s+porn|nonconsensual\s+nudes)\b/i],
  ['profanity', /\b(?:fuck(?:ing|er|ed)?|motherfucker|bitch(?:es)?|whore|slut|cunt)\b/i],
];

function normalized(value) {
  return value.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function checkContent(value) {
  if (typeof value !== 'string' || value.length > 2000) return { allowed: false, reason: 'invalid' };
  const text = normalized(value);
  // Common deliberately spaced spellings of the restricted words.
  const compact = text.replace(/(?<![a-z0-9])(?:f[\W_]+u[\W_]+c[\W_]+k|b[\W_]+i[\W_]+t[\W_]+c[\W_]+h)(?![a-z0-9])/gi, match => match.replace(/[\W_]+/g, ''));
  for (const [reason, rule] of rules) {
    if (rule.test(text) || rule.test(compact)) return { allowed: false, reason };
  }
  return { allowed: true };
}

const CONTENT_REJECTED = 'That text could violate Meetopia’s community guidelines. Please revise it before sending.';
module.exports = { checkContent, CONTENT_REJECTED };
