import React, { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { useApp } from '@/lib/app';
import { welcomeSeen } from '@/lib/welcome';

/**
 * Entry route. Must pick a destination the current auth state allows: /calendar is behind Stack.Protected,
 * so redirecting signed-out users there left the navigator with nothing to render (blank app after splash).
 * Signed out: the welcome screen on the very first launch, sign-in after that.
 */
export default function Index() {
  const { status } = useApp();
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => { void welcomeSeen().then(setSeen); }, []);
  if (status === 'in') return <Redirect href="/today" />;
  if (seen === null) return null;
  return <Redirect href={seen ? '/login' : '/welcome'} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from '@/components/ScreenError';
