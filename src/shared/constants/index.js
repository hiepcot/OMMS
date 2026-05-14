/**
 * Shared domain constants for The Kinetic Vault.
 *
 * All status strings, type enums, and vocabulary that appear in multiple
 * route/service files must be imported from here instead of being hardcoded.
 *
 * Usage:
 *   const { ASSET_STATUSES, EMPLOYEE_STATUSES } = require('../../shared/constants');
 */

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

const ASSET_STATUSES = Object.freeze({
  ACTIVE:          'Active',         // In normal use / assigned
  IN_STORAGE:      'In Storage',     // Available in store, not assigned
  MAINTENANCE:     'Maintenance',    // Undergoing repair or service
  WAIT_SCRAP:      'Wait Scrap',     // Awaiting disposal/scrapping
  LOST:            'Lost',           // Confirmed missing
  DECOMMISSIONED:  'Decommissioned', // Retired from service
});

/** Statuses where an asset can be checked out / assigned to someone */
const ASSET_ASSIGNABLE_STATUSES = Object.freeze([
  ASSET_STATUSES.IN_STORAGE,
  ASSET_STATUSES.ACTIVE,
]);

/** Statuses that block new assignments */
const ASSET_BLOCKED_STATUSES = Object.freeze([
  ASSET_STATUSES.WAIT_SCRAP,
  ASSET_STATUSES.DECOMMISSIONED,
  ASSET_STATUSES.LOST,
]);

/** Status to set when an asset is returned from assignment */
const ASSET_DEFAULT_RETURN_STATUS = ASSET_STATUSES.IN_STORAGE;

// Check-in condition → asset status mapping
const CHECKIN_CONDITION_STATUS_MAP = Object.freeze({
  Good:         ASSET_STATUSES.IN_STORAGE,
  Damaged:      ASSET_STATUSES.MAINTENANCE,
  'Needs Repair': ASSET_STATUSES.MAINTENANCE,
  Lost:         ASSET_STATUSES.LOST,
});

// ---------------------------------------------------------------------------
// Employees
// ---------------------------------------------------------------------------

const EMPLOYEE_STATUSES = Object.freeze({
  ACTIVE:      'Active',
  ONBOARDING:  'Onboarding',
  TRANSFERRED: 'Transferred',
  SUSPENDED:   'Suspended',
  TERMINATED:  'Terminated',
});

// ---------------------------------------------------------------------------
// Users (login accounts)
// ---------------------------------------------------------------------------

const USER_STATUSES = Object.freeze({
  ACTIVE:   'Active',
  INACTIVE: 'Inactive',
});

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

const REQUEST_TYPES = Object.freeze({
  IT_SUPPORT:    'IT Support',
  MAINTENANCE:   'Maintenance',
  PROCUREMENT:   'Procurement',
  ONBOARDING:    'Onboarding',
  OFFBOARDING:   'Offboarding',
  OTHER:         'Other',
});

const REQUEST_PRIORITIES = Object.freeze({
  LOW:      'Low',
  MEDIUM:   'Medium',
  HIGH:     'High',
  CRITICAL: 'Critical',
});

// NOTE: Request workflow stages live in src/core/workflow/index.js (REQUEST_STAGES).
// Import from there for stage transitions.

// ---------------------------------------------------------------------------
// Items / Inventory
// ---------------------------------------------------------------------------

const ITEM_TYPES = Object.freeze({
  ASSET:        'asset',
  CONSUMABLE:   'consumable',
  SPARE_PART:   'spare_part',
  RAW_MATERIAL: 'raw_material',
  TOOL:         'tool',
  SERVICE:      'service',
});

const STOCK_TRANSACTION_TYPES = Object.freeze({
  IN:       'IN',       // Receive into stock
  OUT:      'OUT',      // Issue from stock
  ADJUST:   'ADJUST',   // Manual stock correction
  TRANSFER: 'TRANSFER', // Move between locations
  RETURN:   'RETURN',   // Return to stock
});

// ---------------------------------------------------------------------------
// Licenses / Software
// ---------------------------------------------------------------------------

const LICENSE_STATUSES = Object.freeze({
  ACTIVE:  'Active',
  EXPIRED: 'Expired',
  PENDING: 'Pending',
});

// ---------------------------------------------------------------------------
// Import / file upload aliases (normalize user-supplied values to canonical)
// ---------------------------------------------------------------------------

/** Maps common Vietnamese/English import aliases to canonical ASSET_STATUSES values */
const ASSET_STATUS_IMPORT_ALIASES = Object.freeze({
  active:    ASSET_STATUSES.ACTIVE,
  'dang dung': ASSET_STATUSES.ACTIVE,
  'hoat dong': ASSET_STATUSES.ACTIVE,
  storage:   ASSET_STATUSES.IN_STORAGE,
  kho:       ASSET_STATUSES.IN_STORAGE,
  'in storage': ASSET_STATUSES.IN_STORAGE,
  maintenance: ASSET_STATUSES.MAINTENANCE,
  'bao tri':   ASSET_STATUSES.MAINTENANCE,
  lost:        ASSET_STATUSES.LOST,
  'mat':       ASSET_STATUSES.LOST,
  scrap:       ASSET_STATUSES.WAIT_SCRAP,
  'cho thanh ly': ASSET_STATUSES.WAIT_SCRAP,
  decommissioned: ASSET_STATUSES.DECOMMISSIONED,
  'ngung su dung': ASSET_STATUSES.DECOMMISSIONED,
});

/**
 * Normalize a raw import status string to a canonical ASSET_STATUSES value.
 * Returns the original string if no alias matches.
 */
function normalizeAssetStatus(raw) {
  if (!raw) return ASSET_STATUSES.IN_STORAGE;
  const key = String(raw).toLowerCase().trim();
  return ASSET_STATUS_IMPORT_ALIASES[key] || raw;
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
  ASSET_STATUSES,
  ASSET_ASSIGNABLE_STATUSES,
  ASSET_BLOCKED_STATUSES,
  ASSET_DEFAULT_RETURN_STATUS,
  ASSET_STATUS_IMPORT_ALIASES,
  CHECKIN_CONDITION_STATUS_MAP,
  EMPLOYEE_STATUSES,
  ITEM_TYPES,
  LICENSE_STATUSES,
  REQUEST_PRIORITIES,
  REQUEST_TYPES,
  STOCK_TRANSACTION_TYPES,
  USER_STATUSES,
  normalizeAssetStatus,
};
