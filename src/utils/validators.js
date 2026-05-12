// ─── Validators & Helpers ───────────────────────────
const IP_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;
const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateIP(ip) {
  if (!IP_REGEX.test(ip)) return false;
  return ip.split('.').every((octet) => {
    const n = parseInt(octet, 10);
    return n >= 0 && n <= 255;
  });
}

function validateMAC(mac) {
  return MAC_REGEX.test(mac);
}

function validateEmail(email) {
  return EMAIL_REGEX.test(email);
}

function isNumeric(val) {
  return !isNaN(parseFloat(val)) && isFinite(val);
}

function validateYear(val) {
  const num = parseFloat(val);
  return isNumeric(val) && num >= 1990 && num <= 2100;
}

function sanitizeString(str) {
  if (!str) return '';
  return String(str).trim();
}

// Validate asset row based on category type
function validateAssetRow(row, categoryType) {
  const errors = [];

  switch (categoryType) {
    case 'Computers':
    case 'Laptop':
    case 'Desktop PC':
      if (!row.name && !row.NAME) errors.push('NAME is required');
      if (row.year || row.YEAR) {
        if (!isNumeric(row.year || row.YEAR)) errors.push('YEAR must be a number');
      }
      if (row.ram || row.RAM) {
        const ramVal = String(row.ram || row.RAM).replace(/[^\d.]/g, '');
        if (!isNumeric(ramVal)) errors.push('RAM must be a number');
      }
      break;

    case 'Network':
    case 'Access Point':
    case 'Network Switch':
      if (!row.ap_name && !row['AP NAME'] && !row.name) errors.push('NAME is required');
      if (row.ip_address || row.IP) {
        if (!validateIP(row.ip_address || row.IP)) errors.push(`Invalid IP: ${row.ip_address || row.IP}`);
      }
      break;

    case 'Mobile Phone':
      if (!row.model && !row.MODEL) errors.push('MODEL is required');
      if (row.start_year || row['START YEAR']) {
        if (!isNumeric(row.start_year || row['START YEAR'])) errors.push('START YEAR must be a number');
      }
      if (row.using_yr || row['USING YR']) {
        if (!isNumeric(row.using_yr || row['USING YR'])) errors.push('USING YR must be a number');
      }
      break;
  }

  // Common Warehouse validations
  if (row.quantity_on_hand || row.quantity || row.QTY) {
    if (!isNumeric(row.quantity_on_hand || row.quantity || row.QTY)) errors.push('Quantity must be a number');
  }
  if (row.min_stock || row.MIN) {
    if (!isNumeric(row.min_stock || row.MIN)) errors.push('Min Stock must be a number');
  }

  return errors;
}

module.exports = {
  validateIP, validateMAC, validateEmail,
  isNumeric, validateYear, sanitizeString, validateAssetRow,
};
