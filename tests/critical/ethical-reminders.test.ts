import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  ETHICAL_REMINDERS,
  pickNextEthicalReminder,
  resetEthicalRemindersForTest,
} from '../../src/lib/ethical-reminders';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('ETHICAL_REMINDERS rotation', () => {
  beforeEach(() => {
    resetEthicalRemindersForTest();
  });

  it('contains 12 complete reminders with emoji, Arabic, and English text', () => {
    assert.equal(ETHICAL_REMINDERS.length, 12);
    const uniqueTexts = new Set<string>();
    const uniqueEmojis = new Set<string>();
    for (const item of ETHICAL_REMINDERS) {
      assert.ok(item.emoji.trim().length > 0);
      assert.ok(item.ar.trim().length > 0);
      assert.ok(item.en.trim().length > 0);
      uniqueTexts.add(item.ar);
      uniqueEmojis.add(item.emoji);
    }
    assert.equal(uniqueTexts.size, 12);
    assert.equal(uniqueEmojis.size, 12);
  });

  it('shows all 12 unique reminders in a full cycle before repeating', () => {
    const rng = createSeededRng(42);
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      seen.add(pickNextEthicalReminder(rng).ar);
    }
    assert.equal(seen.size, 12);
  });

  it('never repeats the same reminder twice in a row across multiple cycles', () => {
    const rng = createSeededRng(1337);
    let prev = '';
    for (let i = 0; i < 48; i++) {
      const next = pickNextEthicalReminder(rng);
      assert.notEqual(next.ar, prev, `Consecutive duplicate at draw ${i}`);
      prev = next.ar;
    }
  });

  it('gives different users (different seeds) different reminder orders', () => {
    resetEthicalRemindersForTest();
    const userARng = createSeededRng(101);
    const userASeq = Array.from({ length: 12 }, () => pickNextEthicalReminder(userARng).ar);

    resetEthicalRemindersForTest();
    const userBRng = createSeededRng(202);
    const userBSeq = Array.from({ length: 12 }, () => pickNextEthicalReminder(userBRng).ar);

    assert.notDeepEqual(userASeq, userBSeq);
  });
});
