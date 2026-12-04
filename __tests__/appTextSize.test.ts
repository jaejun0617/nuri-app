import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_TEXT_SCALES, APP_TEXT_SIZE_LABEL, loadAppTextScale, saveAppTextScale } from '../src/services/local/appTextSize';

describe('device-local app text size', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    jest.mocked(AsyncStorage.getItem).mockImplementation(async key => values.get(key) ?? null);
    jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => { values.set(key, value); });
  });
  it.each(APP_TEXT_SCALES)('round trips %s without changing font family', async scale => {
    await AsyncStorage.setItem('nuri.appFontMode.v1', 'retained');
    await saveAppTextScale(scale);
    expect(await loadAppTextScale()).toBe(scale);
    expect(await AsyncStorage.getItem('nuri.appFontMode.v1')).toBe('retained');
  });
  it('defaults to baseline for absent or unsupported values', async () => {
    expect(await loadAppTextScale()).toBe(1);
    await AsyncStorage.setItem('nuri.appTextScale.v1', '3');
    expect(await loadAppTextScale()).toBe(1);
  });
  it('offers exactly two named sizes and resolves the retired setting without changing stored data on startup', async () => {
    expect(APP_TEXT_SCALES).toEqual([1, 1.5]);
    expect(APP_TEXT_SCALES.map(scale => APP_TEXT_SIZE_LABEL[scale])).toEqual(['기본', '크게']);
    await AsyncStorage.setItem('nuri.appTextScale.v1', '2');
    expect(await loadAppTextScale()).toBe(1.5);
    expect(await AsyncStorage.getItem('nuri.appTextScale.v1')).toBe('2');
    await saveAppTextScale(1);
    expect(await loadAppTextScale()).toBe(1);
  });
});
