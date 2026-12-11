-- Align the database launch-slot default with the UI's three-project limit.
-- Existing projects and purchased launch-slot entitlements are preserved.
CREATE OR REPLACE FUNCTION public.kodelith_enforce_launch_slots()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_slots integer := 3;
  v_count integer;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.projects AS p
    WHERE p.id = NEW.id
      AND p.user_id = NEW.user_id
  ) THEN
    RETURN NEW;
  END IF;

  SELECT 3 + COALESCE(quantity, 0)
    INTO v_slots
    FROM public.kodelith_entitlements
   WHERE user_id = NEW.user_id
     AND entitlement_key = 'launch_slot';

  v_slots := COALESCE(v_slots, 3);

  SELECT count(*)
    INTO v_count
    FROM public.projects
   WHERE user_id = NEW.user_id;

  IF v_count >= v_slots THEN
    RAISE EXCEPTION
      'You have used all % website launch slots. Get another slot from the Kodelith Shop.',
      v_slots;
  END IF;

  RETURN NEW;
END
$function$;

-- Trigger execution does not require direct RPC permission.
REVOKE EXECUTE ON FUNCTION public.kodelith_enforce_launch_slots()
  FROM PUBLIC, anon, authenticated;

-- Cache the auth.uid() result per statement in the policies below.
ALTER POLICY "Users read own Kodelith entitlements"
  ON public.kodelith_entitlements
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users read own Kodelith feedback"
  ON public.kodelith_feedback
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users submit own Kodelith feedback"
  ON public.kodelith_feedback
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users read own Kodelith task claims"
  ON public.kodelith_task_claims
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users read own Kodelith transactions"
  ON public.kodelith_wallet_transactions
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users read own Kodelith wallet"
  ON public.kodelith_wallets
  USING ((SELECT auth.uid()) = user_id);

CREATE INDEX IF NOT EXISTS kodelith_feedback_user_id_idx
  ON public.kodelith_feedback (user_id);

CREATE INDEX IF NOT EXISTS kodelith_wallet_transactions_user_id_idx
  ON public.kodelith_wallet_transactions (user_id);
