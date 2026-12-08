import type {
  ContactMethod,
  CustodyStatus,
  ItemCategory,
  MatchStatus,
  RecoveryStatus,
  ReportStatus,
  VerificationStatus,
} from './constants.js';

export type UserRole = 'user' | 'admin';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  role: UserRole;
  is_suspended: boolean;
  preferred_theme: 'light' | 'dark';
  created_at: string;
  updated_at: string;
}

export interface ItemImage {
  id: string;
  report_type: 'lost' | 'found';
  report_id: string;
  uploader_id: string;
  storage_path: string;
  public_url?: string | null;
  mime_type: string;
  file_size: number;
  is_primary: boolean;
  created_at: string;
}

export interface PrivateItemAttributeInput {
  attribute_key: string;
  question_prompt: string;
  expected_answer: string;
  hint?: string;
}

export interface PrivateItemAttributePublic {
  id: string;
  attribute_key: string;
  question_prompt: string;
  hint?: string | null;
}

export interface PrivateItemAttributeOwner extends PrivateItemAttributePublic {
  expected_answer: string;
  created_at: string;
}

export interface LostReport {
  id: string;
  user_id: string;
  title: string;
  category: ItemCategory;
  description: string;
  brand?: string | null;
  color: string;
  distinctive_features?: string | null;
  last_seen_location: string;
  location_lat?: number | null;
  location_lng?: number | null;
  date_lost: string;
  approximate_time?: string | null;
  preferred_contact_method: ContactMethod;
  status: ReportStatus;
  created_at: string;
  updated_at: string;
  images?: ItemImage[];
  private_attributes?: PrivateItemAttributeOwner[];
}

export interface FoundReport {
  id: string;
  user_id: string;
  title: string;
  category: ItemCategory;
  public_description: string;
  color: string;
  appearance_notes?: string | null;
  found_location: string;
  location_lat?: number | null;
  location_lng?: number | null;
  date_found: string;
  approximate_time?: string | null;
  custody_status: CustodyStatus;
  safe_contact_preference: ContactMethod;
  status: ReportStatus;
  created_at: string;
  updated_at: string;
  images?: ItemImage[];
  /** Only populated for the owner of the found report or an admin */
  private_attributes?: PrivateItemAttributeOwner[];
  /** Non-sensitive count so claimants know verification is configured */
  private_attribute_count?: number;
}

export interface MatchExplanation {
  summary: string;
  similar_characteristics: string[];
  conflicting_characteristics: string[];
  uncertainty_indicators: string[];
  time_compatibility: string;
  location_compatibility: string;
  image_analysis_note: string;
}

export interface MatchRecord {
  id: string;
  lost_report_id: string;
  found_report_id: string;
  confidence_score: number;
  deterministic_score: number;
  ai_score?: number | null;
  scoring_mode: 'gemini_and_deterministic' | 'deterministic_fallback';
  model_used?: string | null;
  explanation: MatchExplanation;
  status: MatchStatus;
  created_at: string;
  updated_at: string;
  lost_report?: LostReport;
  found_report?: FoundReport;
}

export interface VerificationQuestion {
  id: string;
  verification_request_id: string;
  private_attribute_id: string;
  question_prompt: string;
  hint?: string | null;
  sort_order: number;
}

export interface VerificationAttempt {
  id: string;
  verification_request_id: string;
  attempt_number: number;
  submitted_answers: Array<{ question_id: string; answer: string }>;
  match_ratio: number;
  outcome: 'approved' | 'escalated' | 'rejected' | 'locked';
  notes?: string | null;
  created_at: string;
}

export interface VerificationRequest {
  id: string;
  match_id: string;
  claimant_id: string;
  found_report_id: string;
  lost_report_id?: string | null;
  status: VerificationStatus;
  attempt_count: number;
  max_attempts: number;
  latest_score?: number | null;
  reviewer_id?: string | null;
  reviewer_notes?: string | null;
  created_at: string;
  updated_at: string;
  questions?: VerificationQuestion[];
  attempts?: VerificationAttempt[];
  match?: MatchRecord;
}

export interface RecoveryRecord {
  id: string;
  match_id: string;
  verification_request_id: string;
  lost_report_id: string;
  found_report_id: string;
  owner_id: string;
  finder_id: string;
  handoff_location?: string | null;
  handoff_scheduled_at?: string | null;
  handoff_notes?: string | null;
  finder_confirmed_at?: string | null;
  owner_confirmed_at?: string | null;
  admin_confirmed_by?: string | null;
  status: RecoveryStatus;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  match_id: string;
  participant_a: string;
  participant_b: string;
  is_blocked: boolean;
  blocked_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  is_flagged: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  type:
    | 'new_match'
    | 'verification_request'
    | 'verification_result'
    | 'new_message'
    | 'recovery_update'
    | 'item_recovered';
  title: string;
  body: string;
  link_path?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface UserReport {
  id: string;
  reporter_id: string;
  target_type: 'lost_report' | 'found_report' | 'message' | 'user';
  target_id: string;
  reason: string;
  details?: string | null;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  reviewed_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConfigStatus {
  supabaseConfigured: boolean;
  supabaseAuthConfigured: boolean;
  storageConfigured: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
}

export interface VisionBoundingBox {
  label: string;
  box_2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0-1000
}

export interface VisionAnalysisResult {
  category: ItemCategory;
  object_type: string;
  suggested_title: string;
  main_colors: string[];
  shape_and_appearance: string;
  brand_or_model: string;
  visible_text: string;
  distinctive_characteristics: string[];
  other_detected_objects: string[];
  confidence: number | null;
  bounding_boxes: VisionBoundingBox[];
  public_summary: string;
  model_used: string;
}
