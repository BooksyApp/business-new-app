import React, { useRef, useState } from 'react';
import { toast } from '@/lib/toast';
import { Linking, ScrollView, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '@/components/BottomSheet';
import { CheckoutBody } from '@/components/CheckoutSheet';
import { useConflictConfirm } from '@/components/ConflictSheet';
import { EditBooking } from '@/components/EditBooking';
import { RefundBlock } from '@/components/RefundBlock';
import { Icon } from '@/components/Icon';
import { Avatar, Btn, Chip, Field, Pill, Skeleton } from '@/components/ui';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { t as tr } from '@/i18n';
import { apiM } from '@/lib/api-more';
import { bookingErrorText } from '@/lib/booking-errors';
import { api, toDay, type Appointment } from '@/lib/api';
import { useApp } from '@/lib/app';
import { can, canOnBooking } from '@/lib/access';
import { recallClient } from '@/lib/client-cache';
import { addDays, dateLabel, digits, fromIso, fromMin, hhmm, money, servicePrice, toMin } from '@/lib/format';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { cardShadow, font, mesh } from '@/theme/tokens';

type Step = 'view' | 'cancel' | 'reschedule' | 'wa' | 'checkout' | 'edit';
const TONE = { PENDING: 'violet', CONFIRMED: 'violet', COMPLETED: 'ok', CANCELLED: 'muted', NO_SHOW: 'guava' } as const;

/** Booking sheet opened from a calendar tile: details, contact, late notice and the status actions (confirm, reschedule, no-show, cancel). */
export function BookingSheet({ appt, onClose }: { appt: Appointment | null; onClose: () => void }) {
  const last = useRef<Appointment | null>(null);
  if (appt) last.current = appt;
  const a = last.current;
  return (
    <BottomSheet open={!!appt} onClose={onClose}>
      {a ? <Body key={a.id} initial={a} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Body({ initial, onClose }: { initial: Appointment; onClose: () => void }) {
  const { t } = useTheme();
  const { height: H } = useWindowDimensions();
  const { salon, bump } = useApp();
  const live = useLoad(() => api.appointment(initial.id), [initial.id]);
  const a = live.data ?? initial;
  const [step, setStep] = useState<Step>('view');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const cur = salon?.currency;
  const open = a.status === 'PENDING' || a.status === 'CONFIRMED';
  const paid = a.paymentStatus === 'PAID';
  const phone = a.clientPhone;
  // PERMS-2026-12: every action shows only when the role holds its key (someone else's booking also needs booking.manage_all).
  const may = (k: string) => canOnBooking(salon, k, a.staffId);

  async function run(fn: () => Promise<unknown>, close = false) {
    setBusy(true);
    try {
      await fn();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      bump();
      if (close) onClose();
      else await live.reload();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ maxHeight: H * 0.78 }} contentContainerStyle={{ paddingBottom: 28, gap: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {step === 'view' ? (
        <>
          {/* `.tk` ticket: mesh top (status + number, avatar + client), dashed cut, 2-column grid of k/v */}
          <View style={{ backgroundColor: t.surface, borderRadius: 24, overflow: 'hidden', ...cardShadow }}>
            <View style={{ padding: 16, paddingVertical: 14, experimental_backgroundImage: mesh } as any}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
                <Pill text={tr(`status.${a.status}`)} tone={TONE[a.status] ?? 'violet'} />
                <Text style={{ fontFamily: font.s, fontSize: 12, color: t.muted }}>№ {String(a.id).slice(0, 6).toUpperCase()}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
                <Avatar name={a.clientName ?? ''} size={52} uri={a.clientId != null ? (recallClient(String(a.clientId)) as { avatarUrl?: string | null } | undefined)?.avatarUrl : null} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 20, letterSpacing: -0.4, color: t.ink }}>{a.clientName || '-'}</Text>
                  <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 13.5, color: t.muted }}>{a.clientPhone || dateLabel(fromIso(a.appointmentDate))}</Text>
                </View>
              </View>
            </View>
            <View style={{ marginHorizontal: 18, borderTopWidth: 2, borderStyle: 'dashed', borderColor: t.line }} />
            <View style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
              {([
                ['appt.service', a.serviceName], ['appt.team', a.staffName], ['appt.time', `${hhmm(a.startTime)} – ${hhmm(a.endTime)}`],
                ['appt.payment', a.paymentStatus === 'PAID' ? tr('appt.paid') : a.price != null ? `${servicePrice(a, cur)} · ${tr('appt.unpaid')}` : tr('appt.atSalon')],
              ] as const).map(([k, v]) => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 38 }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 13.5, color: t.muted }}>{tr(k)}</Text>
                  <Text numberOfLines={1} style={{ flex: 1, textAlign: 'right', fontFamily: font.s, fontSize: 14.5, color: t.ink }}>{v || '-'}</Text>
                </View>
              ))}
              {a.depositAmount ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 38 }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.r, fontSize: 13.5, color: t.muted }}>{tr('appt.deposit')}</Text>
                  <Text numberOfLines={1} style={{ flex: 1, textAlign: 'right', fontFamily: font.s, fontSize: 14.5, color: t.ink }}>{money(a.depositAmount, cur)}{a.depositPaid ? ' ✓' : ''}</Text>
                </View>
              ) : null}
            </View>
          </View>
          {a.status !== 'CANCELLED' && a.status !== 'NO_SHOW' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}>
              {(['PENDING', 'CONFIRMED', 'COMPLETED'] as const).map((st, i, arr) => {
                const idx = arr.indexOf(a.status as 'PENDING'); const done = i <= idx;
                return (
                  <React.Fragment key={st}>
                    <View style={{ alignItems: 'center', gap: 6, width: 78 }}>
                      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: done ? t.violet : t.fill2, alignItems: 'center', justifyContent: 'center' }}>{done ? <Icon name="check" size={12} color="#fff" /> : null}</View>
                      <Text numberOfLines={1} style={{ fontFamily: i === idx ? font.b : font.r, fontSize: 11.5, color: i === idx ? t.ink : t.muted }}>{tr(`status.${st}`)}</Text>
                    </View>
                    {i < arr.length - 1 ? <View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: i < idx ? t.violet : t.fill2, marginBottom: 18 }} /> : null}
                  </React.Fragment>
                );
              })}
            </View>
          ) : null}
          {a.notes ? (
            <View style={{ borderRadius: 16, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, paddingHorizontal: 16, paddingTop: 9, paddingBottom: 10, minHeight: 58 }}>
              <Text style={{ fontFamily: font.r, fontSize: 12.5, color: t.muted }}>{tr('appt.salonNote')}</Text>
              <Text numberOfLines={3} style={{ fontFamily: font.r, fontSize: 14, color: t.ink }}>{a.notes}</Text>
            </View>
          ) : null}
          {live.loading && !live.data ? <Skeleton rows={1} height={20} /> : null}
          <RefundBlock a={a} onChanged={() => void live.reload()} />
          {a.status === 'PENDING' && (may('booking.cancel') || may('booking.confirm')) ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {may('booking.cancel') ? <Btn label={tr('v2.reject')} variant="secondary" style={{ flex: 1 }} onPress={() => setStep('cancel')} /> : null}
              {may('booking.confirm') ? <Btn label={tr('v2.confirm')} icon="check" loading={busy} style={{ flex: 2 }} onPress={() => void run(() => api.confirmAppointment(a.id))} /> : null}
            </View>
          ) : null}
          {a.status === 'CONFIRMED' ? (
            paid
              ? (may('booking.complete') ? <Btn label={tr('n4.finish')} icon="check-badge" loading={busy} onPress={() => void run(() => api.completeAppointment(a.id), true)} /> : null)
              : (can(salon, 'sale.create') ? <Btn label={tr('n4.finishPay')} icon="wallet" onPress={() => setStep('checkout')} /> : null)
          ) : null}
          {/* One calm row of round icon actions instead of a stack of text buttons. */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingTop: 4 }}>
            {([
              phone ? ['phone', tr('n4.aCall'), () => void Linking.openURL(`tel:${phone}`), false] : null,
              phone && can(salon, 'booking.reminders') ? ['chat', tr('n4.aMsg'), () => setStep('wa'), false] : null,
              open && may('booking.move') && may('booking.edit') ? ['clock', tr('n4.aMove'), () => setStep('reschedule'), false] : null,
              open && may('booking.edit') ? ['edit', tr('p6.editBooking'), () => setStep('edit'), false] : null,
              open && a.status === 'CONFIRMED' && may('booking.no_show') ? ['user', tr('n4.aNoShow'), () => void run(() => api.noShow(a.id)), false] : null,
              open && a.status === 'CONFIRMED' && may('booking.cancel') ? ['x', tr('n4.aCancel'), () => setStep('cancel'), true] : null,
            ].filter(Boolean) as [string, string, () => void, boolean][]).map(([ic, label, on, danger]) => (
              <Pressable key={label} onPress={on} disabled={busy} accessibilityRole="button" accessibilityLabel={label} style={{ alignItems: 'center', gap: 6, minWidth: 56 }}>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: danger ? t.gsoft : t.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name={ic} size={21} color={danger ? t.gink : t.ink} /></View>
                <Text numberOfLines={1} style={{ fontFamily: font.s, fontSize: 12, color: danger ? t.gink : t.muted }}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {a.status === 'CONFIRMED' && !paid && may('booking.complete') ? (
            <Pressable onPress={() => void run(() => api.completeAppointment(a.id), true)} disabled={busy} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.s, fontSize: 13, color: t.ink3 }}>{tr('n4.finishFree')}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {step === 'checkout' ? <CheckoutBody a={a} onClose={() => setStep('view')} onDone={() => onClose()} /> : null}

      {step === 'cancel' ? (
        <>
          <Text style={{ fontFamily: font.x, fontSize: 20, color: t.ink }}>{tr('appt.cancelTitle')}</Text>
          <Field label={tr('appt.cancelReason')} value={reason} onChangeText={setReason} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn label={tr('common.back')} variant="secondary" style={{ flex: 1 }} onPress={() => setStep('view')} />
            <Btn label={tr('appt.cancel')} variant="danger" style={{ flex: 1 }} loading={busy} onPress={() => void run(() => api.cancelAppointment(a.id, reason), true)} />
          </View>
        </>
      ) : null}

      {step === 'edit' ? <EditBooking a={a} onBack={() => setStep('view')} onDone={() => onClose()} /> : null}

      {step === 'wa' ? <WaReminder a={a} onBack={() => setStep('view')} /> : null}

      {step === 'reschedule' ? <Reschedule a={a} onBack={() => setStep('view')} onDone={() => { bump(); onClose(); }} /> : null}
    </ScrollView>
  );
}

export function Reschedule({ a, onBack, onDone }: { a: Appointment; onBack: () => void; onDone: () => void }) {
  const { t } = useTheme();
  const { salon } = useApp();
  const days = React.useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(new Date(), i)), []);
  const [date, setDate] = useState(() => { const d = fromIso(a.appointmentDate); return d < days[0] ? days[0] : d; });
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const length = toMin(a.endTime) - toMin(a.startTime);
  // M-08: a booking that belongs to a visit with several live services moves as the whole visit (backend: PUT /bookings/visit/{id}/reschedule).
  const siblings = useLoad(() => (a.visitId && salon ? api.appointments(salon.id, fromIso(a.appointmentDate)) : Promise.resolve([] as Appointment[])), [a.id]);
  const parts = React.useMemo(() => (a.visitId ? (siblings.data ?? []).filter((r) => r.visitId === a.visitId && r.status !== 'CANCELLED' && r.status !== 'COMPLETED').sort((x, y) => toMin(x.startTime) - toMin(y.startTime)) : []), [siblings.data, a.visitId]);
  const visit = parts.length > 1;
  const probing = !!a.visitId && siblings.loading && !siblings.data;
  const totalMin = visit ? Math.max(...parts.map((r) => toMin(r.endTime))) - Math.min(...parts.map((r) => toMin(r.startTime))) : length;
  const slots = useLoad<string[]>(async () => {
    if (probing || !salon) return [];
    if (visit) return api.basketSlots(salon.id, date, parts.map((r) => ({ serviceId: r.serviceId, staffId: r.staffAutoAssigned ? null : r.staffId })), a.id);
    return (await api.slots(salon.id, a.serviceId, date, a.staffId, undefined, a.id)).availableSlots ?? [];
  }, [date.toDateString(), probing, visit]);
  const list = slots.data ?? [];

  const conflict = useConflictConfirm();
  async function save() {
    if (!time || !salon) return;
    setBusy(true);
    try {
      if (visit && a.visitId) {
        await api.rescheduleVisit(a.visitId, { businessId: salon.id, appointmentDate: toDay(date), startTime: time });
        onDone();
        return;
      }
      const saved = await conflict.run((o) => api.updateAppointment(a.id, {
        businessId: salon.id, staffId: a.staffId, clientId: a.clientId, clientName: a.clientName, clientPhone: a.clientPhone,
        serviceId: a.serviceId, appointmentDate: toDay(date), startTime: time, endTime: fromMin(toMin(time) + length), price: a.price, notes: a.notes,
      }, o ?? undefined));
      if (saved) onDone();
    } catch (e) {
      toast(bookingErrorText(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Text style={{ fontFamily: font.b, fontSize: 16, color: t.ink }}>{tr('appt.rescheduleTitle')}</Text>
      {visit ? (
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{parts.map((r) => r.serviceName ?? '-').join(' + ')} · {tr('n5.visitTotal', { n: totalMin })}</Text>
          <Text style={{ fontFamily: font.s, fontSize: 14, color: t.ink }}>{tr('n5.visitMove')}</Text>
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days.map((d) => <Chip key={d.toISOString()} label={dateLabel(d)} active={d.toDateString() === date.toDateString()} onPress={() => { setDate(d); setTime(null); }} />)}
      </ScrollView>
      {slots.loading || probing ? <Skeleton rows={1} height={40} /> : list.length === 0 ? (
        <Text style={{ fontFamily: font.m, fontSize: 14.5, color: t.muted }}>{tr('create.noSlots')}</Text>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {list.map((s) => <Chip key={s} label={s} active={time === s} onPress={() => setTime(s)} />)}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn label={tr('common.back')} variant="secondary" style={{ flex: 1 }} onPress={onBack} />
        <Btn label={tr('appt.reschedule')} style={{ flex: 1 }} disabled={!time} loading={busy} onPress={() => void save()} />
      </View>
      {conflict.sheet}
    </>
  );
}

/** Per-booking WhatsApp reminder: the server-built message (from the salon's template), who gets it, send via wa.me, mark as sent. */
export function WaReminder({ a, onBack }: { a: Appointment; onBack: () => void }) {
  const { t } = useTheme();
  const { salon } = useApp();
  const sid = salon?.id ?? '';
  const q = useLoad(() => apiM.waList(sid, a.appointmentDate.slice(0, 10)), [a.id]);
  const row = (q.data?.rows ?? []).find((r) => String(r.id) === String(a.id));
  const [busy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState<string | null | undefined>(undefined);
  const sent = sentAt === undefined ? row?.sentAt ?? null : sentAt;
  const text = row?.text ?? '';
  const url = row?.waUrl ?? (a.clientPhone ? `https://wa.me/${digits(a.clientPhone)}?text=${encodeURIComponent(text)}` : null);
  async function send() {
    if (!url) return;
    setBusy(true);
    try { await Linking.openURL(url); await apiM.waMark(sid, a.id, true); setSentAt(new Date().toISOString()); toast(tr('ux.waSentAt', { t: new Date().toTimeString().slice(0, 5) }), 'success'); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function unmark() { setBusy(true); try { await apiM.waMark(sid, a.id, false); setSentAt(null); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); } }
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontFamily: font.x, fontSize: 26, letterSpacing: -0.7, lineHeight: 31, color: t.ink }}>{tr('ux.waRemind')}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={a.clientName ?? ''} size={48} uri={a.clientId != null ? (recallClient(String(a.clientId)) as { avatarUrl?: string | null } | undefined)?.avatarUrl : null} />
        <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: font.x, fontSize: 17, color: t.ink }}>{a.clientName}</Text><Text style={{ fontFamily: font.m, fontSize: 14, color: t.muted }}>{tr('ux.waTo')}: {a.clientPhone}</Text></View>
        <Pill text={sent ? tr('ux.waSentAt', { t: String(sent).slice(11, 16) }) : tr('ux.waNotSent')} tone={sent ? 'ok' : 'amber'} />
      </View>
      {q.loading && !q.data ? <Skeleton rows={1} height={120} /> : row ? (
        <View>
          <Text style={{ fontFamily: font.b, fontSize: 13.5, color: t.muted, marginBottom: 6 }}>{tr('ux.waPreview')}</Text>
          <View style={{ backgroundColor: '#dcf8c6', borderRadius: 22, borderTopLeftRadius: 6, padding: 16 }}>
            <Text style={{ fontFamily: font.m, fontSize: 16, lineHeight: 23, color: '#1d1730' }}>{text}</Text>
          </View>
        </View>
      ) : <Text style={{ fontFamily: font.m, fontSize: 15, lineHeight: 22, color: t.muted }}>{tr('ux.waNoRow')}</Text>}
      <Btn label={tr('ux.waOpen')} icon="chat" loading={busy} disabled={!url || !row} onPress={() => void send()} />
      {sent ? <Btn label={tr('ux.waMarkUnsent')} variant="secondary" loading={busy} onPress={() => void unmark()} /> : null}
      <Btn label={tr('common.back')} variant="secondary" onPress={onBack} />
    </View>
  );
}
