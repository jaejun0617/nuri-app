import AsyncStorage from '@react-native-async-storage/async-storage';

export const APP_TEXT_SCALES = [1, 1.5] as const;
export type AppTextScale = (typeof APP_TEXT_SCALES)[number];
export const APP_TEXT_SIZE_LABEL: Record<AppTextScale, string> = { 1: '기본', 1.5: '크게' };
const key = 'nuri.appTextScale.v1';

export async function loadAppTextScale(): Promise<AppTextScale> {
  const stored = await AsyncStorage.getItem(key);
  // Preserve the intent of the retired large setting without writing during startup.
  if (stored === '2') return 1.5;
  return APP_TEXT_SCALES.find(scale => String(scale) === stored) ?? 1;
}

export async function saveAppTextScale(scale: AppTextScale): Promise<void> {
  await AsyncStorage.setItem(key, String(scale));
}
