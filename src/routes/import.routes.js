const router = require('express').Router();
const XLSX = require('xlsx');
const db = require('../config/database');
const upload = require('../middleware/upload');
const { validateAssetRow, sanitizeString, validateIP, isNumeric } = require('../utils/validators');
const { logAudit } = require('../utils/helpers');
const { stringify } = require('csv-stringify/sync');
const { authenticate } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

router.use(authenticate);

// ─── STEP 1: Upload Excel, return sheet names & headers ─
// POST /api/import/upload
router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const workbook = XLSX.readFile(req.file.path);
    const sheets = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      
      // Smart Header Row Detection: Find the row in the first 20 rows with the most non-empty string columns
      let headerRowIndex = 0;
      let maxCols = 0;
      for(let i = 0; i < Math.min(20, data.length); i++) {
        const row = data[i] || [];
        const nonNullStrCols = row.filter(cell => typeof cell === 'string' && cell.trim() !== '').length;
        if(nonNullStrCols > maxCols) {
          maxCols = nonNullStrCols;
          headerRowIndex = i;
        }
      }

      const headers = data[headerRowIndex] ? data[headerRowIndex].map(String).map(s => s.trim()).filter(Boolean) : [];
      // Real data rows start after header row
      const dataRows = data.slice(headerRowIndex + 1).filter(r => r && r.length > 0);
      
      const sampleRows = dataRows.slice(0, 3).map(row => {
        const obj = {};
        headers.forEach((h, i) => { obj[h] = row[i] || ''; });
        return obj;
      });

      return { name, headers, headerRowIndex, rowCount: dataRows.length, sampleRows };
    });

    // Create import session — store filepath and headerRowIndex server-side
    const [session] = await db('import_sessions')
      .insert({
        filename: req.file.originalname,
        status: 'Mapping',
        created_by: req.user?.id || null,
        factory_id: req.factoryId,
        column_mapping: JSON.stringify({ 
          _filepath: req.file.path,
          _headerRowIndex: sheets[0].headerRowIndex 
        }),
      })
      .returning('*');

    res.json({
      sessionId: session.id,
      filename: req.file.originalname,
      sheets,
    });
  } catch (err) { next(err); }
});

// ─── STEP 2: Preview mapped data ────────────────────
// POST /api/import/preview
router.post('/preview', async (req, res, next) => {
  try {
    const { sessionId, sheetName, columnMapping, categoryType } = req.body;

    if (!sessionId || !columnMapping) {
      return res.status(400).json({ error: 'sessionId and columnMapping required' });
    }

    // Read filepath and headerRowIndex from server-side session (never from client)
    const session = await factoryScope(db('import_sessions'), req).where({ id: sessionId }).first();
    if (!session) return res.status(404).json({ error: 'Import session not found' });
    const storedMapping = typeof session.column_mapping === 'string' ? JSON.parse(session.column_mapping) : (session.column_mapping || {});
    const filepath = storedMapping._filepath;
    const headerRowIndex = storedMapping._headerRowIndex || 0;
    
    if (!filepath) return res.status(400).json({ error: 'No file associated with this session' });

    const workbook = XLSX.readFile(filepath);
    const sheet = workbook.Sheets[sheetName || workbook.SheetNames[0]];
    const rawData = XLSX.utils.sheet_to_json(sheet, { range: headerRowIndex });

    const validRows = [];
    const failedRows = [];

    rawData.forEach((row, index) => {
      // Map source columns to target fields
      const mapped = {};
      Object.entries(columnMapping).forEach(([sourceCol, targetField]) => {
        if (targetField && row[sourceCol] !== undefined) {
          mapped[targetField] = sanitizeString(row[sourceCol]);
        }
      });

      // Validate
      const errors = validateAssetRow(mapped, categoryType);

      if (errors.length > 0) {
        failedRows.push({ rowNumber: index + 2, data: mapped, errors });
      } else {
        validRows.push({ rowNumber: index + 2, data: mapped });
      }
    });

    // Update session
    if (sessionId) {
      await factoryScope(db('import_sessions'), req).where({ id: sessionId }).update({
        status: 'Previewing',
        column_mapping: JSON.stringify({ ...columnMapping, _filepath: filepath }),
        total_rows: rawData.length,
      });
    }

    res.json({
      sessionId,
      total: rawData.length,
      valid: validRows.length,
      failed: failedRows.length,
      validPreview: validRows.slice(0, 10),
      failedPreview: failedRows.slice(0, 10),
    });
  } catch (err) { next(err); }
});

// ─── STEP 3: Commit import after admin confirms ─────
// POST /api/import/commit
router.post('/commit', async (req, res, next) => {
  try {
    const { sessionId, sheetName, columnMapping, categoryId, categoryType, locationId: overrideLocationId } = req.body;

    // Read filepath and headerRowIndex from server-side session
    const session = await factoryScope(db('import_sessions'), req).where({ id: sessionId }).first();
    if (!session) return res.status(404).json({ error: 'Import session not found' });
    const storedMapping = typeof session.column_mapping === 'string' ? JSON.parse(session.column_mapping) : (session.column_mapping || {});
    const filepath = storedMapping._filepath;
    const headerRowIndex = storedMapping._headerRowIndex || 0;
    
    if (!filepath) return res.status(400).json({ error: 'No file associated with this session' });

    const workbook = XLSX.readFile(filepath);
    const sheet = workbook.Sheets[sheetName || workbook.SheetNames[0]];
    const rawData = XLSX.utils.sheet_to_json(sheet, { range: headerRowIndex });

    let importedCount = 0;
    const failedRowData = [];

    for (let i = 0; i < rawData.length; i++) {
      const row = rawData[i];
      const mapped = {};
      Object.entries(columnMapping).forEach(([sourceCol, targetField]) => {
        if (targetField && row[sourceCol] !== undefined) {
          mapped[targetField] = sanitizeString(row[sourceCol]);
        }
      });

      const errors = validateAssetRow(mapped, categoryType);

      if (errors.length > 0) {
        failedRowData.push({ rowNumber: i + 2, data: row, errors });
        continue;
      }

      try {
        const isPersonnel = categoryType && categoryType.toLowerCase() === 'nhân viên';

        // Resolve user by name
        let assignedUserId = null;
        if (mapped.user || mapped.USER) {
          const userName = mapped.user || mapped.USER;
          const user = await factoryScope(db('users'), req)
            .where('name', 'ilike', `%${userName}%`)
            .whereNull('deleted_at')
            .first();
          assignedUserId = user?.id || null;
        }

        // Resolve department by name
        let departmentId = null;
        let hrDepartment = null;
        if (mapped.department || mapped.DEPT || mapped.dept) {
          const deptName = mapped.department || mapped.DEPT || mapped.dept;
          if (isPersonnel) {
            // For personnel, don't create real departments to avoid polluting the DB
            hrDepartment = deptName;
          } else {
            const dept = await factoryScope(db('departments'), req).where('name', 'ilike', `%${deptName}%`).first();
            if (dept) {
              departmentId = dept.id;
            } else {
              const [newDept] = await db('departments').insert({ name: deptName, factory_id: req.factoryId }).returning('*');
              departmentId = newDept.id;
            }
          }
        }

        // Resolve location by name
        let locationId = overrideLocationId || null;
        if (!locationId && (mapped.location || mapped.LOCATION || mapped.loc)) {
          const locName = mapped.location || mapped.LOCATION || mapped.loc;
          const loc = await factoryScope(db('locations'), req).where('name', 'ilike', `%${locName}%`).first();
          if (loc) {
            locationId = loc.id;
          } else {
            const [newLoc] = await db('locations').insert({ name: locName, factory_id: req.factoryId }).returning('*');
            locationId = newLoc.id;
          }
        }

        // Build JSONB details
        const details = {};
        if (hrDepartment) details.hr_department = hrDepartment;
        const detailFields = ['model', 'MODEL', 'cpu', 'CPU', 'ram', 'RAM', 'serial_number',
          'ip_address', 'IP', 'ssid', 'SSID', 'mac_address', 'MAC',
          'poe_ports', 'imei', 'phone_number', 'nvr', 'channel'];
        detailFields.forEach((f) => {
          const val = mapped[f] || mapped[f.toUpperCase()] || mapped[f.toLowerCase()];
          if (val) details[f.toLowerCase()] = val;
        });

        // Determine status
        const status = (mapped.status || mapped.STATUS || 'Active');
        const statusMap = {
          'active': 'Active', 'đang dùng': 'Active', 'in use': 'Active',
          'storage': 'In Storage', 'kho': 'In Storage',
          'maintenance': 'Maintenance', 'bảo trì': 'Maintenance',
          'scrap': 'Wait Scrap', 'thanh lý': 'Wait Scrap',
          'lost': 'Lost', 'mất': 'Lost',
        };
        const normalizedStatus = statusMap[status.toLowerCase()] || 'Active';

        // Determine start_using_date from year
        let startDate = null;
        const year = mapped.year || mapped.YEAR || mapped['START YEAR'] || mapped.start_year;
        if (year && isNumeric(year)) {
          startDate = `${Math.floor(parseFloat(year))}-01-01`;
        }

        // Build asset name
        const name = mapped.name || mapped.NAME || mapped['AP NAME'] || mapped.ap_name
          || mapped.model || mapped.MODEL || `Imported Asset ${i + 1}`;

        let empStartDate = null;
        if (mapped.employee_start_date) {
          const dt = new Date(mapped.employee_start_date);
          if (!isNaN(dt)) empStartDate = dt.toISOString().split('T')[0];
        }

        const insertPayload = {
          name,
          category_id: categoryId,
          assigned_user_id: isPersonnel ? null : assignedUserId,
          department_id: departmentId,
          location_id: locationId,
          current_status: normalizedStatus,
          start_using_date: startDate,
          details: JSON.stringify(details),
          factory_id: req.factoryId,
          item_type: mapped.item_type || 'asset',
          unit: mapped.unit || 'PCS',
          quantity_on_hand: mapped.quantity_on_hand || mapped.quantity || mapped.QTY || 0,
          min_stock: mapped.min_stock || mapped.MIN || null,
          reorder_point: mapped.reorder_point || null,
        };

        if (isPersonnel) {
          insertPayload.is_personnel = true;
          insertPayload.employee_email = mapped.employee_email || null;
          insertPayload.employee_position = mapped.employee_position || null;
          insertPayload.employee_start_date = empStartDate;
        }

        await db('assets').insert(insertPayload);

        importedCount++;
      } catch (insertErr) {
        failedRowData.push({ rowNumber: i + 2, data: row, errors: [insertErr.message] });
      }
    }

    // Update session
    if (sessionId) {
      await factoryScope(db('import_sessions'), req).where({ id: sessionId }).update({
        status: failedRowData.length > 0 ? 'Committed' : 'Committed',
        imported_rows: importedCount,
        failed_rows: failedRowData.length,
        failed_row_data: JSON.stringify(failedRowData),
        completed_at: new Date(),
      });
    }

    await logAudit({
      userId: req.user?.id,
      action: 'IMPORT',
      entityType: 'import_session',
      entityId: sessionId,
      newValues: { imported: importedCount, failed: failedRowData.length },
    });

    res.json({
      sessionId,
      imported: importedCount,
      failed: failedRowData.length,
      total: rawData.length,
      failedRowsUrl: failedRowData.length > 0 ? `/api/import/failed/${sessionId}` : null,
    });
  } catch (err) { next(err); }
});

// ─── Download Failed Rows as CSV ─────────────────────
// GET /api/import/failed/:sessionId
router.get('/failed/:sessionId', async (req, res, next) => {
  try {
    const session = await factoryScope(db('import_sessions'), req).where({ id: req.params.sessionId }).first();
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const failedData = typeof session.failed_row_data === 'string'
      ? JSON.parse(session.failed_row_data)
      : session.failed_row_data || [];

    if (failedData.length === 0) {
      return res.status(200).json({ message: 'No failed rows' });
    }

    // Generate CSV
    const rows = failedData.map((f) => ({
      row_number: f.rowNumber,
      errors: f.errors.join('; '),
      ...f.data,
    }));

    const csv = stringify(rows, { header: true });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="failed_rows_${req.params.sessionId}.csv"`);
    res.send(csv);
  } catch (err) { next(err); }
});

// GET /api/import/sessions — List import history
router.get('/sessions', async (req, res, next) => {
  try {
    const sessions = await factoryScope(db('import_sessions'), req)
      .select('import_sessions.*', 'users.name as created_by_name')
      .leftJoin('users', 'import_sessions.created_by', 'users.id')
      .orderBy('created_at', 'desc')
      .limit(20);
    res.json(sessions);
  } catch (err) { next(err); }
});

module.exports = router;
