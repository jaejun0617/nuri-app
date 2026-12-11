import { useEffectiveSeason } from '../providers/SeasonPreferenceProvider';
import { getSeasonActionColors } from '../../theme/seasonal/interactionAccent';

/** Use for interaction emphasis, not category, content, or risk colors. */
export function useSeasonActionColors() {
  return getSeasonActionColors(useEffectiveSeason());
}
