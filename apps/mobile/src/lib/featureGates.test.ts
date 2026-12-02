import { describe, expect, it } from 'vitest';
import { MARKETING_GATES, SECTION_GATES, marketingOn, methodOn, saleKindOn, sectionOn, themeModeOn, versionLt } from './featureGates';

const view = (on: boolean) => ({ flag: () => on, onlinePayments: on, walletEnabled: on });

describe('feature gates (hide at the root)', () => {
  it('hides every switched section / marketing row / method / sale kind with flags off and shows them with flags on', () => {
    for (const k of Object.keys(SECTION_GATES)) { expect(sectionOn(k, view(false))).toBe(false); expect(sectionOn(k, view(true))).toBe(true); }
    for (const k of Object.keys(MARKETING_GATES)) { expect(marketingOn(k, view(false))).toBe(false); expect(marketingOn(k, view(true))).toBe(true); }
    for (const m of ['GIFT_CARD', 'MEMBERSHIP', 'PACKAGE']) { expect(methodOn(m, view(false))).toBe(false); expect(methodOn(m, view(true))).toBe(true); }
    for (const k of ['gift', 'membership', 'package']) { expect(saleKindOn(k, view(false))).toBe(false); expect(saleKindOn(k, view(true))).toBe(true); }
    expect(themeModeOn(view(false))).toBe(false);
  });
  it('leaves ungated things alone and treats a missing key as off', () => {
    expect(sectionOn('team', view(false))).toBe(true);
    expect(methodOn('CASH', view(false))).toBe(true);
    expect(sectionOn('giftcards', { flag: (k) => ({} as Record<string, unknown>)[k] === true, onlinePayments: false, walletEnabled: false })).toBe(false);
  });
  it('compares versions', () => { expect(versionLt('1.2.0', '1.10.0')).toBe(true); expect(versionLt('2.0.1', '2.0.1')).toBe(false); });
});
