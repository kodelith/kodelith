-- Restore only the browser-write permissions used by Kodelith's social/profile UI.
-- Existing RLS policies continue to enforce ownership, friend relationships,
-- and recipient-only message read receipts.

GRANT INSERT (sender_id, recipient_id)
  ON TABLE public.friend_requests TO authenticated;
GRANT UPDATE (status)
  ON TABLE public.friend_requests TO authenticated;

GRANT INSERT (sender_id, recipient_id, content)
  ON TABLE public.friend_messages TO authenticated;
GRANT UPDATE (read_at)
  ON TABLE public.friend_messages TO authenticated;

GRANT INSERT (user_id, last_seen_at)
  ON TABLE public.user_presence TO authenticated;
GRANT UPDATE (user_id, last_seen_at)
  ON TABLE public.user_presence TO authenticated;

GRANT UPDATE (display_name, bio, avatar_url, featured_project_ids, updated_at)
  ON TABLE public.profiles TO authenticated;
