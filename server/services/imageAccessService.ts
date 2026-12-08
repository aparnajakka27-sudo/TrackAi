import { getEnv } from '../config/env.js';
import { getServiceSupabase } from '../lib/supabase.js';
import type { ItemImage, Profile } from '../../shared/types.js';

const DEFAULT_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export function isAuthorizedForLostImages(
  viewer: Profile | undefined,
  lostOwnerId: string,
  isMatchedParticipant = false
): boolean {
  if (!viewer) return false;
  if (viewer.role === 'admin') return true;
  if (viewer.id === lostOwnerId) return true;
  return isMatchedParticipant;
}

export function isAuthorizedForFoundImages(
  viewer: Profile | undefined,
  foundOwnerId: string,
  foundReportId: string,
  approvedFoundIds: Set<string>
): boolean {
  if (!viewer) return false;
  if (viewer.role === 'admin') return true;
  if (viewer.id === foundOwnerId) return true;
  return approvedFoundIds.has(foundReportId);
}

/**
 * Generates a short-lived signed URL ONLY after verifying explicit authorization.
 * Service-role storage access is never invoked when isAuthorized is false.
 */
export async function createAuthorizedSignedUrl(
  storagePath: string,
  isAuthorized: boolean,
  ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<string | null> {
  if (!isAuthorized) {
    return null;
  }
  try {
    const supabase = getServiceSupabase();
    const bucket = getEnv().storageBucket;
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(storagePath, ttlSeconds);

    if (error || !data?.signedUrl) {
      return null;
    }
    return data.signedUrl;
  } catch {
    return null;
  }
}

export async function signImagesIfAuthorized(
  images: ItemImage[],
  isAuthorized: boolean,
  ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<ItemImage[]> {
  if (!isAuthorized || images.length === 0) {
    return [];
  }
  return Promise.all(
    images.map(async (img) => ({
      ...img,
      public_url: await createAuthorizedSignedUrl(
        img.storage_path,
        true,
        ttlSeconds
      ),
    }))
  );
}

/**
 * Returns the set of found_report_id values for which the given user has an APPROVED verification.
 */
export async function getApprovedFoundReportIdsForUser(
  userId?: string
): Promise<Set<string>> {
  if (!userId) return new Set();
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from('verification_requests')
    .select('found_report_id')
    .eq('claimant_id', userId)
    .eq('status', 'approved');

  return new Set((data ?? []).map((r) => r.found_report_id as string));
}
