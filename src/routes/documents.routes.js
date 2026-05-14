const router  = require('express').Router();
const db      = require('../config/database');
const path    = require('path');
const fs      = require('fs');
const upload  = require('../middleware/upload');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');

router.use(authenticate);

// GET /api/documents — list all docs (all roles)
router.get('/', async (req, res, next) => {
  try {
    const { category } = req.query;
    let q = factoryScope(db('documents'), req, 'documents')
      .select('documents.*', 'users.name as uploaded_by_name')
      .leftJoin('users', 'documents.uploaded_by', 'users.id')
      .where('documents.is_active', true)
      .orderBy('documents.created_at', 'desc');
    if (category) q = q.where('documents.category', category);
    res.json(await q);
  } catch (err) { next(err); }
});

// POST /api/documents — upload (Admin+)
router.post('/', authorize('SuperAdmin','Admin'), upload.single('file'), async (req, res, next) => {
  try {
    const { title, description, category } = req.body;
    if (!title) return res.status(400).json({ error: 'Title is required' });

    let file_url = null, file_name = null, file_size = null, mime_type = null;
    if (req.file) {
      file_url  = `/uploads/${req.file.filename}`;
      file_name = req.file.originalname;
      file_size = req.file.size;
      mime_type = req.file.mimetype;
    }

    const [doc] = await db('documents').insert({
      title, description,
      category:    category || 'General',
      file_url, file_name, file_size, mime_type,
      uploaded_by: req.user.id,
      factory_id:  req.factoryId,
    }).returning('*');

    await logAudit({ req, action: 'CREATE', entityType: 'document', entityId: doc.id, newValues: doc });
    res.status(201).json(doc);
  } catch (err) { next(err); }
});

// GET /api/documents/template — download import Excel template
router.get('/template', async (req, res, next) => {
  try {
    const XLSX = require('xlsx');
    const wb   = XLSX.utils.book_new();

    // ── Asset Import Template ──────────────────────────────────────────────
    const assetHeaders = [
      ['name','category','status','user','department','location',
       'serial_number','model','cpu','ram','ip_address','mac_address',
       'purchase_date','warranty_expiry','start_year','notes'],
    ];
    const assetSample = [
      ['Dell Latitude 5520','Laptop','Active','Nguyen Van A','IT Department','Building A Floor 2',
       'SN-ABC123456','Dell Latitude 5520','Intel i5-11th','16GB','192.168.1.100','AA:BB:CC:DD:EE:FF',
       '2023-01-15','2026-01-15','2023','Company laptop'],
      ['HP EliteDesk 800','Desktop','Active','Tran Thi B','Finance','Building B Floor 1',
       'SN-DEF789012','HP EliteDesk 800 G6','Intel i7-10th','32GB','192.168.1.101','','','','2022',''],
    ];
    const assetWs = XLSX.utils.aoa_to_sheet([...assetHeaders, ...assetSample]);
    // Style header row width
    assetWs['!cols'] = assetHeaders[0].map(() => ({ wch: 20 }));
    XLSX.utils.book_append_sheet(wb, assetWs, 'Assets');

    // ── Stock / Consumables Template ───────────────────────────────────────
    const stockHeaders = [['item_name','sku','quantity','unit','location','category','min_stock','notes']];
    const stockSample  = [
      ['Printer Toner HP','HP-TN-045',10,'pcs','IT Storage','Consumables',2,''],
      ['Cat6 Cable 20m','CAT6-20M',50,'pcs','IT Storage','Cables',10,'Network cable'],
    ];
    const stockWs = XLSX.utils.aoa_to_sheet([...stockHeaders, ...stockSample]);
    stockWs['!cols'] = stockHeaders[0].map(() => ({ wch: 18 }));
    XLSX.utils.book_append_sheet(wb, stockWs, 'Stock');

    // ── Info Sheet ─────────────────────────────────────────────────────────
    const infoData = [
      ['MASCOT WORKWEAR — The Kinetic Vault Import Template'],
      [''],
      ['Sheet "Assets" — Import tài sản IT:'],
      ['  name*         ', 'Tên thiết bị (bắt buộc)'],
      ['  category*     ', 'Danh mục: Laptop, Desktop, Printer, Server, Network, Phone...'],
      ['  status        ', 'Active | In Storage | Maintenance | Wait Scrap | Lost'],
      ['  user          ', 'Tên người đang sử dụng (khớp với Users trong hệ thống)'],
      ['  department    ', 'Phòng ban (tự tạo nếu chưa có)'],
      ['  location      ', 'Vị trí (tự tạo nếu chưa có)'],
      ['  serial_number ', 'Số serial'],
      ['  model         ', 'Model thiết bị'],
      ['  cpu           ', 'CPU (dành cho máy tính)'],
      ['  ram           ', 'RAM (VD: 16GB)'],
      ['  ip_address    ', 'Địa chỉ IP'],
      ['  mac_address   ', 'Địa chỉ MAC'],
      ['  purchase_date ', 'Ngày mua (YYYY-MM-DD)'],
      ['  warranty_expiry','Hết hạn bảo hành (YYYY-MM-DD)'],
      ['  start_year    ', 'Năm bắt đầu dùng (VD: 2023)'],
      ['  notes         ', 'Ghi chú'],
      [''],
      ['Sheet "Stock" — Import vật tư tiêu hao:'],
      ['  item_name*    ', 'Tên vật tư (bắt buộc)'],
      ['  sku           ', 'Mã SKU'],
      ['  quantity*     ', 'Số lượng'],
      ['  unit          ', 'Đơn vị (pcs, m, kg...)'],
      ['  location      ', 'Vị trí lưu kho'],
      ['  category      ', 'Danh mục'],
      ['  min_stock     ', 'Tồn kho tối thiểu cảnh báo'],
    ];
    const infoWs = XLSX.utils.aoa_to_sheet(infoData);
    infoWs['!cols'] = [{ wch: 20 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(wb, infoWs, 'Instructions (Hướng dẫn)');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="KineticVault_Import_Template.xlsx"');
    res.send(buf);
  } catch (err) { next(err); }
});

// PUT /api/documents/:id — update metadata
router.put('/:id', authorize('SuperAdmin','Admin'), async (req, res, next) => {
  try {
    const { title, description, category, is_active } = req.body;
    const updates = {};
    if (title       !== undefined) updates.title       = title;
    if (description !== undefined) updates.description = description;
    if (category    !== undefined) updates.category    = category;
    if (is_active   !== undefined) updates.is_active   = is_active;
    updates.updated_at = new Date();
    const old = await factoryScope(db('documents'), req, 'documents').where({ id: req.params.id }).first();
    if (!old) return res.status(404).json({ error: 'Document not found' });

    const [doc] = await factoryScope(db('documents'), req, 'documents')
      .where({ id: req.params.id })
      .update(updates)
      .returning('*');
    await logAudit({ req, action: 'UPDATE', entityType: 'document', entityId: req.params.id, oldValues: old, newValues: doc });
    res.json(doc);
  } catch (err) { next(err); }
});

// DELETE /api/documents/:id
router.delete('/:id', authorize('SuperAdmin','Admin'), async (req, res, next) => {
  try {
    const old = await factoryScope(db('documents'), req, 'documents').where({ id: req.params.id }).first();
    if (!old) return res.status(404).json({ error: 'Document not found' });

    const [doc] = await factoryScope(db('documents'), req, 'documents')
      .where({ id: req.params.id })
      .update({ is_active: false, updated_at: new Date() })
      .returning('*');
    await logAudit({ req, action: 'DELETE', entityType: 'document', entityId: req.params.id, oldValues: old, newValues: doc });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// POST /api/documents/:id/download — increment counter + redirect
router.post('/:id/download', async (req, res, next) => {
  try {
    const doc = await factoryScope(db('documents'), req, 'documents').where({ id: req.params.id }).first();
    if (!doc) return res.status(404).json({ error: 'Not found' });
    await factoryScope(db('documents'), req, 'documents').where({ id: req.params.id }).increment('download_count', 1);
    await logAudit({
      req,
      action: 'DOWNLOAD',
      entityType: 'document',
      entityId: req.params.id,
      newValues: { file_name: doc.file_name, download_count: Number(doc.download_count || 0) + 1 },
    });
    res.json({ url: doc.file_url, file_name: doc.file_name });
  } catch (err) { next(err); }
});

module.exports = router;
