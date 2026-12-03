import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WATCHERS } from './watchers.ts';

describe('WATCHERS', () => {
  it('lists every Discord user ID as a numeric snowflake string', () => {
    for (const { discordUserId } of WATCHERS) {
      assert.match(discordUserId, /^\d{17,20}$/);
    }
  });

  it('lists every person once', () => {
    const ids = WATCHERS.map(({ discordUserId }) => discordUserId);

    assert.equal(new Set(ids).size, ids.length);
  });
});
