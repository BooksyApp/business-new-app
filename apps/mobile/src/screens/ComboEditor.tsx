import { useApp } from '@/lib/app';
import { can } from '@/lib/access';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Disclosure, FGroup, FInput, FormFooter, FSelect, FSwitch, RadioCard, Segmented, SelectSheet, Stepper, fmtDur } from '@/components/formkit';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Avatar, Header, Screen } from '@/components/ui';
import { t as tr } from '@/i18n';
import type { Staff } from '@/lib/api';
import type { Category, ServiceFull } from '@/lib/api-ext';
import { comboErrors, comboMinutes, comboPrice, comboSum, gapOf, moveStep, type ComboDraft, type ComboStepDraft } from '@/lib/comboForm';
import { money } from '@/lib/format';
import { useIsDesktop } from '@/lib/responsive';
import { SERVICE_COLORS, num } from '@/lib/serviceForm';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

type Sheet = null | { k: 'svc' } | { k: 'staff'; i: number } | { k: 'cat' };

/** Start minute of each step on the combo timeline (same rule as comboMinutes / the backend planner). */
function offsets(steps: ComboStepDraft[], svc: ServiceFull[]) {
  let gs = 0; let ge = 0;
  return steps.map((s, i) => {
    const m = svc.find((v) => String(v.id) === s.serviceId)?.durationMinutes ?? 60;
    if (!(i > 0 && s.parallel)) gs = ge + (i > 0 ? gapOf(steps[i - 1].gap) : 0);
    ge = Math.max(ge, gs + m);
    return gs;
  });
}

/**
 * Combo builder in salon-hub's order: name + online -> services (sequence / parallel, step cards, wait between steps, specialist per step,
 * searchable "add service") -> price (sum of services or own price) -> extras. A live total (time, price) sits in the footer.
 * Saving goes through lib/comboForm (unit-tested, unchanged payloads).
 */
export function ComboEditor({ draft, names, exclude, svc, staff, cats, currency, onClose, onSave, onRemove, busy }: {
  draft: ComboDraft; names: Record<string, string>; exclude: Set<string>; svc: ServiceFull[]; staff: Staff[]; cats: Category[]; currency?: string; busy: boolean;
  onClose: () => void; onSave: (d: ComboDraft, next: boolean) => Promise<void>; onRemove?: () => void;
}) {
  const { t } = useTheme();
  const { salon } = useApp();
  const mayManage = can(salon, 'combo.manage');
  const desk = useIsDesktop();
  const cur = currency ?? 'AZN';
  const sym = cur === 'AZN' ? '₼' : cur;
  const [d, setD] = useState<ComboDraft>(draft);
  const set = <K extends keyof ComboDraft>(k: K, v: ComboDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setStep = (i: number, p: Partial<ComboStepDraft>) => setD((x) => ({ ...x, steps: x.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) }));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [own, setOwn] = useState(draft.manualPrice.trim() !== '');
  const [more, setMore] = useState(false);
  const [showErr, setShowErr] = useState(false);
  const scroll = useRef<ScrollView>(null);

  const svOf = (id: string) => svc.find((v) => String(v.id) === id);
  const nameOf = (id: string) => svOf(id)?.name ?? names[id] ?? '';
  // combos themselves, classes and inactive services cannot be steps
  const choices = svc.filter((s) => s.isActive && String(s.id) !== d.id && !s.isClass && !exclude.has(String(s.id)));
  const sum = comboSum(d.steps, svc);
  const total = comboMinutes(d.steps, svc);
  const price = comboPrice(d, svc);
  const offs = offsets(d.steps, svc);
  const errs = showErr ? comboErrors(d) : [];
  const allPar = d.steps.length > 1 && d.steps.slice(1).every((s) => s.parallel);
  const noPar = d.steps.slice(1).every((s) => !s.parallel);
  const catName = cats.find((c) => String(c.id) === d.categoryId)?.name;

  async function save(next: boolean) {
    const e = comboErrors(d);
    if (e.length) {
      setShowErr(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toast(e.includes('name') ? tr('fm.errName') : tr('fm.noSteps'), 'error');
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const body = { ...d, manualPrice: own ? d.manualPrice : '' };
    await onSave(body, next);
  }

  const summary = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: desk ? 0 : 4 }}>
      <Text style={{ fontFamily: font.m, fontSize: 13, color: t.muted }}>{tr('fm.total')}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Icon name="clock" size={16} color={t.muted} />
        <Text style={{ fontFamily: font.b, fontSize: 15, color: t.ink }}>{d.steps.length ? fmtDur(total) : '—'}</Text>
      </View>
      <View style={{ width: 1, height: 16, backgroundColor: t.line }} />
      <Text style={{ fontFamily: font.b, fontSize: 15, color: t.ink }}>{(d.priceType === 'FROM' && own ? `${tr('fm.pFrom')} ` : '') + money(price, cur)}</Text>
      {own && Number.isFinite(num(d.manualPrice)) && price < sum ? <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.s, fontSize: 12.5, color: t.ok }}>{tr('fm.save2', { v: money(sum - price, cur) })}</Text> : null}
    </View>
  );

  const stepCard = (s: ComboStepDraft, i: number) => {
    const sv = svOf(s.serviceId);
    const st = staff.find((m) => String(m.id) === s.staffId);
    const last = i === d.steps.length - 1;
    const iconBtn = (icon: string, label: string, onPress: () => void, off?: boolean, color?: string) => (
      <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}
        style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.25 : 1 }}>
        <Icon name={icon} size={18} color={color ?? t.ink} />
      </Pressable>
    );
    return (
      <View style={{ backgroundColor: t.surface, borderRadius: 18, borderWidth: 1, borderColor: t.hair, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: 6, paddingTop: 12, paddingBottom: 10 }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.x, fontSize: 12.5, color: t.vtext }}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 15.5, color: t.ink }}>{nameOf(s.serviceId) || '—'}</Text>
            <Text numberOfLines={1} style={{ fontFamily: font.m, fontSize: 13, color: t.muted }}>{[fmtDur(sv?.durationMinutes ?? 60), sv?.price != null ? money(sv.price, cur) : null].filter(Boolean).join(' · ')}</Text>
          </View>
          {iconBtn('chevu', tr('fm.moveUp'), () => set('steps', moveStep(d.steps, i, i - 1)), i === 0)}
          {iconBtn('chevd', tr('fm.moveDown'), () => set('steps', moveStep(d.steps, i, i + 1)), last)}
          {iconBtn('x', tr('fm.remove'), () => set('steps', d.steps.filter((_, j) => j !== i)), false, t.ink3)}
        </View>
        <Pressable onPress={() => setSheet({ k: 'staff', i })} accessibilityRole="button" accessibilityLabel={`${tr('fm.specialist')}: ${st?.name ?? tr('fm.anyone')}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: t.hair, paddingHorizontal: 14, minHeight: 46 }}>
          {st ? <Avatar name={st.name} size={24} uri={st.avatarUrl} /> : <Icon name="users" size={18} color={t.ink3} />}
          <Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{tr('fm.specialist')}</Text>
          <Text numberOfLines={1} style={{ flex: 1, textAlign: 'right', fontFamily: font.s, fontSize: 14, color: st ? t.vtext : t.ink }}>{st?.name ?? tr('fm.anyone')}</Text>
          <Icon name="chevd" size={14} color={t.ink3} />
        </Pressable>
      </View>
    );
  };

  /** Between two cards: wait stepper (sequential) or "same time" (parallel next step). */
  const connector = (i: number) => {
    const s = d.steps[i]; const nxt = d.steps[i + 1];
    const g = gapOf(s.gap);
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 26, minHeight: 50 }}>
        <View style={{ width: 2, alignSelf: 'stretch', backgroundColor: t.line, borderRadius: 1, marginRight: 8 }} />
        {nxt.parallel ? null : g > 0 ? (
          <Stepper label={tr('v8f.gapAfter')} value={g} min={0} max={720} step={5} onChange={(v) => setStep(i, { gap: v ? String(v) : '' })} format={(v) => tr('fm.wait', { n: v })} />
        ) : (
          <Pressable onPress={() => setStep(i, { gap: '15' })} accessibilityRole="button" accessibilityLabel={tr('fm.addWait')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: t.fill }}>
            <Icon name="timer" size={15} color={t.ink} />
            <Text style={{ fontFamily: font.s, fontSize: 13, color: t.ink }}>{tr('fm.addWait')}</Text>
          </Pressable>
        )}
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => setStep(i + 1, { parallel: !nxt.parallel })} accessibilityRole="switch" accessibilityState={{ checked: nxt.parallel }} accessibilityLabel={tr('ux.parallelStep')}
          style={{ height: 30, paddingHorizontal: 11, borderRadius: 15, justifyContent: 'center', borderWidth: 1, borderColor: nxt.parallel ? t.violet : t.hair, backgroundColor: nxt.parallel ? t.vsoft : 'transparent' }}>
          <Text style={{ fontFamily: font.s, fontSize: 12.5, color: nxt.parallel ? t.vtext : t.muted }}>{tr('fm.together')}</Text>
        </Pressable>
      </View>
    );
  };

  const form = (
    <>
      <FGroup title={tr('ux.secBasics')}>
        <FInput label={tr('fm.comboName')} value={d.name} onChangeText={(v) => set('name', v)} placeholder={tr('fm.comboNamePh')} autoCapitalize="sentences" autoFocus={!d.id && desk} error={errs.includes('name') ? tr('fm.errName') : null} />
        <FSwitch label={tr('fm.online')} hint={tr('fm.onlineHint')} value={d.online} onChange={(v) => set('online', v)} />
      </FGroup>

      <FGroup title={tr('fm.secServices')} hint={tr('fm.secServicesHint')} plain>
        {d.steps.length > 1 ? (
          <View style={{ flexDirection: desk ? 'row' : 'column', gap: 8 }}>
            <View style={{ flex: desk ? 1 : undefined }}><RadioCard title={tr('fm.seq')} hint={tr('fm.seqHint')} on={noPar} onPress={() => setD((x) => ({ ...x, steps: x.steps.map((s) => ({ ...s, parallel: false })) }))} /></View>
            <View style={{ flex: desk ? 1 : undefined }}><RadioCard title={tr('fm.par')} hint={tr('fm.parHint')} on={allPar} onPress={() => setD((x) => ({ ...x, steps: x.steps.map((s, j) => ({ ...s, parallel: j > 0 })) }))} /></View>
          </View>
        ) : null}
        <View>
          {d.steps.map((s, i) => (
            <View key={`${s.serviceId}-${i}`}>
              {stepCard(s, i)}
              {i < d.steps.length - 1 ? connector(i) : null}
            </View>
          ))}
        </View>
        <Pressable onPress={() => setSheet({ k: 'svc' })} accessibilityRole="button" accessibilityLabel={tr('fm.addService')}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 54, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: errs.includes('steps') ? t.gink : t.faint, backgroundColor: errs.includes('steps') ? t.gsoft : 'transparent' }}>
          <Icon name="plus" size={18} color={t.vtext} />
          <Text style={{ fontFamily: font.b, fontSize: 15, color: t.vtext }}>{tr('fm.addService')}</Text>
        </Pressable>
        {errs.includes('steps') ? <Text style={{ fontFamily: font.m, fontSize: 12.5, color: t.gink, paddingHorizontal: 4 }}>{tr('fm.noSteps')}</Text> : null}
      </FGroup>

      <FGroup title={tr('fm.pricing')} plain>
        <RadioCard title={tr('fm.priceSum')} hint={`${money(sum, cur)} · ${tr('fm.priceSumHint')}`} on={!own} onPress={() => setOwn(false)} />
        <RadioCard title={tr('fm.priceOwn')} hint={tr('fm.priceOwnHint')} on={own} onPress={() => setOwn(true)} />
        {own ? (
          <FGroup>
            <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
              <Segmented label={tr('fm.priceType')} options={[{ value: 'FIXED' as const, label: tr('fm.pFixed') }, { value: 'FROM' as const, label: tr('fm.pFrom') }]} value={d.priceType} onChange={(v) => set('priceType', v)} />
            </View>
            <FInput label={tr('fm.ownAmount')} value={d.manualPrice} onChangeText={(v) => set('manualPrice', v)} keyboardType="decimal-pad" placeholder={String(sum)} suffix={sym} />
          </FGroup>
        ) : null}
      </FGroup>

      <Disclosure title={tr('fm.extras')} hint={[tr('fm.category'), tr('fm.description'), tr('fm.color'), tr('fm.party')].join(', ')} open={more} onToggle={() => setMore((x) => !x)}>
        <FGroup>
          <FSelect label={tr('fm.category')} value={catName ?? tr('fm.noCategory')} onPress={() => setSheet({ k: 'cat' })} />
          <FInput label={tr('fm.description')} value={d.description} onChangeText={(v) => set('description', v)} placeholder={tr('fm.descPh')} multiline autoCapitalize="sentences" />
          <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 10 }}>
            <Text style={{ fontFamily: font.s, fontSize: 12.5, color: t.ink3 }}>{tr('fm.color')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {SERVICE_COLORS.map((c) => {
                const on = d.color.toLowerCase() === c;
                return (
                  <Pressable key={c} onPress={() => set('color', c)} accessibilityRole="radio" accessibilityLabel={c} accessibilityState={{ selected: on }} hitSlop={4}
                    style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 3 : 0, borderColor: t.surface, boxShadow: on ? `0 0 0 2px ${c}` : undefined } as never}>
                    {on ? <Icon name="check" size={14} color="#fff" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 16 }}>
            <Text style={{ flex: 1, fontFamily: font.s, fontSize: 15, color: t.ink }}>{tr('fm.party')}</Text>
            <Stepper label={tr('fm.party')} value={d.party} min={1} max={6} onChange={(v) => set('party', v)} />
          </View>
        </FGroup>
      </Disclosure>

      {onRemove && mayManage ? (
        <Pressable onPress={onRemove} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('ux.removeCombo')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, marginBottom: 10 }}>
          <Icon name="trash" size={18} color={t.gink} />
          <Text style={{ fontFamily: font.s, fontSize: 14.5, color: t.gink }}>{tr('ux.removeCombo')}</Text>
        </Pressable>
      ) : null}
    </>
  );

  const aside = (
    <View style={{ backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.hair, padding: 16, gap: 12 }}>
      <Text style={{ fontFamily: font.x, fontSize: 11.5, letterSpacing: 0.9, textTransform: 'uppercase', color: t.muted }}>{tr('fm.preview')}</Text>
      <Text numberOfLines={2} style={{ fontFamily: font.b, fontSize: 17, color: d.name.trim() ? t.ink : t.ink3 }}>{d.name.trim() || tr('fm.comboNamePh')}</Text>
      {d.steps.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Text numberOfLines={1} style={{ width: 104, fontFamily: font.m, fontSize: 12.5, color: t.muted }}>{offs[i] ? `+${fmtDur(offs[i])}` : tr('fm.start')}</Text>
          <View style={{ width: 3, height: 26, borderRadius: 2, backgroundColor: s.parallel && i > 0 ? t.guava : t.violet }} />
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.s, fontSize: 13.5, color: t.ink }}>{nameOf(s.serviceId)}</Text>
        </View>
      ))}
      <View style={{ height: 1, backgroundColor: t.hair }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{d.steps.length ? fmtDur(total) : '—'}</Text>
        <Text style={{ fontFamily: font.x, fontSize: 18, color: t.ink }}>{money(price, cur)}</Text>
      </View>
    </View>
  );

  return (
    <Screen>
      <Header title={d.id ? tr('fm.comboEdit') : tr('fm.comboNew')} subtitle={tr('fm.comboSub')} onBack={onClose} />
      <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 32, paddingHorizontal: desk ? 20 : 0 }}>
        <ScrollView ref={scroll} style={{ flex: 1, maxWidth: desk ? 720 : undefined }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: desk ? 0 : 16, paddingTop: 4, paddingBottom: 40 }}>
          {form}
        </ScrollView>
        {desk ? <View style={{ width: 320, paddingTop: 4 }}>{aside}</View> : null}
      </View>
      <FormFooter maxWidth={desk ? 1072 : undefined} summary={summary} primary={mayManage ? { label: tr('fm.save'), onPress: () => void save(false), loading: busy } : { label: tr('fm.cancel'), onPress: onClose }}
        secondary={!mayManage ? undefined : d.id ? { label: tr('fm.cancel'), onPress: onClose } : { label: tr('fm.saveNext'), onPress: () => void save(true) }} />

      <SelectSheet open={sheet?.k === 'svc'} onClose={() => setSheet(null)} title={tr('fm.addService')} search emptyText={tr('fm.noMore')}
        options={choices.map((s) => ({ value: String(s.id), label: s.name, sub: [fmtDur(s.durationMinutes ?? 60), s.categoryName].filter(Boolean).join(' · '), right: money(s.price, cur) }))}
        onPick={(v) => setD((x) => ({ ...x, steps: [...x.steps, { serviceId: v, staffId: '', parallel: false, gap: '' }] }))} />
      <SelectSheet open={sheet?.k === 'staff'} onClose={() => setSheet(null)} title={tr('fm.specialist')}
        value={sheet?.k === 'staff' ? d.steps[sheet.i]?.staffId ?? '' : ''}
        options={(() => {
          if (sheet?.k !== 'staff') return [];
          const sv = svOf(d.steps[sheet.i]?.serviceId ?? '');
          const able = staff.filter((m) => m.isActive !== false && (!sv?.staffIds?.length || sv.staffIds.map(String).includes(String(m.id))));
          return [{ value: '', label: tr('fm.anyone'), lead: <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name="users" size={17} color={t.ink} /></View> },
            ...able.map((m) => ({ value: String(m.id), label: m.name, sub: m.position, lead: <Avatar name={m.name} size={32} uri={m.avatarUrl} /> }))];
        })()}
        onPick={(v) => { if (sheet?.k === 'staff') setStep(sheet.i, { staffId: v }); }} />
      <SelectSheet open={sheet?.k === 'cat'} onClose={() => setSheet(null)} title={tr('fm.category')} search value={d.categoryId} onPick={(v) => set('categoryId', v)}
        options={[{ value: '', label: tr('fm.noCategory') }, ...cats.map((c) => ({ value: String(c.id), label: c.name }))]} />
    </Screen>
  );
}
