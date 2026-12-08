export const ITEM_CATEGORIES = [
  'Electronics',
  'Wallets & Cards',
  'Keys & Access Badges',
  'Bags & Luggage',
  'Jewelry & Watches',
  'Eyewear',
  'Documents & IDs',
  'Clothing & Accessories',
  'Books & Stationery',
  'Sports & Personal Gear',
  'Other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const REPORT_STATUSES = [
  'open',
  'under_review',
  'matched',
  'recovery_in_progress',
  'recovered',
  'closed',
] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const MATCH_STATUSES = [
  'potential_match',
  'under_review',
  'verification_pending',
  'verified',
  'recovery_in_progress',
  'recovered',
  'rejected',
] as const;

export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const MATCH_STATUS_LABELS: Record<MatchStatus, string> = {
  potential_match: 'Potential Match',
  under_review: 'Under Review',
  verification_pending: 'Verification Pending',
  verified: 'Verified',
  recovery_in_progress: 'Recovery in Progress',
  recovered: 'Recovered',
  rejected: 'Rejected',
};

export const VERIFICATION_STATUSES = [
  'pending',
  'submitted',
  'escalated',
  'approved',
  'rejected',
  'locked',
] as const;

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const RECOVERY_STATUSES = [
  'scheduled',
  'finder_confirmed',
  'owner_confirmed',
  'completed',
  'disputed',
  'cancelled',
] as const;

export type RecoveryStatus = (typeof RECOVERY_STATUSES)[number];

export const CUSTODY_STATUSES = [
  'with_finder',
  'campus_security',
  'venue_lost_and_found',
  'police_station',
  'community_hub',
] as const;

export type CustodyStatus = (typeof CUSTODY_STATUSES)[number];

export const CUSTODY_STATUS_LABELS: Record<CustodyStatus, string> = {
  with_finder: 'With Finder (Safe Custody)',
  campus_security: 'Campus Security Office',
  venue_lost_and_found: 'Venue Lost & Found Desk',
  police_station: 'Local Police Station',
  community_hub: 'Community Drop-off Hub',
};

export const CONTACT_METHODS = [
  'in_app_messaging',
  'mediated_handoff',
] as const;

export type ContactMethod = (typeof CONTACT_METHODS)[number];

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_VERIFICATION_ATTEMPTS = 3;
