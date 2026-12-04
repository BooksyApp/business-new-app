import { describe, expect, it } from 'vitest';
import { pickSalon, savedSalonFor } from './salonPick';

const team = { id: '1', isOwner: false };
const own = { id: '2', isOwner: true };
const own2 = { id: '3', isOwner: true };

describe('pickSalon', () => {
  it('defaults to the first owned salon', () => expect(pickSalon([team, own, own2], null)).toBe(own));
  it('falls back to the first team salon', () => expect(pickSalon([team], null)).toBe(team));
  it('keeps the remembered salon', () => expect(pickSalon([team, own], '1')).toBe(team));
  it('ignores a remembered salon that is gone', () => expect(pickSalon([team, own], '99')).toBe(own));
  it('returns null for no salons', () => expect(pickSalon([], null)).toBeNull());
});

describe('savedSalonFor', () => {
  it('reads the salon of the same account', () => expect(savedSalonFor('7|12', '7')).toBe('12'));
  it('ignores another account', () => expect(savedSalonFor('7|12', '8')).toBeNull());
  it('accepts the legacy bare id', () => expect(savedSalonFor('12', '7')).toBe('12'));
  it('handles nothing stored', () => expect(savedSalonFor(null, '7')).toBeNull());
});
