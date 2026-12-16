-- Fix service_role permissions
-- The service_role needs explicit GRANT permissions to access tables

-- Grant permissions on all existing tables
GRANT ALL ON public.profiles TO service_role;
GRANT ALL ON public.subscriptions TO service_role;
GRANT ALL ON public.usage TO service_role;
GRANT ALL ON public.user_industries TO service_role;
GRANT ALL ON public.stories TO service_role;
GRANT ALL ON public.generated_content TO service_role;
GRANT ALL ON public.tier_limits TO service_role;
GRANT ALL ON public.daily_usage TO service_role;

-- Also grant usage on sequences
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Ensure service_role can use the schema
GRANT USAGE ON SCHEMA public TO service_role;

-- Test data removed (was hardcoded user ID from dev environment)
