import { useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Disclosure, DurationSheet, FGroup, FInput, FormFooter, FSelect, FSwitch, Segmented, SelectSheet, fmtDur, type Opt } from '@/components/formkit';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Avatar, Header, Screen, Skeleton, Toggle } from '@/components/ui';
import { t as tr } from '@/i18n';
import { usePlatform } from '@/lib/platform';
import { api } from '@/lib/api';
import { apiB, type PeakRule } from '@/lib/api-biz';
import { apiH, type ResourceType } from '@/lib/api-hub';
import { apiX, type Category, type ServiceFull } from '@/lib/api-ext';
import { useApp } from '@/lib/app';
import { can } from '@/lib/access';
import { money, servicePrice } from '@/lib/format';
import { useIsDesktop } from '@/lib/responsive';
import { SERVICE_COLORS, buildServiceBody, draftFromService, num, serviceErrors, type PriceMode, type ServiceDraft } from '@/lib/serviceForm';
import { toast } from '@/lib/toast';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/** Tax presets of salon-hub's service form ('' = the salon's own rate). */
const TAXES = ['', '0', '5', '8', '18', '23'];
const INTERVALS = ['0', '10', '15', '20', '30', '45', '60', '90', '120'];
type Sec = 'main' | 'team' | 'settings' | 'client';
type Sheet = null | 'cat' | 'dur' | 'type' | 'int' | 'par' | 'tax' | 'res';

/** Price + duration a client sees in the booking list (hub ClientPreview). */
function Preview({ d, currency, catName }: { d: ServiceDraft; currency?: string; catName?: string }) {
  const { t } = useTheme();
  const free = d.ptype === 'FREE';
  const p = num(d.price);
  const price = free ? tr('fm.pFree') : Number.isFinite(p) ? servicePrice({ price: p, priceType: d.ptype, priceMax: d.ptype === 'RANGE' && d.priceMax.trim() ? num(d.priceMax) : null }, currency) : '—';
  return (
    <View>
      <Text style={{ fontFamily: font.x, fontSize: 11.5, letterSpacing: 0.9, textTransform: 'uppercase', color: t.muted, marginBottom: 8, paddingHorizontal: 4 }}>{tr('fm.preview')}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: 18, borderWidth: 1, borderColor: t.hair, padding: 14 }}>
        <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : t.violet }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 15.5, color: d.name.trim() ? t.ink : t.ink3 }}>{d.name.trim() || tr('fm.namePh')}</Text>
          <Text numberOfLines={2} style={{ fontFamily: font.r, fontSize: 13, lineHeight: 18, color: t.muted, marginTop: 1 }}>{[fmtDur(Math.round(num(d.dur))), catName, d.desc.trim() || null].filter(Boolean).join(' · ')}</Text>
          <Text style={{ fontFamily: font.b, fontSize: 14.5, color: t.ink, marginTop: 4 }}>{price}</Text>
        </View>
        <View style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.s, fontSize: 13, color: t.ink }}>{tr('fm.book')}</Text>
        </View>
      </View>
    </View>
  );
}

/** Two inputs side by side inside a group card. */
function Pair({ children }: { children: [React.ReactNode, React.ReactNode] }) {
  const { t } = useTheme();
  return <View style={{ flexDirection: 'row' }}><View style={{ flex: 1 }}>{children[0]}</View><View style={{ width: 1, backgroundColor: t.hair }} /><View style={{ flex: 1 }}>{children[1]}</View></View>;
}

/**
 * Service editor, one scrolling form in salon-hub's order: main details (name, duration, price) -> more details (category, description,
 * colour, type) -> team -> settings (online, booking step, group, at-home, video) with a collapsed "advanced" block -> for the client.
 * `service` null = create. The body is built by lib/serviceForm (unit-tested, unchanged payload).
 */
export function ServiceEditor({ service, cats, onClose, onSaved, onCatsChanged }: { service: ServiceFull | null; cats: Category[]; onClose: () => void; onSaved: (next?: boolean) => void; onCatsChanged: () => void }) {
  const { t } = useTheme();
  const { salon, bump } = useApp();
  const plat = usePlatform();
  const payOff = !plat.onlinePayments;
  const pkgOn = plat.flag('packages');
  // Role keys: save needs service.create / service.edit, the price fields service.price, archiving service.delete.
  const maySave = can(salon, service ? 'service.edit' : 'service.create'); const mayPrice = can(salon, 'service.price') || (!service && can(salon, 'service.create'));
  const desk = useIsDesktop();
  const sid = salon?.id ?? '';
  const cur = salon?.currency ?? 'AZN';
  const staff = useLoad(() => api.staff(sid), [sid]);
  const rtypes = useLoad(() => apiH.resourceTypes(sid).catch(() => [] as ResourceType[]), [sid]);
  const peak = useLoad(() => (service && can(salon, 'service.price') ? apiB.peak(sid, service.id).catch(() => [] as PeakRule[]) : Promise.resolve([] as PeakRule[])), [service?.id]);
  const [d, setD] = useState<ServiceDraft>(() => draftFromService(service));
  const set = <K extends keyof ServiceDraft>(k: K, v: ServiceDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const [extraCats, setExtraCats] = useState<Category[]>([]);
  const allCats = [...cats, ...extraCats.filter((c) => !cats.some((x) => String(x.id) === String(c.id)))];
  const [sheet, setSheet] = useState<Sheet>(null);
  const [adv, setAdv] = useState(false);
  const [openOvr, setOpenOvr] = useState<string | null>(null);
  const [showErr, setShowErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState<PeakRule[] | null>(null);
  const [pw, setPw] = useState('5'); const [pf, setPf] = useState('17:00'); const [pto, setPto] = useState('20:00'); const [pp, setPp] = useState('20');
  const peakList = rules ?? peak.data ?? [];
  const scroll = useRef<ScrollView>(null);
  const ys = useRef<Record<Sec, number>>({ main: 0, team: 0, settings: 0, client: 0 });
  const [active, setActive] = useState<Sec>('main');

  const errs = showErr ? serviceErrors(d) : [];
  const err = (k: 'name' | 'price' | 'dur' | 'priceMax' | 'priceMaxLow', msg: string) => (errs.includes(k) ? msg : null);
  const activeStaff = (staff.data ?? []).filter((s) => s.isActive !== false);
  const catName = allCats.find((c) => String(c.id) === d.cat)?.name;

  async function save(next = false) {
    const e = serviceErrors(d);
    if (e.length) {
      setShowErr(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toast(tr('fm.errFix'), 'error');
      scroll.current?.scrollTo({ y: ys.current.main, animated: true });
      return;
    }
    const body = buildServiceBody(d, !!service);
    setBusy(true);
    try {
      if (service) { await apiX.updateServiceFull(sid, service.id, body); if (rules && can(salon, 'service.price')) await apiB.savePeak(sid, service.id, rules); } else await apiX.createService(sid, body);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      bump();
      if (next) toast(tr('v8f.savedNext'), 'success');
      onSaved(next);
    } catch (x) {
      toast((x as Error).message, 'error');
    } finally { setBusy(false); }
  }
  function archive() {
    if (!service) return;
    Alert.alert(tr('sx.archiveConfirm'), undefined, [{ text: tr('common.cancel'), style: 'cancel' }, { text: tr('sx.archive'), style: 'destructive', onPress: () => {
      void apiX.archiveService(sid, service.id).then(() => { bump(); onSaved(); }).catch((x: Error) => toast(x.message, 'error'));
    } }]);
  }
  async function createCat(name: string) {
    try { const c = await apiX.createCategory(sid, { name }); setExtraCats((a) => [...a, c]); set('cat', String(c.id)); onCatsChanged(); } catch (x) { toast((x as Error).message, 'error'); throw x; }
  }
  const go = (s: Sec) => { setActive(s); scroll.current?.scrollTo({ y: Math.max(0, ys.current[s] - 8), animated: true }); };
  const onScroll = (y: number) => { const order: Sec[] = ['client', 'settings', 'team', 'main']; const hit = order.find((s) => y + 120 >= ys.current[s]) ?? 'main'; if (hit !== active) setActive(hit); };

  const parLabel = (v: string) => (v === '0' ? tr('v8f.parUnl') : v === '1' ? tr('v8f.parNone') : tr('v8f.parPlus', { n: Math.max(0, Number(v) - 1) }));
  const taxLabel = (v: string) => (v.trim() === '' ? tr('v8f.taxDefault') : `${v.trim()}%`);
  const intLabel = (v: string) => (v === '0' ? tr('fm.intervalSalon') : fmtDur(Number(v)));
  const typeLabel = (v: string) => (v === 'package' ? tr('pa.typePackage') : v === 'course' ? tr('pa.typeCourse') : tr('pa.typeStandard'));
  const nav: { k: Sec; label: string }[] = [{ k: 'main', label: tr('fm.navMain') }, { k: 'team', label: tr('fm.navTeam') }, { k: 'settings', label: tr('fm.navSettings') }, { k: 'client', label: tr('fm.navClient') }];

  const navBar = (
    <View style={{ flexDirection: desk ? 'column' : 'row', gap: desk ? 2 : 6, paddingHorizontal: desk ? 0 : 20, paddingBottom: desk ? 0 : 10 }}>
      {nav.map((n) => {
        const on = active === n.k;
        return (
          <Pressable key={n.k} onPress={() => go(n.k)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={n.label}
            style={desk ? { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? t.fill : 'transparent' } : { height: 32, paddingHorizontal: 13, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? t.ink : t.fill }}>
            <Text style={{ fontFamily: on ? font.b : font.s, fontSize: 13.5, color: desk ? (on ? t.ink : t.muted) : on ? t.canvas : t.ink }}>{n.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const ptOpts: { value: PriceMode; label: string }[] = [{ value: 'FIXED', label: tr('fm.pFixed') }, { value: 'FROM', label: tr('fm.pFrom') }, { value: 'RANGE', label: tr('fm.pRange') }, { value: 'FREE', label: tr('fm.pFree') }];

  const form = (
    <>
      {!desk ? <View style={{ marginBottom: 22 }}><Preview d={d} currency={cur} catName={catName} /></View> : null}

      <FGroup title={tr('fm.secMain')} hint={service ? undefined : tr('fm.secMainHint')} onLayout={(y) => { ys.current.main = y; }}>
        <FInput label={tr('fm.name')} value={d.name} onChangeText={(v) => set('name', v)} placeholder={tr('fm.namePh')} autoCapitalize="sentences" autoFocus={!service && desk} maxLength={255} error={err('name', tr('fm.errName'))} />
        <FSelect label={tr('fm.duration')} value={fmtDur(Math.round(num(d.dur)))} onPress={() => setSheet('dur')} error={err('dur', tr('fm.errDur'))} />
        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: d.ptype === 'FREE' ? 12 : 4, gap: 8 }}>
          <Text style={{ fontFamily: font.s, fontSize: 12.5, color: t.ink3 }}>{tr('fm.priceType')}</Text>
          <Segmented label={tr('fm.priceType')} options={ptOpts} value={d.ptype} onChange={(v) => { set('ptype', v); }} />
          {d.ptype === 'FREE' ? <Text style={{ fontFamily: font.r, fontSize: 13, color: t.muted }}>{tr('fm.freeNote')}</Text> : null}
        </View>
        {d.ptype === 'FREE' ? null : d.ptype === 'RANGE' ? (
          <Pair>
            <FInput label={tr('fm.priceMin')} value={d.price} onChangeText={(v) => set('price', v)} editable={mayPrice} keyboardType="decimal-pad" placeholder="0" suffix={cur === 'AZN' ? '₼' : cur} error={err('price', tr('fm.errPrice'))} />
            <FInput label={tr('fm.priceMax')} value={d.priceMax} onChangeText={(v) => set('priceMax', v)} editable={mayPrice} keyboardType="decimal-pad" placeholder="0" suffix={cur === 'AZN' ? '₼' : cur} error={err('priceMax', tr('fm.errPriceMaxMissing')) ?? err('priceMaxLow', tr('fm.errPriceMax'))} />
          </Pair>
        ) : (
          <FInput label={tr('fm.price')} value={d.price} onChangeText={(v) => set('price', v)} editable={mayPrice} keyboardType="decimal-pad" placeholder="0" suffix={cur === 'AZN' ? '₼' : cur} error={err('price', tr('fm.errPrice'))} />
        )}
      </FGroup>

      <FGroup title={tr('fm.secMore')}>
        <FSelect label={tr('fm.category')} value={catName ?? tr('fm.noCategory')} onPress={() => setSheet('cat')} />
        <FInput label={tr('fm.description')} value={d.desc} onChangeText={(v) => set('desc', v)} placeholder={tr('fm.descPh')} multiline autoCapitalize="sentences" />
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
        <FSelect label={tr('fm.type')} value={typeLabel(d.stype)} onPress={() => setSheet('type')} />
      </FGroup>

      <FGroup title={tr('fm.secTeam')} hint={tr('fm.secTeamHint')} onLayout={(y) => { ys.current.team = y; }}>
        {staff.loading && !staff.data ? <View style={{ padding: 12 }}><Skeleton rows={2} height={44} /></View> : null}
        {activeStaff.length ? (
          <Pressable onPress={() => set('ids', d.ids.length === activeStaff.length ? [] : activeStaff.map((s) => String(s.id)))} accessibilityRole="checkbox" accessibilityState={{ checked: d.ids.length === activeStaff.length }} accessibilityLabel={tr('fm.all')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16 }}>
            <Check on={d.ids.length === activeStaff.length} partial={d.ids.length > 0 && d.ids.length < activeStaff.length} />
            <Text style={{ flex: 1, fontFamily: font.b, fontSize: 15, color: t.ink }}>{tr('fm.all')}</Text>
            <Text style={{ fontFamily: font.m, fontSize: 13, color: t.muted }}>{tr('fm.selected', { n: d.ids.length, m: activeStaff.length })}</Text>
          </Pressable>
        ) : null}
        {activeStaff.map((s) => {
          const id = String(s.id); const on = d.ids.includes(id); const o = d.ovr[id]; const open = openOvr === id;
          const ovTxt = o && (o.price.trim() || o.min.trim()) ? tr('fm.ownSet', { v: [o.price.trim() ? money(num(o.price), cur) : '', o.min.trim() ? fmtDur(Math.round(num(o.min))) : ''].filter(Boolean).join(' · ') }) : null;
          return (
            <View key={id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingLeft: 16, paddingRight: 8 }}>
                <Pressable onPress={() => set('ids', on ? d.ids.filter((x) => x !== id) : [...d.ids, id])} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s.name}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                  <Check on={on} />
                  <Avatar name={s.name} size={34} uri={s.avatarUrl} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontFamily: font.s, fontSize: 15, color: t.ink }}>{s.name}</Text>
                    {on && ovTxt ? <Text numberOfLines={1} style={{ fontFamily: font.m, fontSize: 12.5, color: t.vtext }}>{ovTxt}</Text> : s.position ? <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 12.5, color: t.muted }}>{s.position}</Text> : null}
                  </View>
                </Pressable>
                {on ? (
                  <Pressable onPress={() => setOpenOvr(open ? null : id)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${s.name}: ${tr('fm.ownPrice')}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 10, borderRadius: 17, backgroundColor: open ? t.vsoft : 'transparent' }}>
                    <Icon name="tag" size={16} color={ovTxt ? t.vtext : t.ink3} />
                    <Icon name={open ? 'chevu' : 'chevd'} size={14} color={t.ink3} />
                  </Pressable>
                ) : null}
              </View>
              {on && open ? (
                <View style={{ borderTopWidth: 1, borderTopColor: t.hair, backgroundColor: t.dark ? t.fill : '#fcfaf7' }}>
                  <Text style={{ fontFamily: font.r, fontSize: 12.5, color: t.muted, paddingHorizontal: 16, paddingTop: 10 }}>{tr('fm.ownHint')}</Text>
                  <Pair>
                    <FInput label={tr('fm.price')} value={o?.price ?? ''} onChangeText={(v) => set('ovr', { ...d.ovr, [id]: { price: v, min: d.ovr[id]?.min ?? '' } })} keyboardType="decimal-pad" placeholder={d.price || '—'} suffix={cur === 'AZN' ? '₼' : cur} />
                    <FInput label={tr('fm.duration')} value={o?.min ?? ''} onChangeText={(v) => set('ovr', { ...d.ovr, [id]: { price: d.ovr[id]?.price ?? '', min: v } })} keyboardType="number-pad" placeholder={d.dur || '—'} suffix={tr('fm.min')} />
                  </Pair>
                </View>
              ) : null}
            </View>
          );
        })}
        {staff.data && !activeStaff.length ? <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted, padding: 16 }}>{tr('fm.nobody')}</Text> : null}
      </FGroup>

      <FGroup title={tr('fm.secSettings')} onLayout={(y) => { ys.current.settings = y; }}>
        <FSwitch label={tr('fm.online')} hint={tr('fm.onlineHint')} value={d.visible} onChange={(v) => set('visible', v)} />
        <FSelect label={tr('fm.interval')} sub={tr('fm.intervalHint')} value={intLabel(d.bInt)} onPress={() => setSheet('int')} />
        <FSwitch label={tr('fm.group')} hint={tr('fm.groupHint')} value={d.isClass} onChange={(v) => set('isClass', v)}>
          <FInput label={tr('fm.groupMax')} value={d.maxP} onChangeText={(v) => set('maxP', v)} keyboardType="number-pad" />
        </FSwitch>
        <FSwitch label={tr('fm.mobile')} value={d.mobile} onChange={(v) => set('mobile', v)}>
          <Pair>
            <FInput label={tr('pa.travelFee')} value={d.travel} onChangeText={(v) => set('travel', v)} keyboardType="decimal-pad" placeholder="0" suffix={cur === 'AZN' ? '₼' : cur} />
            <FInput label={tr('pa.area')} value={d.area} onChangeText={(v) => set('area', v)} maxLength={500} />
          </Pair>
        </FSwitch>
        <FSwitch label={tr('fm.virtual')} value={d.virtual} onChange={(v) => set('virtual', v)} />
      </FGroup>

      <Disclosure title={tr('fm.advanced')} hint={tr('fm.advancedHint')} open={adv} onToggle={() => setAdv((x) => !x)}>
        <FGroup>
          <Pair>
            <FInput label={tr('fm.bufBefore')} value={d.padB} onChangeText={(v) => set('padB', v)} keyboardType="number-pad" suffix={tr('fm.min')} />
            <FInput label={tr('fm.cleanup')} value={d.padA} onChangeText={(v) => set('padA', v)} keyboardType="number-pad" suffix={tr('fm.min')} />
          </Pair>
          <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
            <Text style={{ fontFamily: font.s, fontSize: 12.5, color: t.ink3 }}>{tr('fm.cleanupPct')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[10, 15, 20, 25, 50].map((pc) => {
                const m = Math.round((Math.round(num(d.dur)) || 0) * pc / 100); const on = String(m) === d.padA && m > 0;
                return (
                  <Pressable key={pc} onPress={() => set('padA', String(m))} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${pc}%`}
                    style={{ height: 32, paddingHorizontal: 11, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? t.ink : t.fill }}>
                    <Text style={{ fontFamily: font.s, fontSize: 13, color: on ? t.canvas : t.ink }}>{pc}% · {m} {tr('fm.min')}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Pair>
            <FInput label={tr('fm.procDuring')} value={d.procD} onChangeText={(v) => set('procD', v)} keyboardType="number-pad" suffix={tr('fm.min')} />
            <FInput label={tr('fm.procAfter')} value={d.procA} onChangeText={(v) => set('procA', v)} keyboardType="number-pad" suffix={tr('fm.min')} />
          </Pair>
          <FSelect label={tr('fm.parallel')} value={parLabel(d.parallel)} onPress={() => setSheet('par')} />
          <FSelect label={tr('fm.tax')} value={taxLabel(d.taxRate)} onPress={() => setSheet('tax')} />
          {payOff ? null : (
          <FInput label={`${tr('fm.deposit')} · ${tr('fm.depositHint')}`} value={d.deposit} onChangeText={(v) => set('deposit', v)} keyboardType="number-pad" placeholder="0" suffix="%" />
          )}
          {(rtypes.data ?? []).length ? <FSelect label={tr('fm.resource')} value={(rtypes.data ?? []).find((r) => String(r.id) === d.resId)?.name ?? tr('hx.resNone')} onPress={() => setSheet('res')} /> : null}
          <Pair>
            <FInput label={tr('fm.availFrom')} value={d.availFrom} onChangeText={(v) => set('availFrom', v)} placeholder="2026-12-01" keyboardType="numbers-and-punctuation" maxLength={10} />
            <FInput label={tr('fm.availTo')} value={d.availTo} onChangeText={(v) => set('availTo', v)} placeholder="2027-01-31" keyboardType="numbers-and-punctuation" maxLength={10} />
          </Pair>
        </FGroup>
        {/* PERMS-2026-12: peak prices are service.price */}
        {service && can(salon, 'service.price') ? (
          <FGroup title={tr('ad.peak')} hint={tr('ad.peakHint')}>
            {peakList.map((r, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 48 }}>
                <Text style={{ fontFamily: font.s, fontSize: 14.5, color: t.ink }}>{r.weekday} · {r.startTime.slice(0, 5)}-{r.endTime.slice(0, 5)} · +{r.percent}%</Text>
                <Pressable onPress={() => setRules(peakList.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={tr('lk.delete')} hitSlop={8}><Icon name="trash" size={18} color={t.gink} /></Pressable>
              </View>
            ))}
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1 }}><FInput label={tr('ad.weekday')} value={pw} onChangeText={setPw} keyboardType="number-pad" maxLength={1} /></View>
              <View style={{ flex: 1.3 }}><FInput label="→" value={pf} onChangeText={setPf} keyboardType="numbers-and-punctuation" maxLength={5} /></View>
              <View style={{ flex: 1.3 }}><FInput label="←" value={pto} onChangeText={setPto} keyboardType="numbers-and-punctuation" maxLength={5} /></View>
              <View style={{ flex: 1 }}><FInput label={tr('ad.percent')} value={pp} onChangeText={setPp} keyboardType="number-pad" /></View>
            </View>
            <AddRow label={tr('ad.addRule')} onPress={() => { const w = Number(pw); const p = Number(pp); if (!(w >= 1 && w <= 7) || !/^\d{2}:\d{2}$/.test(pf) || !/^\d{2}:\d{2}$/.test(pto) || pto <= pf || !(p > 0)) { toast(tr('hr.badTime'), 'error'); return; } setRules([...peakList, { weekday: w, startTime: pf, endTime: pto, percent: p }]); }} />
          </FGroup>
        ) : null}
      </Disclosure>

      <FGroup title={tr('fm.secClient')} onLayout={(y) => { ys.current.client = y; }}>
        <FInput label={tr('fm.message')} value={d.msg} onChangeText={(v) => set('msg', v)} placeholder={tr('fm.messagePh')} multiline autoCapitalize="sentences" />
        {d.qs.map((q, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 8 }}>
            <View style={{ flex: 1 }}><FInput label={`${tr('fm.question')} ${i + 1}`} value={q.text} onChangeText={(v) => set('qs', d.qs.map((x, j) => (j === i ? { ...x, text: v } : x)))} maxLength={300} autoCapitalize="sentences" /></View>
            <Text style={{ fontFamily: font.m, fontSize: 12.5, color: t.muted, marginRight: 6 }}>{tr('fm.required')}</Text>
            <Toggle on={q.required} onChange={(v) => set('qs', d.qs.map((x, j) => (j === i ? { ...x, required: v } : x)))} label={tr('fm.required')} />
            <Pressable onPress={() => set('qs', d.qs.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={tr('lk.delete')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="trash" size={18} color={t.gink} /></Pressable>
          </View>
        ))}
        {d.qs.length < 10 ? <AddRow label={tr('fm.addQuestion')} onPress={() => set('qs', [...d.qs, { text: '', required: false }])} /> : null}
      </FGroup>

      {service && can(salon, 'service.delete') ? (
        <Pressable onPress={archive} accessibilityRole="button" accessibilityLabel={tr('sx.archive')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, marginBottom: 10 }}>
          <Icon name="box" size={18} color={t.gink} />
          <Text style={{ fontFamily: font.s, fontSize: 14.5, color: t.gink }}>{tr('sx.archive')}</Text>
        </Pressable>
      ) : null}
    </>
  );

  return (
    <Screen>
      <Header title={service ? tr('fm.editTitle') : tr('fm.newTitle')} subtitle={service ? tr('fm.editSub') : tr('fm.newSub')} onBack={onClose} />
      {!desk ? navBar : null}
      <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 32, paddingHorizontal: desk ? 20 : 0 }}>
        <ScrollView ref={scroll} style={{ flex: 1, maxWidth: desk ? 720 : undefined }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEventThrottle={64}
          onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
          contentContainerStyle={{ paddingHorizontal: desk ? 0 : 16, paddingTop: 4, paddingBottom: 40 }}>
          {form}
        </ScrollView>
        {desk ? (
          <View style={{ width: 320, paddingTop: 4, gap: 22 }}>
            <Preview d={d} currency={cur} catName={catName} />
            {navBar}
          </View>
        ) : null}
      </View>
      <FormFooter maxWidth={desk ? 1072 : undefined} primary={maySave ? { label: tr('fm.save'), onPress: () => void save(), loading: busy } : { label: tr('fm.cancel'), onPress: onClose }}
        secondary={!maySave ? undefined : service ? { label: tr('fm.cancel'), onPress: onClose } : { label: tr('fm.saveNext'), onPress: () => void save(true) }} />

      <DurationSheet open={sheet === 'dur'} onClose={() => setSheet(null)} title={tr('fm.duration')} value={Math.round(num(d.dur)) || 60} onPick={(m) => set('dur', String(m))} />
      <SelectSheet open={sheet === 'cat'} onClose={() => setSheet(null)} title={tr('fm.category')} search onCreate={can(salon, 'category.manage') ? createCat : undefined} emptyText={tr('fm.catEmpty')} value={d.cat} onPick={(v) => set('cat', v)}
        options={[{ value: '', label: tr('fm.noCategory') }, ...allCats.map((c) => ({ value: String(c.id), label: c.name }))]} />
      <SelectSheet open={sheet === 'type'} onClose={() => setSheet(null)} title={tr('fm.type')} value={d.stype} onPick={(v) => set('stype', v)}
        options={['standard', 'package', 'course'].filter((v) => v === 'standard' || pkgOn || v === d.stype).map((v) => ({ value: v, label: typeLabel(v) }))} />
      <SelectSheet open={sheet === 'int'} onClose={() => setSheet(null)} title={tr('fm.interval')} value={d.bInt} onPick={(v) => set('bInt', v)}
        options={[...INTERVALS, ...(INTERVALS.includes(d.bInt) ? [] : [d.bInt])].map((v) => ({ value: v, label: intLabel(v) }))} />
      <SelectSheet open={sheet === 'par'} onClose={() => setSheet(null)} title={tr('fm.parallel')} value={d.parallel} onPick={(v) => set('parallel', v)}
        options={[...['1', '2', '3', '4'], ...(['0', '1', '2', '3', '4'].includes(d.parallel) ? [] : [d.parallel]), '0'].map((v) => ({ value: v, label: parLabel(v) }))} />
      <SelectSheet open={sheet === 'tax'} onClose={() => setSheet(null)} title={tr('fm.tax')} value={d.taxRate.trim()} onPick={(v) => set('taxRate', v)}
        options={[...TAXES, ...(TAXES.includes(d.taxRate.trim()) ? [] : [d.taxRate.trim()])].map((v) => ({ value: v, label: taxLabel(v) } as Opt))} />
      <SelectSheet open={sheet === 'res'} onClose={() => setSheet(null)} title={tr('fm.resource')} value={d.resId} onPick={(v) => set('resId', v)}
        options={[{ value: '', label: tr('hx.resNone') }, ...(rtypes.data ?? []).map((r) => ({ value: String(r.id), label: r.name }))]} />
    </Screen>
  );
}

/** Round checkbox (hub staff list). */
function Check({ on, partial }: { on: boolean; partial?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: on || partial ? t.violet : 'transparent', borderWidth: on || partial ? 0 : 1.5, borderColor: t.faint }}>
      {on ? <Icon name="check" size={14} color="#fff" /> : partial ? <View style={{ width: 10, height: 2, borderRadius: 1, backgroundColor: '#fff' }} /> : null}
    </View>
  );
}

/** "+ Add ..." row at the bottom of a group card. */
export function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: t.vsoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={15} color={t.vtext} /></View>
      <Text style={{ fontFamily: font.b, fontSize: 14.5, color: t.vtext }}>{label}</Text>
    </Pressable>
  );
}
