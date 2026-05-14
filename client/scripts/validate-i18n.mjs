import en from '../src/i18n/en.js'
import vi from '../src/i18n/vi.js'
import lo from '../src/i18n/lo.js'

const dictionaries = { en, vi, lo }

const legacyAllowed = {
  vi: {
    missing: new Set([
      'inventory.addAsset', 'inventory.importAsset', 'inventory.selectFactoryWarning', 'inventory.offboardTooltip', 'inventory.deleteTooltip',
      'requests.confirm', 'requests.forward', 'requests.approve', 'requests.comment', 'requests.note', 'requests.toTeam', 'requests.it', 'requests.maint', 'requests.admin', 'requests.external', 'requests.details', 'requests.activity', 'requests.repairReplaceNote', 'requests.deptApprovalNote1', 'requests.deptApprovalNote2', 'requests.yourDept', 'requests.rejectReason',
      'warehouse.tag', 'warehouse.curStock', 'warehouse.qty', 'warehouse.qtyNew', 'warehouse.refNo', 'warehouse.refFull', 'warehouse.reason', 'warehouse.itemDetails', 'warehouse.category', 'warehouse.location', 'warehouse.onHand', 'warehouse.status', 'warehouse.allTypes', 'warehouse.consumables', 'warehouse.spareParts', 'warehouse.rawMaterials', 'warehouse.tools', 'warehouse.healthy', 'warehouse.minStock',
      'settings.export', 'settings.exporting', 'settings.exportSuccess', 'settings.exportError', 'settings.exportAll', 'settings.exportSelected', 'settings.import', 'settings.save', 'settings.cancel', 'settings.close', 'settings.confirm', 'settings.deleted', 'settings.updated', 'settings.success', 'settings.error', 'settings.loading', 'settings.prev', 'settings.next', 'settings.items', 'settings.of', 'settings.page', 'settings.view',
      'reports.filterFrom', 'reports.filterTo', 'reports.filterAll', 'reports.filterLocation', 'reports.filterStatus', 'reports.schedDelivery', 'reports.schedName', 'reports.schedReport', 'reports.schedFormat', 'reports.schedFrequency', 'reports.schedRecipients', 'reports.schedDaily', 'reports.schedWeekly', 'reports.schedMonthly',
      'employee.statusLabels.Pending', 'employee.statusLabels.In Progress', 'employee.statusLabels.Completed', 'employee.statusLabels.Rejected',
    ]),
    extra: new Set([
      'requests.filterType', 'requests.filterPriority', 'requests.clearFilter', 'requests.start', 'requests.complete', 'requests.noTickets', 'requests.requestTitle', 'requests.description', 'requests.type', 'requests.priority', 'requests.loadFailed',
      'common.searching', 'common.noResults',
      'employee.createAccount', 'employee.assignLicense', 'employee.addToRoster',
    ]),
  },
  lo: {
    missing: new Set([
      'inventory.addAsset', 'inventory.importAsset', 'inventory.selectFactoryWarning', 'inventory.offboardTooltip', 'inventory.deleteTooltip',
      'requests.confirm', 'requests.forward', 'requests.approve', 'requests.comment', 'requests.note', 'requests.toTeam', 'requests.it', 'requests.maint', 'requests.admin', 'requests.external', 'requests.details', 'requests.activity', 'requests.repairReplaceNote', 'requests.deptApprovalNote1', 'requests.deptApprovalNote2', 'requests.yourDept', 'requests.rejectReason',
      'warehouse.tag', 'warehouse.curStock', 'warehouse.qty', 'warehouse.qtyNew', 'warehouse.refNo', 'warehouse.refFull', 'warehouse.reason', 'warehouse.itemDetails', 'warehouse.category', 'warehouse.location', 'warehouse.onHand', 'warehouse.status', 'warehouse.allTypes', 'warehouse.consumables', 'warehouse.spareParts', 'warehouse.rawMaterials', 'warehouse.tools', 'warehouse.healthy', 'warehouse.minStock',
      'settings.export', 'settings.exporting', 'settings.exportSuccess', 'settings.exportError', 'settings.exportAll', 'settings.exportSelected', 'settings.import', 'settings.save', 'settings.cancel', 'settings.close', 'settings.confirm', 'settings.deleted', 'settings.updated', 'settings.success', 'settings.error', 'settings.loading', 'settings.prev', 'settings.next', 'settings.items', 'settings.of', 'settings.page', 'settings.view',
      'reports.filterFrom', 'reports.filterTo', 'reports.filterAll', 'reports.filterLocation', 'reports.filterStatus', 'reports.schedDelivery', 'reports.schedName', 'reports.schedReport', 'reports.schedFormat', 'reports.schedFrequency', 'reports.schedRecipients', 'reports.schedDaily', 'reports.schedWeekly', 'reports.schedMonthly',
      'employee.statusLabels.Pending', 'employee.statusLabels.In Progress', 'employee.statusLabels.Completed', 'employee.statusLabels.Rejected',
    ]),
    extra: new Set([
      'requests.filterType', 'requests.filterPriority', 'requests.clearFilter', 'requests.start', 'requests.complete', 'requests.noTickets', 'requests.requestTitle', 'requests.description', 'requests.type', 'requests.priority', 'requests.loadFailed',
    ]),
  },
}

function flattenKeys(value, prefix = '') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [prefix]

  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return flattenKeys(child, path)
  })
}

const baseKeys = new Set(flattenKeys(en))
let hasErrors = false

for (const [lang, dictionary] of Object.entries(dictionaries)) {
  if (lang === 'en') continue

  const keys = new Set(flattenKeys(dictionary))
  const missing = [...baseKeys].filter(key => !keys.has(key) && !legacyAllowed[lang]?.missing.has(key))
  const extra = [...keys].filter(key => !baseKeys.has(key) && !legacyAllowed[lang]?.extra.has(key))

  if (missing.length || extra.length) {
    hasErrors = true
    console.error(`\n${lang} translation keys do not match en:`)
    if (missing.length) console.error(`  Missing: ${missing.join(', ')}`)
    if (extra.length) console.error(`  Extra: ${extra.join(', ')}`)
  }
}

if (hasErrors) {
  process.exit(1)
}

console.log('i18n dictionaries are aligned.')
