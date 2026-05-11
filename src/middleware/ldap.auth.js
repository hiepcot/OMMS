/**
 * LDAP/Active Directory Authentication Module
 * The Kinetic Vault — Enterprise Domain Integration
 * 
 * Supports: Microsoft Active Directory, OpenLDAP, FreeIPA
 * Strategy: Hybrid — Company domain login + local fallback
 * 
 * Usage: Set LDAP_ENABLED=true in .env and configure LDAP_* variables
 */

let ldap;
try {
  ldap = require('ldapjs');
} catch {
  ldap = null; // ldapjs not installed — LDAP login will be disabled
}

const fs   = require('fs');
const path = require('path');
const db = require('../config/database');
const { generateToken } = require('./auth');

const JSON_CONFIG_PATH = path.join(__dirname, '../config/ldap-settings.json');

function loadJsonConfig() {
  try {
    if (fs.existsSync(JSON_CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(JSON_CONFIG_PATH, 'utf8'));
    }
  } catch { /* ignore */ }
  return {};
}

// ── Config from environment + JSON file override ─────────────────────────────
const saved = loadJsonConfig();

const LDAP_CONFIG = {
  enabled: saved.enabled ?? (process.env.LDAP_ENABLED === 'true'),
  url: saved.url || process.env.LDAP_URL || 'ldap://your-dc.company.local:389',
  baseDN: saved.baseDN || process.env.LDAP_BASE_DN || 'DC=company,DC=local',
  bindDN: saved.bindDN || process.env.LDAP_BIND_DN || 'CN=svc-vault,OU=ServiceAccounts,DC=company,DC=local',
  bindPassword: saved.bindPassword || process.env.LDAP_BIND_PASSWORD || '',
  userSearchBase: saved.userSearchBase || process.env.LDAP_USER_SEARCH_BASE || 'OU=Users,DC=company,DC=local',
  userSearchFilter: saved.userSearchFilter || process.env.LDAP_USER_FILTER || '(&(objectClass=person)(sAMAccountName={{username}}))',
  groupSearchBase: saved.groupSearchBase || process.env.LDAP_GROUP_SEARCH_BASE || 'OU=Groups,DC=company,DC=local',
  // Map AD groups → Kinetic Vault roles
  roleMapping: {
    [saved.roleMapping?.groupSuperAdmin || process.env.LDAP_GROUP_SUPERADMIN || 'IT-KineticVault-Admin']: 'SuperAdmin',
    [saved.roleMapping?.groupAdmin      || process.env.LDAP_GROUP_DEPTMANAGER || 'IT-KineticVault-Manager']: 'Admin',
    [saved.roleMapping?.groupUser       || process.env.LDAP_GROUP_EMPLOYEE    || 'Domain Users']: 'User',
  },
  tlsOptions: { rejectUnauthorized: (saved.tlsRejectUnauth ?? true) && process.env.LDAP_TLS_REJECT_UNAUTH !== 'false' },
  timeout: saved.timeout || parseInt(process.env.LDAP_TIMEOUT || '5000'),
};

// ── Create LDAP client ──────────────────────────────────────────────────────
function createClient() {
  if (!ldap) throw new Error('ldapjs not installed. Run: npm install ldapjs');
  return ldap.createClient({
    url: LDAP_CONFIG.url,
    tlsOptions: LDAP_CONFIG.tlsOptions,
    timeout: LDAP_CONFIG.timeout,
    connectTimeout: LDAP_CONFIG.timeout,
  });
}

// ── Search LDAP for user attributes ─────────────────────────────────────────
async function searchUser(client, username) {
  const filter = LDAP_CONFIG.userSearchFilter.replace('{{username}}', ldap.escapeFilter(username));
  
  return new Promise((resolve, reject) => {
    const opts = {
      filter,
      scope: 'sub',
      attributes: ['sAMAccountName', 'mail', 'displayName', 'department', 'memberOf', 'distinguishedName'],
    };
    
    const entries = [];
    client.search(LDAP_CONFIG.userSearchBase, opts, (err, res) => {
      if (err) return reject(err);
      res.on('searchEntry', entry => entries.push(entry.object));
      res.on('error', reject);
      res.on('end', () => resolve(entries[0] || null));
    });
  });
}

// ── Map AD groups to application role ────────────────────────────────────────
function mapGroupsToRole(memberOf = []) {
  const groups = Array.isArray(memberOf) ? memberOf : [memberOf];
  const groupNames = groups.map(dn => {
    const match = dn.match(/^CN=([^,]+)/i);
    return match ? match[1] : dn;
  });
  
  for (const [groupName, role] of Object.entries(LDAP_CONFIG.roleMapping)) {
    if (groupNames.some(g => g.toLowerCase() === groupName.toLowerCase())) {
      return role;
    }
  }
  return 'Employee'; // Default role
}

// ── Sync LDAP user to local DB (provision on first login) ────────────────────
async function syncUserToDb(ldapUser) {
  const email = ldapUser.mail || `${ldapUser.sAMAccountName}@${process.env.COMPANY_DOMAIN || 'company.local'}`;
  const role = mapGroupsToRole(ldapUser.memberOf);
  const name = ldapUser.displayName || ldapUser.sAMAccountName;
  const deptName = ldapUser.department;
  
  // Find or create department
  let deptId = null;
  if (deptName) {
    let dept = await db('departments').where({ name: deptName }).first();
    if (!dept) {
      const [newDept] = await db('departments').insert({ name: deptName }).returning('*');
      dept = newDept;
    }
    deptId = dept.id;
  }
  
  // Default factory for new users
  const defaultFactory = await db('factories').orderBy('code').first();
  const factoryId = defaultFactory ? defaultFactory.id : null;

  // Upsert user by email
  const existing = await db('users').where({ email }).first();
  if (existing) {
    const [updated] = await db('users')
      .where({ id: existing.id })
      .update({ name, role, department_id: deptId, ldap_dn: ldapUser.distinguishedName, updated_at: new Date() })
      .returning('*');
    return updated;
  } else {
    const [created] = await db('users').insert({
      email, name, role,
      department_id: deptId,
      factory_id: factoryId,
      ldap_dn: ldapUser.distinguishedName,
      ldap_source: 'active_directory',
      status: 'Active',
      created_at: new Date(),
      updated_at: new Date(),
    }).returning('*');
    return created;
  }
}

// ── Main LDAP authenticate function ─────────────────────────────────────────
async function authenticateLdap(username, password) {
  if (!LDAP_CONFIG.enabled) {
    throw new Error('LDAP is not enabled');
  }
  if (!ldap) {
    throw new Error('ldapjs not installed. Run: npm install ldapjs');
  }
  if (!username || !password) {
    throw new Error('Username and password are required');
  }

  const client = createClient();
  
  try {
    // 1. Bind with service account to search for user
    await new Promise((resolve, reject) => {
      client.bind(LDAP_CONFIG.bindDN, LDAP_CONFIG.bindPassword, err => {
        if (err) reject(new Error(`LDAP bind failed: ${err.message}`));
        else resolve();
      });
    });
    
    // 2. Search for user entry
    const userEntry = await searchUser(client, username);
    if (!userEntry) {
      throw new Error('User not found in directory');
    }
    
    // 3. Bind as user to verify password
    await new Promise((resolve, reject) => {
      client.bind(userEntry.distinguishedName, password, err => {
        if (err) reject(new Error('Invalid credentials'));
        else resolve();
      });
    });
    
    // 4. Sync to local DB
    const user = await syncUserToDb(userEntry);
    
    // 5. Generate JWT
    const token = generateToken(user);
    
    return { user, token };
  } finally {
    client.destroy();
  }
}

// ── Test LDAP connection ─────────────────────────────────────────────────────
async function testLdapConnection() {
  if (!LDAP_CONFIG.enabled) return { connected: false, reason: 'LDAP_ENABLED=false' };
  
  const client = createClient();
  return new Promise((resolve) => {
    client.bind(LDAP_CONFIG.bindDN, LDAP_CONFIG.bindPassword, err => {
      client.destroy();
      if (err) resolve({ connected: false, reason: err.message });
      else resolve({ connected: true, url: LDAP_CONFIG.url, baseDN: LDAP_CONFIG.baseDN });
    });
  });
}

// ── Runtime config reload (called by ldap.routes.js after UI save) ──────────
function reloadConfig(newConfig) {
  if (newConfig.enabled !== undefined)   LDAP_CONFIG.enabled = newConfig.enabled;
  if (newConfig.url)                     LDAP_CONFIG.url = newConfig.url;
  if (newConfig.baseDN)                  LDAP_CONFIG.baseDN = newConfig.baseDN;
  if (newConfig.bindDN)                  LDAP_CONFIG.bindDN = newConfig.bindDN;
  if (newConfig.bindPassword && newConfig.bindPassword !== '••••••••')
                                         LDAP_CONFIG.bindPassword = newConfig.bindPassword;
  if (newConfig.userSearchBase)          LDAP_CONFIG.userSearchBase = newConfig.userSearchBase;
  if (newConfig.userSearchFilter)        LDAP_CONFIG.userSearchFilter = newConfig.userSearchFilter;
  if (newConfig.groupSearchBase)         LDAP_CONFIG.groupSearchBase = newConfig.groupSearchBase;
  if (newConfig.timeout)                 LDAP_CONFIG.timeout = parseInt(newConfig.timeout);
  if (newConfig.tlsRejectUnauth !== undefined)
    LDAP_CONFIG.tlsOptions = { rejectUnauthorized: newConfig.tlsRejectUnauth };
  if (newConfig.roleMapping) {
    LDAP_CONFIG.roleMapping = {
      [newConfig.roleMapping.groupSuperAdmin || 'IT-KineticVault-Admin']: 'SuperAdmin',
      [newConfig.roleMapping.groupAdmin      || 'IT-KineticVault-Manager']: 'Admin',
      [newConfig.roleMapping.groupUser       || 'Domain Users']: 'User',
    };
  }
}

module.exports = { authenticateLdap, testLdapConnection, LDAP_CONFIG, reloadConfig };
