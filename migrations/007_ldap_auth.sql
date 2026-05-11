-- Migration 007: LDAP/AD Domain Authentication support
-- Adds ldap_dn and ldap_source fields to users table

ALTER TABLE users ADD COLUMN IF NOT EXISTS ldap_dn TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS ldap_source VARCHAR(50) DEFAULT 'local';

-- Index for fast LDAP DN lookup
CREATE INDEX IF NOT EXISTS idx_users_ldap_dn ON users(ldap_dn) WHERE ldap_dn IS NOT NULL;

-- Comments
COMMENT ON COLUMN users.ldap_dn IS 'Distinguished Name from Active Directory (e.g. CN=John,OU=Users,DC=company,DC=local)';
COMMENT ON COLUMN users.ldap_source IS 'Authentication source: local | active_directory | openldap';
