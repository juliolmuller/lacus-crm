-- Down for 0003_oauth_mcp: drops the jwt/mcp plugin tables.
DROP TABLE IF EXISTS "auth_jwks" CASCADE;
DROP TABLE IF EXISTS "auth_oauth_access_token" CASCADE;
DROP TABLE IF EXISTS "auth_oauth_client" CASCADE;
DROP TABLE IF EXISTS "auth_oauth_client_assertion" CASCADE;
DROP TABLE IF EXISTS "auth_oauth_client_resource" CASCADE;
DROP TABLE IF EXISTS "auth_oauth_consent" CASCADE;
DROP TABLE IF EXISTS "auth_oauth_refresh_token" CASCADE;
DROP TABLE IF EXISTS "auth_oauth_resource" CASCADE;
