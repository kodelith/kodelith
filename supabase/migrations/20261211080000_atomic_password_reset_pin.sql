-- Consume Operator-issued password reset PINs atomically.
-- This prevents parallel requests from reusing an attempt counter or the same PIN.
CREATE OR REPLACE FUNCTION public.kodelith_consume_password_reset_pin(
  p_username_key text,
  p_pin_hash text
)
RETURNS TABLE(matched boolean, attempts integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_request_id uuid;
  v_stored_hash text;
  v_attempts integer;
  v_matched boolean;
BEGIN
  SELECT id, pin_hash, attempts
    INTO v_request_id, v_stored_hash, v_attempts
    FROM public.kodelith_password_reset_requests
   WHERE username_key = p_username_key
     AND status = 'pin_issued'
     AND expires_at > now()
     AND attempts < 5
   ORDER BY issued_at DESC NULLS LAST, created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 5;
    RETURN;
  END IF;

  v_matched := v_stored_hash IS NOT NULL AND v_stored_hash = p_pin_hash;

  UPDATE public.kodelith_password_reset_requests
     SET attempts = v_attempts + 1,
         status = CASE
           WHEN v_matched THEN 'completed'
           WHEN v_attempts + 1 >= 5 THEN 'expired'
           ELSE 'pin_issued'
         END,
         pin_hash = CASE WHEN v_matched THEN NULL ELSE pin_hash END,
         used_at = CASE WHEN v_matched THEN now() ELSE used_at END
   WHERE id = v_request_id
     AND status = 'pin_issued';

  RETURN QUERY SELECT v_matched, v_attempts + 1;
END
$function$;

REVOKE EXECUTE ON FUNCTION public.kodelith_consume_password_reset_pin(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kodelith_consume_password_reset_pin(text, text)
  TO service_role;

CREATE INDEX IF NOT EXISTS kodelith_password_reset_requests_active_pin_idx
  ON public.kodelith_password_reset_requests(username_key, issued_at DESC)
  WHERE status = 'pin_issued';
