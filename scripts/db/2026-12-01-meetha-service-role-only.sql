-- Forward-only durable record of the independent production containment.
-- Reviewed operator execution only; this file is not in an automatic migration path.
-- All table access in the app is through the server's service role.
BEGIN;
ALTER POLICY service_role_all_credits ON public.credits TO service_role;
ALTER POLICY service_role_all_generations ON public.generations TO service_role;
ALTER POLICY service_role_all_feedback ON public.postability_feedback TO service_role;
ALTER POLICY service_role_all_profiles ON public.profiles TO service_role;
ALTER POLICY service_role_all_referrals ON public.referrals TO service_role;
ALTER POLICY service_role_all_users ON public.users TO service_role;
COMMIT;
