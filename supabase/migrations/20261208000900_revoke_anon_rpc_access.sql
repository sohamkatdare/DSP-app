-- This project grants EXECUTE to anon explicitly through default privileges.
-- Revoking PUBLIC alone does not remove those grants.
REVOKE EXECUTE ON FUNCTION public.delete_user_account(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_update_member(uuid,text,boolean,text,text,text,integer,text,text,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_clear_officer_positions() FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_start_new_semester(timestamptz) FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_cancel_own_event(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_delete_my_account() FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_can_manage_bid_night() FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_save_point_category(uuid,text,text,numeric,text,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_remove_point_category(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.dsp_can_view_chapter_activity() FROM anon;
