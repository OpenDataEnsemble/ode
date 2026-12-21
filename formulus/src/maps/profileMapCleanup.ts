// Profile startup must not initialize the native map SDK unless a deletion is pending.
export async function removeDeletedProfileMaps(profileId: string) {
  const { removeProfileMaps } = await import('./OfflineMapsService');
  await removeProfileMaps(profileId);
}
