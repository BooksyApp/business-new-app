import { can } from '@/lib/access';
import { useApp } from '@/lib/app';
import { View } from 'react-native';
import { BarRow, Card, SecHead, T } from '@/components/kit';
import { Line } from '@/components/form';
import { Text } from '@/components/Text';
import { Btn } from '@/components/ui';
import { t as tr } from '@/i18n';
import { apiAn } from '@/lib/api-money';
import { shareCsv } from '@/lib/csv';
import { money, weekdayShort } from '@/lib/format';
import { methodLabel } from '@/lib/receipt';
import { toast } from '@/lib/toast';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

const N = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const dayIdx = (k: string) => { const i = DAYS.indexOf(String(k).slice(0, 3).toUpperCase()); return i >= 0 ? i : Number(k) % 7; };

/** Reports > details for the chosen range: revenue by method / weekday / hour, no-show and discount impact, clients, per-staff detail, CSV export. */
export function AnalyticsDetail({ sid, cur, from, to }: { sid: string; cur?: string; from: string; to: string }) {
  const { t } = useTheme();
  // PERMS-2026-12: each block (and its figures) only for the report key it needs; nothing is fetched for the others.
  const { salon } = useApp();
  const k = (key: string) => can(salon, key);
  const rev = useLoad(() => (k('report.revenue') ? apiAn.revenue(sid, from, to).catch(() => null) : Promise.resolve(null)), [sid, from, to]);
  const cli = useLoad(() => (k('report.clients') ? apiAn.clients(sid, from, to).catch(() => null) : Promise.resolve(null)), [sid, from, to]);
  const per = useLoad(() => (k('report.team') ? apiAn.performance(sid, from, to).catch(() => null) : Promise.resolve(null)), [sid, from, to]);
  const ns = useLoad(() => (k('report.bookings') ? apiAn.noShows(sid, from, to).catch(() => null) : Promise.resolve(null)), [sid, from, to]);
  const dc = useLoad(() => (k('report.revenue') ? apiAn.discounts(sid, from, to).catch(() => null) : Promise.resolve(null)), [sid, from, to]);
  const m = (v: unknown) => money(N(v), cur);
  const sh = (s: string) => <SecHead title={s} style={{ marginHorizontal: 0 }} />;
  const R = rev.data; const C = cli.data; const P = per.data?.staffDetails ?? []; const NS = ns.data?.totals; const D = dc.data?.totals;
  const meth = (R?.revenueByPaymentMethod ?? []).filter((x) => N(x.revenue) > 0);
  const wd = Array.from({ length: 7 }, () => 0);
  Object.entries(R?.revenueByDayOfWeek ?? {}).forEach(([k, v]) => { wd[dayIdx(k)] += N(v); });
  const wdMax = Math.max(1, ...wd);
  const hours = (R?.revenueByHour ?? []).filter((x) => N(x.revenue) > 0);
  const hMax = Math.max(1, ...hours.map((x) => N(x.revenue)));
  const mMax = Math.max(1, ...meth.map((x) => N(x.revenue)));

  const exportCsv = async () => {
    const rows: (string | number)[][] = [['Date', 'Revenue', 'Bookings'], ...(R?.revenueByDay ?? []).map((x) => [x.date, N(x.revenue), N(x.bookings)])];
    if (meth.length) rows.push([], [tr('mn.aMethod'), 'Revenue', 'Transactions'], ...meth.map((x) => [x.paymentMethod, N(x.revenue), N(x.transactions)]));
    if (P.length) rows.push([], [tr('mn.aStaff'), 'Bookings', 'Revenue', 'Avg ticket'], ...P.map((x) => [x.staffName, N(x.bookings), N(x.revenue), N(x.averageTicket)]));
    if (!(await shareCsv(`booqi-${from}-${to}.csv`, rows))) toast(tr('mn.aExportFail'), 'error');
  };
  const none = !R && !C && !P.length && !NS && !D;
  return (
    <View style={{ marginHorizontal: 20, marginTop: 6 }}>
      {R?.revenueByDay?.length ? <Btn label={tr('mn.aExport')} variant="secondary" icon="share" onPress={() => void exportCsv()} style={{ marginTop: 14 }} /> : null}
      {meth.length ? <>{sh(tr('mn.aMethod'))}{meth.map((x) => <BarRow key={x.paymentMethod} label={methodLabel(x.paymentMethod)} value={m(x.revenue)} ratio={N(x.revenue) / mMax} />)}</> : null}
      {wd.some((v) => v > 0) ? <>{sh(tr('mn.aWeekday'))}{[1, 2, 3, 4, 5, 6, 0].map((i) => <BarRow key={i} label={weekdayShort(new Date(2024, 0, i === 0 ? 7 : i))} value={m(wd[i])} ratio={wd[i] / wdMax} />)}</> : null}
      {hours.length ? <>{sh(tr('mn.aHour'))}{hours.map((x) => <BarRow key={x.hour} label={`${String(x.hour).padStart(2, '0')}:00`} value={m(x.revenue)} ratio={N(x.revenue) / hMax} />)}</> : null}
      {NS ? <>{sh(tr('mn.aNoShow'))}<Card style={{ padding: 16 }}>
        <Line label={tr('mn.aNoShows')} value={`${N(NS.no_shows)} / ${N(NS.bookings)}`} /><Line label={tr('mn.aCancel')} value={String(N(NS.cancellations))} />
        <Line bold label={tr('mn.aLost')} value={m(NS.lost_revenue)} />
        {(ns.data?.repeatOffenders ?? []).slice(0, 3).map((o) => <Line key={o.client} label={o.client} value={String(N(o.no_shows))} />)}
      </Card></> : null}
      {D && N(D.discounted_bookings) > 0 ? <>{sh(tr('mn.aDiscount'))}<Card style={{ padding: 16 }}>
        <Line label={tr('mn.aDiscSales')} value={`${N(D.discounted_bookings)} / ${N(D.bookings)}`} /><Line bold label={tr('mn.aGiven')} value={m(D.given_away)} />
        {dc.data?.newClients ? <Line label={tr('mn.aNew')} value={`${N(dc.data.newClients.on_offer)} / ${N(dc.data.newClients.all_first_visits)}`} /> : null}
        {(dc.data?.byService ?? []).slice(0, 4).map((x) => <Line key={x.service} label={x.service} value={m(x.given_away)} />)}
      </Card></> : null}
      {C ? <>{sh(tr('mn.aRetention'))}<Card style={{ padding: 16 }}>
        <Line label={tr('mn.aNew')} value={String(N(C.newClients))} /><Line label={tr('mn.aReturning')} value={String(N(C.returningClients))} />
        <Line bold label={tr('mn.aRetentionRate')} value={`${Math.round(N(C.retentionRate))}%`} />
        {(C.clientSegments ?? []).map((s) => <Line key={s.segment} label={s.segment} value={String(N(s.count))} />)}
      </Card>
        {(C.topClients ?? []).length ? <><Text style={{ fontFamily: font.s, fontSize: 13.5, color: t.muted, marginTop: 12, marginBottom: 2 }}>{tr('mn.aTopClients')}</Text>
          <Card style={{ padding: 16 }}>{C.topClients.slice(0, 5).map((c) => <Line key={String(c.clientId)} label={`${c.clientName} · ${N(c.totalBookings)}`} value={m(c.totalSpent)} />)}</Card></> : null}</> : null}
      {P.length ? <>{sh(tr('mn.aStaff'))}{P.map((s) => (
        <Card key={String(s.staffId)} style={{ padding: 16, marginBottom: 8 }}>
          <T k="t1" style={{ fontFamily: font.x }}>{s.staffName}</T>
          <Line label={tr('mn.aBookings')} value={String(N(s.bookings))} /><Line label={tr('rp.revenue')} value={m(s.revenue)} /><Line label={tr('mn.aAvg')} value={m(s.averageTicket)} />
          {N(s.utilizationRate) > 0 ? <Line label={tr('mn.aUtil')} value={`${Math.round(N(s.utilizationRate))}%`} /> : null}
        </Card>
      ))}</> : null}
      {none && !rev.loading ? <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted, marginTop: 14 }}>{tr('mn.aNoData')}</Text> : null}
    </View>
  );
}
