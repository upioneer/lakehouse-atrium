import { useCallback, useMemo, useState } from 'react';
import type { DisplayProfile } from '@lakehouse/core';

const STORAGE_KEY = 'atrium_device_profile_id';

function readUrlProfileId(): string | null {
  if (typeof window === 'undefined') return null;
  const val = new URLSearchParams(window.location.search).get('profile');
  return val && val.trim().length > 0 ? val.trim().toLowerCase() : null;
}

function readStoredProfileId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val && val.trim().length > 0 ? val.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Manages per-device Display Profile binding.
 * Priority: ?profile=<id> URL query param -> localStorage -> 'default'.
 */
export function useDeviceProfile(profiles: DisplayProfile[]) {
  const [urlProfileId, setUrlProfileId] = useState<string | null>(() =>
    readUrlProfileId()
  );
  const [storedProfileId, setStoredProfileId] = useState<string | null>(() =>
    readStoredProfileId()
  );

  const isUrlPinned = urlProfileId !== null;
  const requestedId = urlProfileId ?? storedProfileId ?? 'default';

  const activeProfile = useMemo<DisplayProfile | null>(() => {
    if (profiles.length === 0) return null;
    return (
      profiles.find((p) => p.id === requestedId) ??
      profiles.find((p) => p.id === 'default') ??
      profiles[0] ??
      null
    );
  }, [profiles, requestedId]);

  const setDeviceProfileId = useCallback((id: string) => {
    const normalized = id.trim().toLowerCase();
    try {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    setStoredProfileId(normalized);

    if (readUrlProfileId() !== null) {
      const url = new URL(window.location.href);
      url.searchParams.set('profile', normalized);
      window.history.replaceState({}, '', url.toString());
      setUrlProfileId(normalized);
    }
  }, []);

  return {
    activeProfile,
    activeProfileId: activeProfile?.id ?? 'default',
    storedProfileId,
    isUrlPinned,
    setDeviceProfileId
  };
}
