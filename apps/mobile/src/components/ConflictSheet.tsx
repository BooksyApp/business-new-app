import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { Button, T } from '@/components/kit';
import { Text } from '@/components/Text';
import { Field } from '@/components/ui';
import { t as tr } from '@/i18n';
import { ApiError } from '@/lib/api';
import { can } from '@/lib/access';
import { useApp } from '@/lib/app';
import { withConflictConfirm, type ConflictInfo } from '@/lib/calendarLogic';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

type Answer = { reason?: string } | null;

/**
 * Booking conflict dialog (hub BookingConflictDialog): lists what collides (overlap, time off, outside hours ...), warns when the specialist
 * has time off, and lets a manager book anyway with a reason that is stored on the booking (override.reason).
 * Use `const c = useConflictConfirm()`; `c.run(send)` runs a save and re-sends with the override when accepted (null = declined); render `c.sheet`.
 */
export function useConflictConfirm() {
  const [info, setInfo] = useState<ConflictInfo | null>(null);
  const resolver = useRef<((a: Answer) => void) | null>(null);
  const ask = useCallback((i: ConflictInfo) => new Promise<Answer>((res) => { resolver.current = res; setInfo(i); }), []);
  const close = (a: Answer) => { setInfo(null); resolver.current?.(a); resolver.current = null; };
  const run = useCallback(<T,>(send: (override?: { reason?: string }) => Promise<T>) =>
    withConflictConfirm(send, ask, (e) => (e instanceof ApiError ? e.data : null)), [ask]);
  return { run, sheet: <ConflictSheet info={info} onAnswer={close} /> };
}

export function ConflictSheet({ info, onAnswer }: { info: ConflictInfo | null; onAnswer: (a: Answer) => void }) {
  const { t } = useTheme();
  const [reason, setReason] = useState('');
  // PERMS-2026-12: "book anyway" is booking.conflict_override; without it the sheet only explains and closes.
  const { salon } = useApp();
  const mayOverride = can(salon, 'booking.conflict_override');
  const last = useRef<ConflictInfo | null>(null);
  if (info) last.current = info;
  const i = last.current;
  const decline = () => { setReason(''); onAnswer(null); };
  return (
    <BottomSheet open={!!info} onClose={decline}>
      {i ? (
        <View style={{ gap: 12, paddingBottom: 12 }}>
          <T k="h2" style={{ fontSize: 18 }}>{tr('p6.conflictTitle')}</T>
          {i.hasTimeOff ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: t.gsoft }}>
              <Icon name="info" size={18} color={t.gink} /><Text style={{ flex: 1, fontFamily: font.s, fontSize: 13.5, color: t.gink }}>{tr('p6.timeOffWarn')}</Text>
            </View>
          ) : null}
          <T k="sm" color={t.muted}>{tr('p6.conflictBody')}</T>
          <View style={{ gap: 6 }}>
            {i.conflicts.map((c, k) => (
              <Text key={k} style={{ fontFamily: font.r, fontSize: 14, color: t.ink }}>{`• ${c.detail || c.type}`}</Text>
            ))}
          </View>
          {mayOverride ? <Field label={tr('p6.reasonLabel')} value={reason} onChangeText={setReason} /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button kind="fl" label={tr('common.cancel')} style={{ flex: 1 }} onPress={decline} />
            {mayOverride ? <Button label={tr('p6.bookAnyway')} style={{ flex: 2 }} onPress={() => { const r = reason; setReason(''); onAnswer({ reason: r }); }} /> : null}
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}
