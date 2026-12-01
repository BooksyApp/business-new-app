import React, { useState } from 'react';
import { FlatList, TextInput, View, useWindowDimensions } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { Avatar, Button, T } from '@/components/kit';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { t as tr } from '@/i18n';
import { api, validId, type ClientWithStats } from '@/lib/api';
import { toast } from '@/lib/toast';
import { can } from '@/lib/access';
import { useApp } from '@/lib/app';
import { useTheme } from '@/theme/ThemeContext';
import { font } from '@/theme/tokens';

export type Who = { id: string; name: string; avatarUrl?: string | null; phone?: string | null; email?: string | null } | null;

/** Client picker sheet: search, list, quick "new client" (first name, phone). */
export function ClientPicker({ open, sid, list, onClose, onPick, onCreated }: { open: boolean; sid: string; list: ClientWithStats[]; onClose: () => void; onPick: (c: NonNullable<Who>) => void; onCreated: () => void }) {
  const { t } = useTheme();
  const { height: H } = useWindowDimensions();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const { salon } = useApp();
  const [first, setFirst] = useState(''); const [phone, setPhone] = useState(''); const [busy, setBusy] = useState(false);
  const s = q.trim().toLowerCase();
  const rows = list.filter((c) => !s || `${c.firstName} ${c.lastName ?? ''} ${c.phone ?? ''}`.toLowerCase().includes(s)).slice(0, 60);
  async function create() {
    setBusy(true);
    try {
      const [f, ...l] = first.trim().split(/\s+/);
      const c = await api.createClient(sid, { firstName: f, lastName: l.join(' ') || undefined, phone: phone.trim() || undefined });
      onCreated(); onPick({ id: validId(c?.id) ?? '', name: first.trim(), phone: phone.trim() || null }); setAdding(false); setFirst(''); setPhone('');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  const input = { height: 48, borderRadius: 14, backgroundColor: t.fill, paddingHorizontal: 14, fontFamily: font.r, fontSize: 15, color: t.ink, outlineStyle: 'none' } as object;
  return (
    <BottomSheet open={open} onClose={onClose}>
      <View style={{ height: H * 0.68 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <T k="h2" style={{ fontSize: 18 }}>{tr('v2.pickClient')}</T>
          {can(salon, 'client.create') ? <Button size="sm" kind="fl" icon={adding ? 'x' : 'plus'} label={adding ? tr('common.cancel') : tr('v2.newClient')} onPress={() => setAdding((v) => !v)} /> : null}
        </View>
        {adding ? (
          <View style={{ gap: 10 }}>
            <TextInput value={first} onChangeText={setFirst} placeholder={tr('v2.firstName')} placeholderTextColor={t.ink3} style={input} accessibilityLabel={tr('v2.client')} />
            <TextInput value={phone} onChangeText={setPhone} placeholder="+994" keyboardType="phone-pad" placeholderTextColor={t.ink3} style={input} accessibilityLabel="phone" />
            <Button label={tr('common.save')} disabled={!first.trim()} loading={busy} onPress={() => void create()} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, borderRadius: 14, backgroundColor: t.fill, paddingHorizontal: 14 }}>
              <Icon name="search" size={18} color={t.ink3} />
              <TextInput value={q} onChangeText={setQ} placeholder={tr('v2.searchClient')} placeholderTextColor={t.ink3} accessibilityLabel={tr('v2.searchClient')} style={{ flex: 1, fontFamily: font.r, fontSize: 15, color: t.ink, outlineStyle: 'none' } as object} />
            </View>
            <FlatList data={rows} keyExtractor={(c) => String(c.id)} keyboardShouldPersistTaps="handled" style={{ marginTop: 8 }}
              renderItem={({ item: c, index }) => (
                <Pressable onPress={() => onPick({ id: validId(c.id) ?? '', name: `${c.firstName} ${c.lastName ?? ''}`.trim(), phone: c.phone, email: c.email })} noScale accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: index ? 1 : 0, borderTopColor: t.hair }}>
                  <Avatar uri={c.avatarUrl} name={c.firstName} size={40} />
                  <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: font.s, fontSize: 15, color: t.ink }}>{c.firstName} {c.lastName ?? ''}</Text><T k="t2" color={t.muted}>{c.phone ?? ''}</T></View>
                </Pressable>
              )} />
          </>
        )}
      </View>
    </BottomSheet>
  );
}

