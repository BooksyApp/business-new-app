import AsyncStorage from '@react-native-async-storage/async-storage';

/** The first-run welcome is shown once per install (then the app opens on sign-in); "Haqqında" on sign-in reopens it. */
const KEY = 'booqi.biz.welcomeSeen';
let cached: boolean | null = null;

export async function welcomeSeen(): Promise<boolean> {
  if (cached != null) return cached;
  try { cached = (await AsyncStorage.getItem(KEY)) === '1'; } catch { cached = false; }
  return cached;
}

export function markWelcomeSeen(): void {
  cached = true;
  AsyncStorage.setItem(KEY, '1').catch(() => {});
}
