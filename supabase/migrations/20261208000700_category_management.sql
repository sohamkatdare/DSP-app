CREATE OR REPLACE FUNCTION public.dsp_save_point_category(
  p_id uuid, p_name text, p_display_name text, p_threshold numeric,
  p_color text, p_icon text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE user_id = auth.uid()
    AND (role = 'admin' OR (role = 'officer' AND officer_position = 'vp_operations'))) THEN
    RAISE EXCEPTION 'Operations access required';
  END IF;
  IF nullif(trim(p_display_name),'') IS NULL OR p_threshold IS NULL OR p_threshold < 0 THEN
    RAISE EXCEPTION 'Invalid category';
  END IF;
  IF p_id IS NULL THEN
    IF nullif(trim(p_name),'') IS NULL THEN RAISE EXCEPTION 'Category key required'; END IF;
    INSERT INTO public.point_categories(name,display_name,threshold,color,icon,sort_order)
    VALUES (lower(trim(p_name)),trim(p_display_name),p_threshold,p_color,p_icon,
      (SELECT coalesce(max(sort_order),0)+1 FROM public.point_categories));
  ELSE
    UPDATE public.point_categories SET display_name=trim(p_display_name),threshold=p_threshold,
      color=p_color,icon=p_icon,updated_at=now() WHERE id=p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.dsp_remove_point_category(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE user_id = auth.uid()
    AND (role = 'admin' OR (role = 'officer' AND officer_position = 'vp_operations'))) THEN
    RAISE EXCEPTION 'Operations access required';
  END IF;
  UPDATE public.point_categories SET is_active=false,updated_at=now() WHERE id=p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.dsp_save_point_category(uuid,text,text,numeric,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dsp_remove_point_category(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_save_point_category(uuid,text,text,numeric,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dsp_remove_point_category(uuid) TO authenticated;
