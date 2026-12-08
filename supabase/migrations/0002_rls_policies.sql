-- ============================================================================
-- TRACE AI — Migration 0002: Row Level Security (RLS) Policies
-- ============================================================================
-- Enforces strict privacy isolation, ownership boundaries, and RBAC.
-- Idempotent: drops named policies if they already exist before recreating.
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.found_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_item_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- profiles
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can read own profile or admin reads all" ON public.profiles;
CREATE POLICY "Users can read own profile or admin reads all"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can update own profile non-privileged fields" ON public.profiles;
CREATE POLICY "Users can update own profile non-privileged fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
  ON public.profiles FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- lost_reports
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can browse public lost reports" ON public.lost_reports;
CREATE POLICY "Authenticated users can browse public lost reports"
  ON public.lost_reports FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Users can insert own lost reports" ON public.lost_reports;
CREATE POLICY "Users can insert own lost reports"
  ON public.lost_reports FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Owners or admins can update lost reports" ON public.lost_reports;
CREATE POLICY "Owners or admins can update lost reports"
  ON public.lost_reports FOR UPDATE
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Owners or admins can delete lost reports" ON public.lost_reports;
CREATE POLICY "Owners or admins can delete lost reports"
  ON public.lost_reports FOR DELETE
  USING (auth.uid() = user_id OR public.is_admin());

-- ----------------------------------------------------------------------------
-- found_reports (contains public fields only)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can browse public found reports" ON public.found_reports;
CREATE POLICY "Authenticated users can browse public found reports"
  ON public.found_reports FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Users can insert own found reports" ON public.found_reports;
CREATE POLICY "Users can insert own found reports"
  ON public.found_reports FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Owners or admins can update found reports" ON public.found_reports;
CREATE POLICY "Owners or admins can update found reports"
  ON public.found_reports FOR UPDATE
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Owners or admins can delete found reports" ON public.found_reports;
CREATE POLICY "Owners or admins can delete found reports"
  ON public.found_reports FOR DELETE
  USING (auth.uid() = user_id OR public.is_admin());

-- ----------------------------------------------------------------------------
-- private_item_attributes (STRICT PRIVACY ISOLATION)
-- NEVER accessible to other users or potential claimants!
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Only attribute owner or admin can read private attributes" ON public.private_item_attributes;
CREATE POLICY "Only attribute owner or admin can read private attributes"
  ON public.private_item_attributes FOR SELECT
  USING (auth.uid() = owner_id OR public.is_admin());

DROP POLICY IF EXISTS "Only attribute owner can insert private attributes" ON public.private_item_attributes;
CREATE POLICY "Only attribute owner can insert private attributes"
  ON public.private_item_attributes FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Only attribute owner or admin can update private attributes" ON public.private_item_attributes;
CREATE POLICY "Only attribute owner or admin can update private attributes"
  ON public.private_item_attributes FOR UPDATE
  USING (auth.uid() = owner_id OR public.is_admin())
  WITH CHECK (auth.uid() = owner_id OR public.is_admin());

DROP POLICY IF EXISTS "Only attribute owner or admin can delete private attributes" ON public.private_item_attributes;
CREATE POLICY "Only attribute owner or admin can delete private attributes"
  ON public.private_item_attributes FOR DELETE
  USING (auth.uid() = owner_id OR public.is_admin());

-- ----------------------------------------------------------------------------
-- item_images (Strictly owner/uploader or admin; others use authorized backend signed URLs)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can view item images" ON public.item_images;
DROP POLICY IF EXISTS "Authorized users can view item images" ON public.item_images;
CREATE POLICY "Authorized users can view item images"
  ON public.item_images FOR SELECT
  USING (
    auth.uid() = uploader_id
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Uploaders can insert own item images" ON public.item_images;
CREATE POLICY "Uploaders can insert own item images"
  ON public.item_images FOR INSERT
  WITH CHECK (
    auth.uid() = uploader_id
    AND (
      (report_type = 'lost' AND EXISTS (
        SELECT 1 FROM public.lost_reports lr WHERE lr.id = report_id AND lr.user_id = auth.uid()
      ))
      OR (report_type = 'found' AND EXISTS (
        SELECT 1 FROM public.found_reports fr WHERE fr.id = report_id AND fr.user_id = auth.uid()
      ))
    )
  );

DROP POLICY IF EXISTS "Uploaders or admins can delete item images" ON public.item_images;
CREATE POLICY "Uploaders or admins can delete item images"
  ON public.item_images FOR DELETE
  USING (auth.uid() = uploader_id OR public.is_admin());

-- ----------------------------------------------------------------------------
-- matches
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Participants or admins can read matches" ON public.matches;
CREATE POLICY "Participants or admins can read matches"
  ON public.matches FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.lost_reports lr WHERE lr.id = lost_report_id AND lr.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.found_reports fr WHERE fr.id = found_report_id AND fr.user_id = auth.uid())
  );

-- ----------------------------------------------------------------------------
-- verification_requests
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Claimant, found owner, or admin can view verification requests" ON public.verification_requests;
CREATE POLICY "Claimant, found owner, or admin can view verification requests"
  ON public.verification_requests FOR SELECT
  USING (
    auth.uid() = claimant_id
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.found_reports fr WHERE fr.id = found_report_id AND fr.user_id = auth.uid())
  );

-- ----------------------------------------------------------------------------
-- verification_questions (prompts only, never expected answers)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Claimant or admin can view verification questions" ON public.verification_questions;
CREATE POLICY "Claimant or admin can view verification questions"
  ON public.verification_questions FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.verification_requests vr
      WHERE vr.id = verification_request_id AND vr.claimant_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- verification_attempts
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Claimant or admin can view verification attempts" ON public.verification_attempts;
CREATE POLICY "Claimant or admin can view verification attempts"
  ON public.verification_attempts FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.verification_requests vr
      WHERE vr.id = verification_request_id AND vr.claimant_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- recovery_records
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Owner, finder, or admin can view recovery records" ON public.recovery_records;
CREATE POLICY "Owner, finder, or admin can view recovery records"
  ON public.recovery_records FOR SELECT
  USING (
    auth.uid() = owner_id
    OR auth.uid() = finder_id
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- conversations & messages
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Participants or admin can view conversations" ON public.conversations;
CREATE POLICY "Participants or admin can view conversations"
  ON public.conversations FOR SELECT
  USING (
    auth.uid() = participant_a
    OR auth.uid() = participant_b
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Participants or admin can view messages" ON public.messages;
CREATE POLICY "Participants or admin can view messages"
  ON public.messages FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Unblocked participants can insert messages" ON public.messages;
CREATE POLICY "Unblocked participants can insert messages"
  ON public.messages FOR INSERT
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND c.is_blocked = FALSE
        AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- notifications
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
CREATE POLICY "Users can read own notifications"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- admin_audit_logs
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Only admins can read audit logs" ON public.admin_audit_logs;
CREATE POLICY "Only admins can read audit logs"
  ON public.admin_audit_logs FOR SELECT
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- user_reports
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can create reports" ON public.user_reports;
CREATE POLICY "Users can create reports"
  ON public.user_reports FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "Reporters can view own reports and admins view all" ON public.user_reports;
CREATE POLICY "Reporters can view own reports and admins view all"
  ON public.user_reports FOR SELECT
  USING (auth.uid() = reporter_id OR public.is_admin());

DROP POLICY IF EXISTS "Admins can update user reports" ON public.user_reports;
CREATE POLICY "Admins can update user reports"
  ON public.user_reports FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
