/**
 * Combo ("package service") editor state and the two requests it saves: the combo's own service (create/update) and
 * PUT /services/{id}/package with the ordered steps. Pure, unit-tested in comboForm.test.ts.
 */
import type { ServiceBody } from './api-ext';
import { num } from './serviceForm';

export type ComboStepDraft = { serviceId: string; staffId: string; parallel: boolean; gap: string };
export type ComboDraft = {
  id: string | null; name: string; party: number; categoryId: string; color: string; description: string; online: boolean;
  priceType: 'FIXED' | 'FROM'; manualPrice: string; steps: ComboStepDraft[];
};
/** What the builder needs to know about a service: its length and price. */
export type SvcInfo = { id: string | number; durationMinutes?: number; price?: number };

const find = (svc: SvcInfo[], id: string) => svc.find((v) => String(v.id) === id);

/** Wait after a step, clamped to 0..720 minutes. */
export const gapOf = (g: string) => Math.min(720, Math.max(0, Math.round(num(g)) || 0));

/** Sum of the steps' list prices. */
export const comboSum = (steps: ComboStepDraft[], svc: SvcInfo[]) => steps.reduce((n, s) => n + (find(svc, s.serviceId)?.price ?? 0), 0);

/** Same timeline as the backend (PackagePlanner.load): a sequential step starts after the previous group plus the previous step's wait. */
export function comboMinutes(steps: ComboStepDraft[], svc: SvcInfo[]) {
  let gs = 0; let ge = 0;
  steps.forEach((s, i) => {
    const m = find(svc, s.serviceId)?.durationMinutes ?? 60;
    if (!(i > 0 && s.parallel)) gs = ge + (i > 0 ? gapOf(steps[i - 1].gap) : 0);
    ge = Math.max(ge, gs + m);
  });
  return ge;
}

/** Price the combo is saved with: the own price when typed, otherwise the sum. */
export const comboPrice = (d: ComboDraft, svc: SvcInfo[]) => (d.manualPrice.trim() !== '' ? Math.max(0, num(d.manualPrice)) : comboSum(d.steps, svc));

export type ComboError = 'name' | 'steps';
export function comboErrors(d: ComboDraft): ComboError[] {
  const e: ComboError[] = [];
  if (!d.name.trim()) e.push('name');
  if (d.steps.length === 0) e.push('steps');
  return e;
}

/** Body of the combo's own service row. */
export function buildComboService(d: ComboDraft, svc: SvcInfo[]): ServiceBody {
  return {
    name: d.name.trim(), price: comboPrice(d, svc), durationMinutes: Math.max(5, comboMinutes(d.steps, svc)),
    categoryId: d.categoryId || null, color: /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : undefined, description: d.description.trim(), isVisible: d.online, priceType: d.priceType,
  };
}

/** Steps for PUT /services/{id}/package; a wait is only sent before a sequential next step. */
export function buildComboSteps(d: ComboDraft) {
  return d.steps.map((s, i) => ({ serviceId: s.serviceId, staffId: s.staffId || null, parallel: s.parallel, gapAfterMinutes: i < d.steps.length - 1 && !d.steps[i + 1].parallel ? gapOf(s.gap) : 0 }));
}

/** Moves one step (reorder), as the old up/down arrows did. */
export function moveStep(steps: ComboStepDraft[], from: number, to: number) {
  if (to < 0 || to >= steps.length || from === to) return steps;
  const a = [...steps]; const [x] = a.splice(from, 1); a.splice(to, 0, x);
  return a;
}
