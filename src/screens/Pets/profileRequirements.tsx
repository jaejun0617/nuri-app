import React from 'react';
import AppText from '../../app/ui/AppText';
import { PET_MANAGEMENT_COLORS } from '../../theme/pets/management';
import { UNKNOWN_BREED } from '../../services/pets/breedSearch';

export function profileErrors(name: string, detail: string, pendingGroup: boolean, memorial: boolean, deathDate: string) {
  return {
    name: !name.trim(),
    breed: pendingGroup || !detail.trim() || detail === UNKNOWN_BREED,
    deathDate: memorial && !deathDate.trim(),
  };
}
export const invalidField = { borderColor: PET_MANAGEMENT_COLORS.danger, borderWidth: 2 };
export function FieldHint({ message }: { message: string }) {
  return <AppText accessibilityLiveRegion="polite" preset="unifiedMeta" color={PET_MANAGEMENT_COLORS.danger}>{message}</AppText>;
}
