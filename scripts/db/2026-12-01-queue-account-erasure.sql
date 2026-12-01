-- Manual release gate only. This migration queues a request; it deletes nothing.
BEGIN;
CREATE TABLE IF NOT EXISTS public.account_erasure_requests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL UNIQUE,
  -- A distinct receipt survives eventual app-account deletion. Do not add a cascading FK.
  auth_subject uuid NOT NULL,
  state text NOT NULL DEFAULT 'received' CHECK (state IN ('received','needs_review','in_progress','verified_complete','closed_with_retention')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  private_inventory jsonb NOT NULL
);
ALTER TABLE public.account_erasure_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_erasure_requests FROM PUBLIC, anon, authenticated;

-- Caller must be the application backend and pass the verified session identity.
CREATE OR REPLACE FUNCTION public.queue_account_erasure(
  p_owner_id bigint, p_open_id text, p_auth_subject uuid
)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  receipt_id bigint;
  actual_open_id text;
  snapshot jsonb;
BEGIN
  SELECT u.open_id INTO actual_open_id FROM public.users u WHERE u.id = p_owner_id FOR UPDATE;
  IF NOT FOUND OR actual_open_id IS DISTINCT FROM p_open_id OR p_auth_subject IS NULL THEN
    RAISE EXCEPTION 'Account does not match the request' USING ERRCODE='42501';
  END IF;
  SELECT q.id INTO receipt_id
    FROM public.account_erasure_requests q WHERE q.owner_id = p_owner_id AND q.auth_subject = p_auth_subject;
  IF FOUND THEN RETURN receipt_id; END IF;

  -- Save only asset references needed for reconciliation. No photos, prompt
  -- text, billing information, addresses or training descriptors are copied.
  SELECT jsonb_build_object(
    'generations', COALESCE((
      SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'image_key', g.image_key, 'image_url', g.image_url,
        'card_key', to_jsonb(g)->'card_key', 'card_url', to_jsonb(g)->'card_url'
      ))) FROM public.generations g WHERE g.user_id=p_owner_id
    ), '[]'::jsonb),
    'profile', COALESCE((
      SELECT jsonb_strip_nulls(jsonb_build_object(
        'preview_url', to_jsonb(p)->'aesthetic_preview_url',
        'reference_image_urls', to_jsonb(p)->'reference_image_urls',
        'transformation_card_url', to_jsonb(p)->'transformation_card_url',
        'identity_brief_card_url', to_jsonb(p)->'identity_brief_card_url',
        'fal_training_request_id', to_jsonb(p)->'lora_training_request_id',
        'fal_weights_url', to_jsonb(p)->'lora_weights_url'
      )) FROM public.profiles p WHERE p.user_id=p_owner_id
    ), '{}'::jsonb),
    'coverage', 'unverified'
  ) INTO snapshot;

  INSERT INTO public.account_erasure_requests (owner_id,auth_subject,private_inventory)
    VALUES (p_owner_id,p_auth_subject,snapshot) RETURNING id INTO receipt_id;
  RETURN receipt_id;
END;
$$;
REVOKE ALL ON FUNCTION public.queue_account_erasure(bigint,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.queue_account_erasure(bigint,text,uuid) TO service_role;
GRANT SELECT, INSERT ON public.account_erasure_requests TO service_role;
GRANT USAGE ON SEQUENCE public.account_erasure_requests_id_seq TO service_role;
COMMIT;
