-- ============================================================================
-- TRACE AI — Migration 0001: Core Normalized PostgreSQL Schema
-- ============================================================================
-- Tables:
--   1. profiles
--   2. lost_reports
--   3. found_reports
--   4. private_item_attributes
--   5. item_images
--   6. matches
--   7. verification_requests
--   8. verification_questions
--   9. verification_attempts
--  10. recovery_records
--  11. conversations
--  12. messages
--  13. notifications
--  14. admin_audit_logs
--  15. user_reports
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper trigger function to maintain updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles (linked 1:1 with auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_theme TEXT NOT NULL DEFAULT 'light' CHECK (preferred_theme IN ('light', 'dark')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a user signs up via Supabase Auth.
-- Role is ALWAYS forced to 'user' regardless of client-supplied metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'user'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Prevent non-admin/non-service users from mutating role or is_suspended directly
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  jwt_claim_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  jwt_claims_json_role TEXT := COALESCE(
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    ''
  );
BEGIN
  IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
     AND jwt_claim_role <> 'service_role'
     AND jwt_claims_json_role <> 'service_role'
  THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Unauthorized modification of privileged profile fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- Helper function for RLS admin checks (avoids recursive RLS lookups)
CREATE OR REPLACE FUNCTION public.is_admin(uid UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = uid AND role = 'admin' AND is_suspended = FALSE
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. lost_reports
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lost_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  category TEXT NOT NULL,
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 4000),
  brand TEXT,
  color TEXT NOT NULL,
  distinctive_features TEXT,
  last_seen_location TEXT NOT NULL,
  location_lat DOUBLE PRECISION,
  location_lng DOUBLE PRECISION,
  date_lost DATE NOT NULL,
  approximate_time TEXT,
  preferred_contact_method TEXT NOT NULL DEFAULT 'in_app_messaging'
    CHECK (preferred_contact_method IN ('in_app_messaging', 'mediated_handoff')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'under_review', 'matched', 'recovery_in_progress', 'recovered', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lost_reports_user_id ON public.lost_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_lost_reports_category ON public.lost_reports(category);
CREATE INDEX IF NOT EXISTS idx_lost_reports_status ON public.lost_reports(status);
CREATE INDEX IF NOT EXISTS idx_lost_reports_date_lost ON public.lost_reports(date_lost DESC);
CREATE INDEX IF NOT EXISTS idx_lost_reports_created_at ON public.lost_reports(created_at DESC);

DROP TRIGGER IF EXISTS trg_lost_reports_updated_at ON public.lost_reports;
CREATE TRIGGER trg_lost_reports_updated_at
  BEFORE UPDATE ON public.lost_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. found_reports (strictly public fields only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.found_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  category TEXT NOT NULL,
  public_description TEXT NOT NULL CHECK (char_length(public_description) BETWEEN 10 AND 4000),
  color TEXT NOT NULL,
  appearance_notes TEXT,
  found_location TEXT NOT NULL,
  location_lat DOUBLE PRECISION,
  location_lng DOUBLE PRECISION,
  date_found DATE NOT NULL,
  approximate_time TEXT,
  custody_status TEXT NOT NULL DEFAULT 'with_finder'
    CHECK (custody_status IN ('with_finder', 'campus_security', 'venue_lost_and_found', 'police_station', 'community_hub')),
  safe_contact_preference TEXT NOT NULL DEFAULT 'in_app_messaging'
    CHECK (safe_contact_preference IN ('in_app_messaging', 'mediated_handoff')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'under_review', 'matched', 'recovery_in_progress', 'recovered', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_found_reports_user_id ON public.found_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_found_reports_category ON public.found_reports(category);
CREATE INDEX IF NOT EXISTS idx_found_reports_status ON public.found_reports(status);
CREATE INDEX IF NOT EXISTS idx_found_reports_date_found ON public.found_reports(date_found DESC);
CREATE INDEX IF NOT EXISTS idx_found_reports_created_at ON public.found_reports(created_at DESC);

DROP TRIGGER IF EXISTS trg_found_reports_updated_at ON public.found_reports;
CREATE TRIGGER trg_found_reports_updated_at
  BEFORE UPDATE ON public.found_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. private_item_attributes (NEVER publicly exposed; isolated by RLS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.private_item_attributes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type TEXT NOT NULL CHECK (report_type IN ('lost', 'found')),
  report_id UUID NOT NULL,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attribute_key TEXT NOT NULL CHECK (char_length(attribute_key) BETWEEN 2 AND 100),
  question_prompt TEXT NOT NULL CHECK (char_length(question_prompt) BETWEEN 5 AND 300),
  expected_answer TEXT NOT NULL CHECK (char_length(expected_answer) BETWEEN 1 AND 500),
  hint TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_private_attrs_report ON public.private_item_attributes(report_type, report_id);
CREATE INDEX IF NOT EXISTS idx_private_attrs_owner ON public.private_item_attributes(owner_id);

DROP TRIGGER IF EXISTS trg_private_attrs_updated_at ON public.private_item_attributes;
CREATE TRIGGER trg_private_attrs_updated_at
  BEFORE UPDATE ON public.private_item_attributes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. item_images
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.item_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type TEXT NOT NULL CHECK (report_type IN ('lost', 'found')),
  report_id UUID NOT NULL,
  uploader_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  public_url TEXT,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size INTEGER NOT NULL CHECK (file_size > 0 AND file_size <= 5242880),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_item_images_report ON public.item_images(report_type, report_id);
CREATE INDEX IF NOT EXISTS idx_item_images_uploader ON public.item_images(uploader_id);

-- ----------------------------------------------------------------------------
-- 6. matches
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lost_report_id UUID NOT NULL REFERENCES public.lost_reports(id) ON DELETE CASCADE,
  found_report_id UUID NOT NULL REFERENCES public.found_reports(id) ON DELETE CASCADE,
  confidence_score DOUBLE PRECISION NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
  deterministic_score DOUBLE PRECISION NOT NULL CHECK (deterministic_score >= 0 AND deterministic_score <= 1),
  ai_score DOUBLE PRECISION CHECK (ai_score IS NULL OR (ai_score >= 0 AND ai_score <= 1)),
  scoring_mode TEXT NOT NULL CHECK (scoring_mode IN ('gemini_and_deterministic', 'deterministic_fallback')),
  model_used TEXT,
  explanation JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'potential_match'
    CHECK (status IN (
      'potential_match',
      'under_review',
      'verification_pending',
      'verified',
      'recovery_in_progress',
      'recovered',
      'rejected'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_match_lost_found UNIQUE (lost_report_id, found_report_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_lost_report ON public.matches(lost_report_id);
CREATE INDEX IF NOT EXISTS idx_matches_found_report ON public.matches(found_report_id);
CREATE INDEX IF NOT EXISTS idx_matches_status ON public.matches(status);
CREATE INDEX IF NOT EXISTS idx_matches_confidence ON public.matches(confidence_score DESC);

DROP TRIGGER IF EXISTS trg_matches_updated_at ON public.matches;
CREATE TRIGGER trg_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. verification_requests
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verification_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  claimant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  found_report_id UUID NOT NULL REFERENCES public.found_reports(id) ON DELETE CASCADE,
  lost_report_id UUID REFERENCES public.lost_reports(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'submitted', 'escalated', 'approved', 'rejected', 'locked')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts > 0),
  latest_score DOUBLE PRECISION CHECK (latest_score IS NULL OR (latest_score >= 0 AND latest_score <= 1)),
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_verification_match_claimant UNIQUE (match_id, claimant_id)
);

CREATE INDEX IF NOT EXISTS idx_verification_requests_claimant ON public.verification_requests(claimant_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON public.verification_requests(status);
CREATE INDEX IF NOT EXISTS idx_verification_requests_found ON public.verification_requests(found_report_id);

DROP TRIGGER IF EXISTS trg_verification_requests_updated_at ON public.verification_requests;
CREATE TRIGGER trg_verification_requests_updated_at
  BEFORE UPDATE ON public.verification_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. verification_questions (NEVER stores expected_answer)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verification_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_request_id UUID NOT NULL REFERENCES public.verification_requests(id) ON DELETE CASCADE,
  private_attribute_id UUID NOT NULL REFERENCES public.private_item_attributes(id) ON DELETE CASCADE,
  question_prompt TEXT NOT NULL,
  hint TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_questions_req ON public.verification_questions(verification_request_id);

-- ----------------------------------------------------------------------------
-- 9. verification_attempts
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verification_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_request_id UUID NOT NULL REFERENCES public.verification_requests(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  submitted_answers JSONB NOT NULL,
  match_ratio DOUBLE PRECISION NOT NULL CHECK (match_ratio >= 0 AND match_ratio <= 1),
  outcome TEXT NOT NULL CHECK (outcome IN ('approved', 'escalated', 'rejected', 'locked')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_attempts_req ON public.verification_attempts(verification_request_id);

-- ----------------------------------------------------------------------------
-- 10. recovery_records
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recovery_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL UNIQUE REFERENCES public.matches(id) ON DELETE CASCADE,
  verification_request_id UUID NOT NULL UNIQUE REFERENCES public.verification_requests(id) ON DELETE CASCADE,
  lost_report_id UUID NOT NULL REFERENCES public.lost_reports(id) ON DELETE CASCADE,
  found_report_id UUID NOT NULL REFERENCES public.found_reports(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  finder_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  handoff_location TEXT,
  handoff_scheduled_at TIMESTAMPTZ,
  handoff_notes TEXT,
  finder_confirmed_at TIMESTAMPTZ,
  owner_confirmed_at TIMESTAMPTZ,
  admin_confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'finder_confirmed', 'owner_confirmed', 'completed', 'disputed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recovery_owner ON public.recovery_records(owner_id);
CREATE INDEX IF NOT EXISTS idx_recovery_finder ON public.recovery_records(finder_id);
CREATE INDEX IF NOT EXISTS idx_recovery_status ON public.recovery_records(status);

DROP TRIGGER IF EXISTS trg_recovery_records_updated_at ON public.recovery_records;
CREATE TRIGGER trg_recovery_records_updated_at
  BEFORE UPDATE ON public.recovery_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. conversations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL UNIQUE REFERENCES public.matches(id) ON DELETE CASCADE,
  participant_a UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_b UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  blocked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_distinct_participants CHECK (participant_a <> participant_b)
);

CREATE INDEX IF NOT EXISTS idx_conversations_a ON public.conversations(participant_a);
CREATE INDEX IF NOT EXISTS idx_conversations_b ON public.conversations(participant_b);

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 12. messages
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  is_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON public.messages(conversation_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 13. notifications
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'new_match',
    'verification_request',
    'verification_result',
    'new_message',
    'recovery_update',
    'item_recovered'
  )),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_path TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

-- ----------------------------------------------------------------------------
-- 14. admin_audit_logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.admin_audit_logs(actor_id);

-- ----------------------------------------------------------------------------
-- 15. user_reports (abuse / duplicate / suspicious item reports)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('lost_report', 'found_report', 'message', 'user')),
  target_id UUID NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 200),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved', 'dismissed')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_reports_status ON public.user_reports(status);
CREATE INDEX IF NOT EXISTS idx_user_reports_reporter ON public.user_reports(reporter_id);

DROP TRIGGER IF EXISTS trg_user_reports_updated_at ON public.user_reports;
CREATE TRIGGER trg_user_reports_updated_at
  BEFORE UPDATE ON public.user_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Secure one-time admin bootstrap helper (restricted strictly to DBA / service_role)
-- Only succeeds when zero admins exist, and records an audit log entry.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bootstrap_admin(target_email TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_uid UUID;
BEGIN
  -- Serialize concurrent bootstrap attempts for the duration of the transaction
  PERFORM pg_advisory_xact_lock(hashtext('trace_ai_bootstrap_admin'));

  IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') THEN
    RAISE EXCEPTION 'Admin bootstrap already completed; cannot bootstrap another admin.';
  END IF;

  SELECT id INTO target_uid
  FROM public.profiles
  WHERE lower(email) = lower(trim(target_email))
  LIMIT 1;

  IF target_uid IS NULL THEN
    RAISE EXCEPTION 'No profile found for email %. Have the user sign up first.', target_email;
  END IF;

  UPDATE public.profiles
  SET role = 'admin'
  WHERE id = target_uid;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, metadata)
  VALUES (
    target_uid,
    'bootstrap_initial_admin',
    'profile',
    target_uid::text,
    jsonb_build_object('email', lower(trim(target_email)))
  );

  RETURN target_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_admin(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_admin(TEXT) TO postgres, service_role;
