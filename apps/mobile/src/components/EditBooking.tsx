import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ClientPicker, type Who } from '@/components/ClientPicker';
import { useConflictConfirm } from '@/components/ConflictSheet';
import { Button, T } from '@/components/kit';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { Avatar, Chip, Field } from '@/components/ui';
import { t as tr } from '@/i18n';
import { api, toDay, validId, type Appointment, type ClientWithStats } from '@/lib/api';
import { useApp } from '@/lib/app';
import { bookingErrorText } from '@/lib/booking-errors';
import { recallClient, rememberClients } from '@/lib/client-cache';
import { fromIso, fromMin, toMin } from '@/lib/format';
import { toast } from '@/lib/toast';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';
// perm-guard: booking.edit (opened from BookingSheet only with booking.edit)

/**
 * Full edit of an existing booking (hub handleEditAppointment -> PUT /api/bookings/{id}): service, price override, note and client; time and
 * specialist stay as they are (moving is the "Change time" flow). A schedule conflict goes through the same override sheet as creating.
 */
export function EditBooking({ a, onBack, onDone }: { a: Appointment; onBack: () => void; onDone: () => void }) {
  const { t } = useTheme();
  const { salon, bump } = useApp();
  const sid = salon?.id ?? '';
  const services = useLoad(() => api.services(sid), [sid]);
  const clients = useLoad(async () => { const r = await api.clientsWithStats(sid).catch(() => [] as ClientWithStats[]); rememberClients(r); return r; }, [sid]);
  const conflict = useConflictConfirm();
  const [svcId, setSvcId] = useState(String(a.serviceId));
  const [price, setPrice] = useState(a.price != null ? String(a.price) : '');
  const [priceTouched, setPriceTouched] = useState(false);
  const [note, setNote] = useState(a.notes ?? '');
  const [client, setClient] = useState<Who>(a.clientId != null ? { id: String(a.clientId), name: a.clientName ?? '', phone: a.clientPhone ?? null, email: a.clientEmail ?? null } : null);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => (services.data ?? []).filter((s) => s.isActive !== false || String(s.id) === String(a.serviceId)), [services.data, a.serviceId]);
  const svc = list.find((s) => String(s.id) === svcId) ?? null;
  const length = svc && svcId !== String(a.serviceId) ? (svc.durationMinutes ?? 30) : toMin(a.endTime) - toMin(a.startTime);
  const num = Number(price.replace(',', '.'));
  const priceOk = price.trim() === '' || (Number.isFinite(num) && num >= 0);

  function pickService(id: string) {
    setSvcId(id);
    const s = list.find((x) => String(x.id) === id);
    if (s && !priceTouched) setPrice(s.price != null ? String(s.price) : '');
  }

  async function save() {
    if (!priceOk) return;
    setBusy(true);
    const body = {
      businessId: sid, staffId: a.staffId, clientId: validId(client?.id) ?? undefined, clientName: client?.name ?? a.clientName, clientPhone: client?.phone ?? a.clientPhone, clientEmail: client?.email ?? a.clientEmail,
      serviceId: svc?.id ?? a.serviceId, appointmentDate: a.appointmentDate.slice(0, 10) || toDay(fromIso(a.appointmentDate)), startTime: a.startTime.slice(0, 5), endTime: fromMin(toMin(a.startTime) + length),
      price: price.trim() === '' ? undefined : num, notes: note.trim(),
    };
    try {
      const saved = await conflict.run((o) => api.updateAppointment(a.id, body, o ?? undefined));
      if (!saved) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast(tr('p6.editSaved'), 'success');
      bump(); onDone();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toast(bookingErrorText(e), 'error');
    } finally { setBusy(false); }
  }

  const avatar = client?.id ? (recallClient(client.id) as { avatarUrl?: string | null } | undefined)?.avatarUrl : null;
  return (
    <>
      <Text style={{ fontFamily: font.b, fontSize: 16, color: t.ink }}>{tr('p6.editBooking')}</Text>
      <T k="sm" color={t.muted}>{tr('p6.editService')}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {list.map((s) => <Chip key={String(s.id)} label={s.name} active={String(s.id) === svcId} onPress={() => pickService(String(s.id))} />)}
      </ScrollView>
      <Pressable onPress={() => setPicker(true)} noScale accessibilityRole="button" accessibilityLabel={`${tr('p6.editClient')}: ${client?.name ?? ''}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
        <Avatar name={client?.name ?? '?'} size={40} uri={avatar} />
        <View style={{ flex: 1 }}><T k="sm" color={t.muted}>{tr('p6.editClient')}</T><Text numberOfLines={1} style={{ fontFamily: font.b, fontSize: 15, color: t.ink }}>{client?.name || '-'}</Text></View>
        <Text style={{ fontFamily: font.s, fontSize: 12.5, color: t.vtext }}>{tr('v2.change')}</Text>
      </Pressable>
      <Field label={tr('p6.editPrice')} value={price} onChangeText={(v) => { setPrice(v); setPriceTouched(true); }} keyboardType="decimal-pad" />
      <Field label={`${tr('p6.editNotes')} · ${tr('p6.notesHint')}`} value={note} onChangeText={setNote} multiline />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="fl" label={tr('common.back')} style={{ flex: 1 }} onPress={onBack} />
        <Button label={tr('common.save')} style={{ flex: 1 }} disabled={!priceOk} loading={busy} onPress={() => void save()} />
      </View>
      <ClientPicker open={picker} sid={sid} list={clients.data ?? []} onClose={() => setPicker(false)} onPick={(c) => { setClient(c); setPicker(false); }} onCreated={() => void clients.reload()} />
      {conflict.sheet}
    </>
  );
}
