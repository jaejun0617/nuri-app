// Enable only in a build whose backend has the complete protected contract.
// The service address alone never authorizes a rollout.
export const communitySubmissionEnabled: boolean = false;

export type AuthorVisibility = {
  publishNickname: boolean;
  publishPhoto: boolean;
};
export const privateAuthorVisibility: AuthorVisibility = {
  publishNickname: false,
  publishPhoto: false,
};

export function decodeAuthorVisibility(
  value: unknown,
): AuthorVisibility | null {
  if (
    !value ||
    typeof value !== 'object' ||
    !('publishNickname' in value) ||
    !('publishPhoto' in value) ||
    typeof value.publishNickname !== 'boolean' ||
    typeof value.publishPhoto !== 'boolean'
  )
    return null;
  return {
    publishNickname: value.publishNickname,
    publishPhoto: value.publishPhoto,
  };
}
