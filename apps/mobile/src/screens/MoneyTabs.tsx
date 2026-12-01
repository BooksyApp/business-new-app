import { can } from '@/lib/access';
import { useApp } from '@/lib/app';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Line, ToggleRow, num } from '@/components/form';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Btn, Card, ErrorState, Field, Pill, Skeleton, StateView } from '@/components/ui';
import { t as tr } from '@/i18n';
import { ComingSoonGate, ComingSoonNote } from '@/components/ComingSoon';
import { usePlatform } from '@/lib/platform';
import { toDay } from '@/lib/api';
import { apiM, type PayoutBatch } from '@/lib/api-money';
import { addDays, dateLabel, fromIso, money } from '@/lib/format';
import { toast } from '@/lib/toast';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';
// perm-guard: payout.view (PayoutsTab: Finance tab)
// perm-guard: deposit.view (DepositsTab: Finance tab)
// perm-guard: finance.settings (MoneySettingsTab: Finance tab)

const N = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const d = (s?: string | null) => (s ? dateLabel(fromIso(String(s).slice(0, 10))) : '');

/** Money > Payouts: what online payments will pay out next, bank, and the history of batches with their lines. */
export function PayoutsTab({ sid, cur }: { sid: string; cur?: string }) {
  const { t } = useTheme();
  const walletOff = !usePlatform().walletEnabled; // payout history stays readable
  const q = useLoad(() => apiM.payouts(sid), [sid]);
  const [open, setOpen] = useState<string | null>(null);
  const [full, setFull] = useState<Record<string, PayoutBatch>>({});
  const m = (v: unknown) => money(N(v), cur);
  const toggle = (b: PayoutBatch) => {
    const k = String(b.id);
    if (open === k) { setOpen(null); return; }
    setOpen(k);
    if (!full[k]) void apiM.payout(sid, b.id).then((x) => setFull((f) => ({ ...f, [k]: x }))).catch(() => {});
  };
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={() => void q.reload()} />;
  if (!q.data) return <Skeleton rows={3} height={80} />;
  const o = q.data;
  const tone = (s: string) => (s === 'PAID' ? 'ok' : s === 'FAILED' ? 'guava' : s === 'IN_TRANSIT' ? 'violet' : 'muted') as 'ok' | 'guava' | 'violet' | 'muted';
  return (
    <>
      {walletOff ? <ComingSoonNote kind="wallet" /> : null}
      <Card style={{ gap: 2 }}>
        <Text style={{ fontFamily: font.x, fontSize: 16, color: t.ink }}>{tr('mn.pending')}</Text>
        <Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{[o.pending?.periodStart && o.pending?.periodEnd ? tr('mn.period', { a: d(o.pending.periodStart), b: d(o.pending.periodEnd) }) : '', o.pending?.expectedOn ? tr('mn.expectedOn', { d: d(o.pending.expectedOn) }) : ''].filter(Boolean).join(' · ')}</Text>
        <Line label={tr('mn.gross')} value={m(o.pending?.gross)} />
        <Line label={tr('mn.refunds')} value={`-${m(o.pending?.refunds)}`} />
        <Line label={tr('mn.fee', { p: N(o.feePercent) })} value={`-${m(o.pending?.fee)}`} />
        <Line bold label={tr('mn.net')} value={m(o.pending?.net)} />
      </Card>
      <Card><Line label={tr('mn.paidTotal')} value={m(o.totals?.paid)} /><Line label={tr('mn.onTheWay')} value={m(o.totals?.on_the_way)} /><Line label={tr('mn.feesTotal')} value={m(o.totals?.fees)} /></Card>
      <Card style={{ gap: 2 }}>
        <Text style={{ fontFamily: font.x, fontSize: 16, color: t.ink }}>{tr('mn.bank')}</Text>
        <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{o.bank?.payout_iban ? `${o.bank.payout_account_name ?? ''} · ${o.bank.payout_iban}` : tr('mn.bankNone')}</Text>
      </Card>
      <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 17, color: t.ink, marginTop: 6 }}>{tr('mn.batches')}</Text>
      {(o.batches ?? []).length === 0 ? <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{tr('mn.noBatches')}</Text> : (o.batches ?? []).map((b) => {
        const k = String(b.id); const det = full[k];
        return (
          <Card key={k} onPress={() => toggle(b)} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: font.x, fontSize: 15, color: t.ink }}>{tr('mn.period', { a: d(b.period_start), b: d(b.period_end) })}</Text>
              <Pill text={tr(`mn.st${b.status}` as 'mn.stPAID')} tone={tone(b.status)} />
            </View>
            <Line bold label={tr('mn.net')} value={m(b.net_amount)} />
            <Text style={{ fontFamily: font.m, fontSize: 13, color: t.muted }}>{[b.paid_at ? tr('mn.paidAt', { d: d(b.paid_at) }) : b.expected_on ? tr('mn.expectedOn', { d: d(b.expected_on) }) : '', b.reference ? tr('mn.ref', { r: b.reference }) : ''].filter(Boolean).join(' · ')}</Text>
            {open === k ? (
              det ? ((det.items ?? []).length ? (det.items ?? []).map((it) => <Line key={String(it.id)} label={`${tr(`mn.k${it.kind}` as 'mn.kSALE')} · ${it.description ?? ''}`} value={`${it.kind === 'SALE' || N(it.amount) >= 0 ? '' : '-'}${m(Math.abs(N(it.amount)))}`} />) : <Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{tr('mn.noItems')}</Text>) : <Skeleton rows={1} height={40} />
            ) : null}
          </Card>
        );
      })}
    </>
  );
}

/** Money > Deposits: no-show deposits waiting to be kept, and the ones kept in the last 90 days. */
export function DepositsTab({ sid, cur }: { sid: string; cur?: string }) {
  const { t } = useTheme();
  const from = toDay(addDays(new Date(), -90)); const to = toDay(new Date());
  // PERMS-2026-12: keeping a deposit is deposit.forfeit; the eligible list and its buttons are hidden without it.
  const { salon } = useApp();
  const mayKeep = can(salon, 'deposit.forfeit');
  const rep = useLoad(() => apiM.forfeits(sid, from, to), [sid]);
  const cand = useLoad(() => (mayKeep ? apiM.forfeitCandidates(sid) : Promise.resolve([] as Awaited<ReturnType<typeof apiM.forfeitCandidates>>)), [sid, mayKeep]);
  const [busy, setBusy] = useState<string | null>(null);
  const m = (v: unknown) => money(N(v), cur);
  const keep = (id: string, name: string | null) => Alert.alert(tr('mn.keepAsk'), `${name ?? ''} ${tr('mn.keepBody')}`.trim(), [
    { text: tr('common.cancel'), style: 'cancel' },
    { text: tr('mn.keep'), onPress: () => { setBusy(id); apiM.keepDeposit(sid, id, tr('mn.noShowReason')).then(() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); toast(tr('mn.keptDone'), 'success'); void rep.reload(); void cand.reload(); }).catch((e) => toast((e as Error).message, 'error')).finally(() => setBusy(null)); } },
  ]);
  if ((rep.error && !rep.data) || (cand.error && !cand.data)) return <ErrorState error={(rep.error ?? cand.error) as Error} onRetry={() => { void rep.reload(); void cand.reload(); }} />;
  if (!rep.data || !cand.data) return <Skeleton rows={3} height={80} />;
  const r = rep.data;
  return (
    <>
      <Card><Line bold label={tr('mn.kept')} value={m(r.totals?.kept)} /><Line label={tr('mn.keptBookings', { n: N(r.totals?.bookings) })} value="" />
        {N(r.uncovered?.bookings) > 0 ? <Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{tr('mn.lost', { n: N(r.uncovered.bookings), m: m(r.uncovered.lost) })}</Text> : null}</Card>
      {mayKeep ? <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 17, color: t.ink, marginTop: 6 }}>{tr('mn.eligible')}</Text> : null}
      {!mayKeep ? null : (cand.data ?? []).length === 0 ? <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{tr('mn.noEligible')}</Text> : (cand.data ?? []).map((c) => (
        <Card key={c.id} style={{ gap: 4 }}>
          <Line label={c.client_name ?? c.client_phone ?? '-'} value={m(c.deposit_amount)} bold />
          <Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{[d(c.appointment_date), String(c.start_time ?? '').slice(0, 5), c.staff_name].filter(Boolean).join(' · ')}</Text>
          <Btn label={tr('mn.keep')} variant="secondary" loading={busy === c.id} onPress={() => keep(c.id, c.client_name)} />
        </Card>
      ))}
      <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 17, color: t.ink, marginTop: 6 }}>{tr('mn.keptList')}</Text>
      {(r.kept ?? []).length === 0 ? <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{tr('mn.noKept')}</Text> : (r.kept ?? []).map((k) => (
        <Card key={String(k.id)}><Line label={`${k.client_name ?? '-'} · ${d(k.appointment_date)}`} value={m(k.amount)} />{k.reason ? <Text style={{ fontFamily: font.m, fontSize: 13, color: t.muted }}>{k.reason}</Text> : null}</Card>
      ))}
    </>
  );
}

/** Money > Settings: tax, invoice entity, tips, bank account for online payouts. Blank text is left alone (server COALESCEs). */
export function MoneySettingsTab({ sid }: { sid: string }) {
  const { t } = useTheme();
  const payOff = !usePlatform().onlinePayments;
  const q = useLoad(() => apiM.moneySettings(sid), [sid]);
  const [f, setF] = useState({ rate: '', tax: '', name: '', addr: '', presets: '', iban: '', acc: '' });
  const [incl, setIncl] = useState(true); const [tips, setTips] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const s = q.data; if (!s) return;
    setF({ rate: s.tax_rate != null ? String(s.tax_rate) : '', tax: s.tax_number ?? '', name: s.legal_name ?? '', addr: s.legal_address ?? '', presets: s.tip_presets ?? '10,15,20', iban: s.payout_iban ?? '', acc: s.payout_account_name ?? '' });
    setIncl(s.prices_include_tax !== false); setTips(s.tips_enabled !== false);
  }, [q.data]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const txt = (v: string) => (v.trim() === '' ? undefined : v.trim());
  const save = async () => {
    setBusy(true);
    try {
      const r = num(f.rate);
      await apiM.saveMoneySettings(sid, { taxRatePercent: Number.isFinite(r) ? r : undefined, pricesIncludeTax: incl, taxNumber: txt(f.tax), legalName: txt(f.name), legalAddress: txt(f.addr), tipsEnabled: tips, tipPresets: txt(f.presets), payoutIban: txt(f.iban), payoutAccountName: txt(f.acc) });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); toast(tr('mn.saved'), 'success'); void q.reload();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={() => void q.reload()} />;
  if (!q.data) return <Skeleton rows={4} height={64} />;
  const rate = N(num(f.rate));
  const ex = incl ? tr('mn.exTaxIn', { a: (100 / (1 + rate / 100)).toFixed(2), b: (100 - 100 / (1 + rate / 100)).toFixed(2) }) : tr('mn.exTaxEx', { a: (100 * (1 + rate / 100)).toFixed(2) });
  const sh = (s: string) => <Text accessibilityRole="header" style={{ fontFamily: font.x, fontSize: 17, color: t.ink, marginTop: 6 }}>{s}</Text>;
  return (
    <>
      {sh(tr('mn.tax'))}
      <Field label={tr('mn.taxRate')} value={f.rate} onChangeText={set('rate')} keyboardType="decimal-pad" />
      <ToggleRow label={tr('mn.includeTax')} hint={ex} value={incl} onChange={setIncl} />
      {sh(tr('mn.section'))}
      <Field label={tr('mn.taxNumber')} value={f.tax} onChangeText={set('tax')} />
      <Field label={tr('mn.legalName')} value={f.name} onChangeText={set('name')} />
      <Field label={tr('mn.legalAddress')} value={f.addr} onChangeText={set('addr')} />
      {sh(tr('fn.tips'))}
      <ToggleRow label={tr('mn.tipsOn')} value={tips} onChange={setTips} />
      <Field label={tr('mn.tipPresets')} value={f.presets} onChangeText={set('presets')} keyboardType="numbers-and-punctuation" />
      {sh(tr('mn.bank'))}
      <ComingSoonGate off={payOff} kind="payment">
      <Field label={tr('mn.payoutAccount')} value={f.acc} onChangeText={set('acc')} />
      <Field label={tr('mn.payoutIban')} value={f.iban} onChangeText={set('iban')} autoCapitalize="characters" autoCorrect={false} />
      </ComingSoonGate>
      {q.data.platform_fee_percent != null ? <Text style={{ fontFamily: font.m, fontSize: 13.5, color: t.muted }}>{tr('mn.platformFee', { p: N(q.data.platform_fee_percent) })}</Text> : null}
      <Btn label={tr('common.save')} loading={busy} onPress={() => void save()} />
    </>
  );
}
