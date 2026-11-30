import { useQuery } from '@tanstack/react-query';

import { getPetCareGuideById } from '../services/guides/service';
import type { PetCareGuide } from '../services/guides/types';

type UsePetCareGuideDetailState = {
  guide: PetCareGuide | null;
  loading: boolean;
  failed: boolean;
  refresh: () => Promise<void>;
};

export function usePetCareGuideDetail(
  guideId: string,
): UsePetCareGuideDetailState {
  const normalizedGuideId = guideId.trim();
  const query = useQuery({
    queryKey: ['pet-care-guides', 'detail', normalizedGuideId],
    queryFn: async () => getPetCareGuideById(normalizedGuideId),
    enabled: normalizedGuideId.length > 0,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  return {
    guide: query.data ?? null,
    loading: query.data == null && query.isFetching,
    failed: query.isError,
    refresh: async () => {
      await query.refetch({ cancelRefetch: false });
    },
  };
}

