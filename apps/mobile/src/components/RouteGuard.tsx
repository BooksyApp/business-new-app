import React from 'react';
import { Redirect } from 'expo-router';
import { canOpen } from '@/lib/access';
import { useApp } from '@/lib/app';

/**
 * PERMS-2026-12 deep-link guard: a route the member's role leaves out (opened from a link, a bookmark or a typed
 * URL) goes home instead of showing a broken or empty page. Uses the same section map as the menus (access.ts).
 */
export function RouteGuard({ section, children }: { section: string; children: React.ReactNode }) {
  const { salon } = useApp();
  if (salon && !canOpen(salon, section)) return <Redirect href="/today" />;
  return <>{children}</>;
}

/** Wraps a route component so its hooks never run for a member who may not open it. */
export function guarded<P extends object>(section: string, C: React.ComponentType<P>): React.ComponentType<P> {
  const G = (p: P) => <RouteGuard section={section}><C {...p} /></RouteGuard>;
  G.displayName = `Guarded(${section})`;
  return G;
}
