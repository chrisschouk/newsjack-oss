-- Runs once, when the database volume is first created. The supabase/postgres
-- image ships these roles without passwords; Auth and PostgREST log in as
-- them with the same password as the postgres user.
\set pgpass `echo "$POSTGRES_PASSWORD"`

ALTER USER authenticator WITH PASSWORD :'pgpass';
ALTER USER supabase_auth_admin WITH PASSWORD :'pgpass';
