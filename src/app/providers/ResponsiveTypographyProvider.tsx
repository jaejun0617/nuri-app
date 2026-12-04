import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadAppTextScale, saveAppTextScale, type AppTextScale } from '../../services/local/appTextSize';
import { captureMonitoringException } from '../../services/monitoring/sentry';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getResponsiveContentWidth } from '../../services/app/responsiveLayout';
import { DEFAULT_TYPOGRAPHY_BAND, responsiveTypographyBand } from '../typography/responsiveTypography';

const ResponsiveTypography = createContext({ widthBand: DEFAULT_TYPOGRAPHY_BAND, readingScale: 1 });
export const useResponsiveTypography = () => useContext(ResponsiveTypography);

const SizePreference = createContext({ scale: 1 as AppTextScale, ready: false, select: async (_scale: AppTextScale) => {} });
export const useTextSizePreference = () => useContext(SizePreference);

export function ResponsiveTypographyProvider({ children }: React.PropsWithChildren) {
  const [scale, setScale] = useState<AppTextScale>(1);
  const [ready, setReady] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    let active = true;
    loadAppTextScale().then(value => { if (active) setScale(value); })
      .catch(captureMonitoringException).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  const select = useCallback(async (value: AppTextScale) => {
    if (!ready || busy.current) return;
    busy.current = true;
    try { await saveAppTextScale(value); setScale(value); } finally { busy.current = false; }
  }, [ready]);
  const preference = useMemo(() => ({ scale, ready, select }), [scale, ready, select]);
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const widthBand = responsiveTypographyBand(getResponsiveContentWidth(width, left, right));
  // Native scaling is disabled by the shared text components.
  const readingScale = scale;
  const value = useMemo(() => ({ widthBand, readingScale }), [widthBand, readingScale]);
  return <SizePreference.Provider value={preference}><ResponsiveTypography.Provider value={value}>{children}</ResponsiveTypography.Provider></SizePreference.Provider>;
}
