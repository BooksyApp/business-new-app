import React, { useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Icon } from '@/components/Icon';
import { Button, T } from '@/components/kit';
import { Text } from '@/components/Text';
import { Chip, Field } from '@/components/ui';
import { t as tr } from '@/i18n';
import { api, type Appointment } from '@/lib/api';
import { useApp } from '@/lib/app';
import { can } from '@/lib/access';
import { parseRefund, refundState } from '@/lib/calendarLogic';
import { money } from '@/lib/format';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

/**
 * Money facts on a booking, like the hub's AppointmentModal: the late-cancellation fee owed (server-computed `cancellationFee`, nothing collects it),
 * "booked despite a conflict" info, and for a paid booking a refund (POST /payments/refund/{id}, full or partial, same as the hub RefundDialog).
 */
export function RefundBlock({ a, onChanged }: { a: Appointment; onChanged: () => void }) {
  const { t } = useTheme();
  const { salon, bump } = useApp();
  const cur = salon?.currency;
  const [open, setOpen] = useState(false);
  const [partial, setPartial] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const fee = Number(a.cancellationFee ?? 0);
  const rs0 = refundState(a);
  // PERMS-2026-12: the refund button only for a role with sale.refund.
  const rs = { ...rs0, refundable: rs0.refundable && can(salon, 'sale.refund') };
  const parsed = parseRefund(amount, rs.ceiling, partial);

  async function send() {
    if (!parsed) return;
    setBusy(true);
    try {
      const r = await api.refund(a.id, parsed.amount, reason);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast(r?.status === 'ALREADY_REFUNDED' ? tr('p6.refundAlready') : tr('p6.refundDone', { a: money(Number(r?.amount ?? parsed.amount ?? rs.ceiling), cur) }), 'success');
      setOpen(false); bump(); onChanged();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toast((e as Error).message, 'error');
    } finally { setBusy(false); }
  }

  return (
    <>
      {fee > 0 ? (
        <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, backgroundColor: t.gsoft }}>
          <Icon name="info" size={18} color={t.gink} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.b, fontSize: 14, color: t.gink }}>{tr('p6.lateFee', { fee: money(fee, cur) })}</Text>
            <T k="sm" color={t.gink}>{tr('p6.lateFeeBody')}</T>
          </View>
        </View>
      ) : null}
      {a.overrideApplied ? (
        <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, backgroundColor: t.fill }}>
          <Icon name="info" size={18} color={t.muted} />
          <View style={{ flex: 1 }}>
            <T k="sm" color={t.ink}>{tr('p6.overrideInfo')}{a.overrideByName ? ` · ${tr('p6.overrideBy', { n: a.overrideByName })}` : ''}</T>
            {a.overrideReason ? <T k="sm" color={t.muted}>{a.overrideReason}</T> : null}
          </View>
        </View>
      ) : null}
      {rs.refunded ? <T k="sm" color={t.muted} style={{ textAlign: 'center' }}>{tr('p6.refunded')}</T> : null}
      {rs.refundable && !open ? <Button kind="fl" icon="repeat" label={tr('p6.refund')} onPress={() => setOpen(true)} /> : null}
      {rs.refundable && open ? (
        <View style={{ gap: 10 }}>
          <Text style={{ fontFamily: font.b, fontSize: 16, color: t.ink }}>{tr('p6.refundTitle')}</Text>
          <T k="sm" color={t.muted}>{tr('p6.refundPaid', { a: money(rs.ceiling, cur) })}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label={tr('p6.refundFull')} active={!partial} onPress={() => setPartial(false)} />
            <Chip label={tr('p6.refundPartial')} active={partial} onPress={() => setPartial(true)} />
          </View>
          {partial ? <Field label={tr('p6.refundAmount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" /> : null}
          {partial && !parsed && amount.trim() ? <T k="sm" color={t.gink}>{tr('p6.refundBad')}</T> : null}
          <Field label={tr('p6.refundReason')} value={reason} onChangeText={setReason} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button kind="fl" label={tr('common.cancel')} style={{ flex: 1 }} onPress={() => setOpen(false)} />
            <Button kind="danger" label={tr('p6.refund')} style={{ flex: 1 }} disabled={!parsed} loading={busy} onPress={() => void send()} />
          </View>
        </View>
      ) : null}
    </>
  );
}
