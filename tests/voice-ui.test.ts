import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampTtsText,
  MAX_STT_BYTES,
  MAX_STT_SECONDS,
  MAX_TRANSLATE_CHARS,
  MAX_TTS_CHARS,
  toVoiceLang,
  VOICE_LANGUAGES,
} from '../components/voice/types';

test('voice language codes and contract limits match CHE-8 agreement', () => {
  assert.equal(toVoiceLang('en'), 'en-IN');
  assert.equal(toVoiceLang('kn'), 'kn-IN');
  assert.equal(toVoiceLang('hi'), 'hi-IN');
  assert.equal(toVoiceLang('ta'), 'ta-IN');
  assert.equal(toVoiceLang('te'), 'te-IN');
  assert.equal(toVoiceLang('ml'), 'ml-IN');
  assert.equal(toVoiceLang('bn'), 'bn-IN');
  assert.equal(toVoiceLang('mr'), 'mr-IN');
  assert.equal(toVoiceLang('gu'), 'gu-IN');
  assert.equal(toVoiceLang('pa'), 'pa-IN');
  assert.equal(toVoiceLang('od'), 'od-IN');
  assert.equal(VOICE_LANGUAGES.length, 11);
  assert.equal(MAX_TRANSLATE_CHARS, 2000);
  assert.equal(MAX_TTS_CHARS, 1200);
  assert.equal(MAX_STT_SECONDS, 30);
  assert.equal(MAX_STT_BYTES, 2 * 1024 * 1024);
});

test('clampTtsText trims neatly on word boundaries under MAX_TTS_CHARS', () => {
  assert.equal(clampTtsText('  Short passage.  '), 'Short passage.');
  const longText = ('word '.repeat(400)).trim();
  const clipped = clampTtsText(longText);
  assert.ok(clipped.length <= MAX_TTS_CHARS);
  assert.ok(clipped.endsWith('word'));
});
