/**
 * Budget Forecasting Routes — The Kinetic Vault
 * Intelligent Asset Replacement Scoring Engine
 *
 * Score = (AgeScore × 0.4) + (RepairScore × 0.4) + (CriticalityScore × 0.2)
 */
const router = require('express').Router();
const db     = require('../config/database');
const { authenticate, authorize }  = require('../middleware/auth');
const { factoryScope }             = require('../middleware/factory');
const { logAudit }                 = require('../utils/helpers');

router.use(authenticate);
router.use(authorize('SuperAdmin', 'Admin', 'SuperUser'));

// ─── Scoring helpers ─────────────────────────────────────────────────────────
function calcAgeScore(purchaseDate, usefulLifeYears = 5) {
  if (!purchaseDate) return 0;
  const ageYears = (Date.now() - new Date(purchaseDate)) / (1000 * 60 * 60 * 24 * 365.25);
  return Math.min(1, ageYears / usefulLifeYears);
}

function calcRepairScore(repairCount, threshold = 3) {
  return Math.min(1, repairCount / threshold);
}

function calcCriticalityScore(priority) {
  const map = { High: 1, Critical: 1, Medium: 0.6, Low: 0.3 };
  return map[priority] ?? 0.6;
}

function calcScore(ageScore, repairScore, critScore) {
  return (ageScore * 0.4) + (repairScore * 0.4) + (critScore * 0.2);
}

function buildReason(ageScore, repairCount, repairScore, asset) {
  const reasons = [];
  const usefulLife = asset.useful_life_years || 5;
  const ageYears   = asset.purchase_date
    ? (Date.now() - new Date(asset.purchase_date)) / (1000 * 60 * 60 * 24 * 365.25)
    : null;

  if (ageScore >= 1 && ageYears)
    reasons.push(`Quá tuổi vận hành ${(ageYears - usefulLife).toFixed(1)} năm`);
  else if (ageScore >= 0.8 && ageYears)
    reasons.push(`${ageYears.toFixed(1)} năm tuổi (${Math.round(ageScore * 100)}% vòng đời)`);

  if (repairCount >= 5)       reasons.push(`Sửa chữa ${repairCount} lần/12 tháng`);
  else if (repairCount >= 3)  reasons.push(`Sửa chữa thường xuyên (${repairCount} lần/12 tháng)`);

  if (asset.current_status === 'Maintenance')  reasons.push('Đang trong bảo trì');
  if (asset.priority === 'High' || asset.priority === 'Critical') reasons.push('Thiết bị quan trọng');

  return reasons.join(' · ') || 'Tổng hợp nhiều yếu tố';
}

// ─── GET /api/budget/analyze ──────────────────────────────────────────────────
// Returns all assets with their replacement scores + stats
router.get('/analyze', async (req, res, next) => {
  try {
    const threshold = parseFloat(req.query.threshold) || 0.5; // default: show >= 50%

    // 1) All non-deleted assets with purchase info
    const assets = await factoryScope(db('assets'), req, 'assets')
      .select(
        'assets.*',
        'departments.name as department_name',
        'asset_categories.name as category_name',
        'users.name as assigned_user_name',
        'factories.name as factory_name',
      )
      .leftJoin('departments',     'assets.department_id',  'departments.id')
      .leftJoin('asset_categories','assets.category_id',    'asset_categories.id')
      .leftJoin('users',           'assets.assigned_user_id','users.id')
      .leftJoin('factories',       'assets.factory_id',     'factories.id')
      .whereNull('assets.deleted_at')
      .whereNot('assets.current_status', 'Decommissioned');

    // 2) Repair counts per asset (last 12 months) from asset_transactions
    const since12m = new Date(); since12m.setFullYear(since12m.getFullYear() - 1);
    const repairs = await factoryScope(db('asset_transactions'), req, 'asset_transactions')
      .select('asset_id', db.raw('COUNT(*) as repair_count'))
      .where('created_at', '>=', since12m)
      .where(b => b
        .where('transaction_type', 'like', '%repair%')
        .orWhere('transaction_type', 'like', '%maintenance%')
        .orWhere('condition', 'Damaged')
      )
      .groupBy('asset_id');

    const repairMap = {};
    repairs.forEach(r => { repairMap[r.asset_id] = parseInt(r.repair_count); });

    // 3) Score each asset
    const scored = assets.map(a => {
      const repairCount   = repairMap[a.id] || 0;
      const ageScore      = calcAgeScore(a.purchase_date, a.useful_life_years || 5);
      const repairScore   = calcRepairScore(repairCount);
      const critScore     = calcCriticalityScore(a.priority || 'Medium');
      const score         = calcScore(ageScore, repairScore, critScore);

      return {
        ...a,
        replacement_score:   parseFloat(score.toFixed(4)),
        age_score:           parseFloat(ageScore.toFixed(4)),
        repair_score:        parseFloat(repairScore.toFixed(4)),
        criticality_score:   parseFloat(critScore.toFixed(4)),
        repair_count_12m:    repairCount,
        replacement_reason:  buildReason(ageScore, repairCount, repairScore, a),
        estimated_cost:      a.replacement_cost_estimate || a.purchase_cost || 0,
      };
    });

    // Sort by score desc, filter above threshold
    const candidates = scored
      .filter(a => a.replacement_score >= threshold)
      .sort((a, b) => b.replacement_score - a.replacement_score);

    // Stats
    const critical  = candidates.filter(a => a.replacement_score >= 0.9);
    const urgent    = candidates.filter(a => a.replacement_score >= 0.7);
    const totalBudget = candidates.reduce((s, a) => s + parseFloat(a.estimated_cost || 0), 0);

    // Budget by dept
    const byDept = {};
    candidates.forEach(a => {
      const d = a.department_name || 'Không xác định';
      if (!byDept[d]) byDept[d] = { department: d, count: 0, budget: 0 };
      byDept[d].count++;
      byDept[d].budget += parseFloat(a.estimated_cost || 0);
    });

    // Budget by factory
    const byFactory = {};
    candidates.forEach(a => {
      const f = a.factory_name || 'Không xác định';
      if (!byFactory[f]) byFactory[f] = { factory: f, count: 0, budget: 0 };
      byFactory[f].count++;
      byFactory[f].budget += parseFloat(a.estimated_cost || 0);
    });

    res.json({
      candidates,
      stats: {
        total: candidates.length,
        critical: critical.length,
        urgent: urgent.length,
        totalBudget,
        fiscalYear: new Date().getFullYear() + 1,
      },
      byDept:    Object.values(byDept).sort((a, b) => b.budget - a.budget),
      byFactory: Object.values(byFactory).sort((a, b) => b.budget - a.budget),
    });
  } catch (err) { next(err); }
});

// ─── POST /api/budget/generate ────────────────────────────────────────────────
// Save a budget forecast scenario to DB
router.post('/generate', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { fiscal_year, items, notes } = req.body;
    if (!items?.length) return res.status(400).json({ error: 'No items to save' });

    const totalBudget = items.reduce((s, i) => s + parseFloat(i.estimated_cost || 0), 0);

    const { forecast, rows } = await db.transaction(async trx => {
      const [createdForecast] = await trx('budget_forecasts').insert({
        fiscal_year:            fiscal_year || new Date().getFullYear() + 1,
        factory_id:             req.factoryId || null,
        total_estimated_budget: totalBudget,
        item_count:             items.length,
        status:                 'draft',
        notes,
        created_by: req.user.id,
      }).returning('*');

      const budgetRows = items.map(i => ({
        budget_id:           createdForecast.id,
        asset_id:            i.id || i.asset_id,
        replacement_reason:  i.replacement_reason,
        estimated_cost:      parseFloat(i.estimated_cost || 0),
        replacement_score:   parseFloat(i.replacement_score || 0),
        priority:            i.priority || 'medium',
        age_score:           parseFloat(i.age_score || 0),
        repair_score:        parseFloat(i.repair_score || 0),
        criticality_score:   parseFloat(i.criticality_score || 0),
        repair_count_12m:    i.repair_count_12m || 0,
      }));
      await trx('budget_items').insert(budgetRows);

      await logAudit({
        db: trx,
        userId: req.user.id, action: 'CREATE', entityType: 'budget_forecast',
        entityId: createdForecast.id,
        newValues: { fiscal_year: createdForecast.fiscal_year, total: totalBudget, items: items.length },
        ip: req.ip,
      });

      return { forecast: createdForecast, rows: budgetRows };
    });

    res.status(201).json({ forecast, itemCount: rows.length });
  } catch (err) { next(err); }
});

// ─── GET /api/budget/forecasts ────────────────────────────────────────────────
router.get('/forecasts', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('budget_forecasts'), req, 'budget_forecasts')
      .select('budget_forecasts.*', 'users.name as created_by_name')
      .leftJoin('users', 'budget_forecasts.created_by', 'users.id')
      .orderBy('budget_forecasts.fiscal_year', 'desc')
      .orderBy('budget_forecasts.created_at', 'desc');
    res.json(rows);
  } catch (err) { next(err); }
});

// ─── PUT /api/budget/items/:id — Inline edit estimated cost ──────────────────
router.put('/items/:id', async (req, res, next) => {
  try {
    const { estimated_cost, notes } = req.body;
    const updates = { };
    if (estimated_cost !== undefined) updates.estimated_cost = parseFloat(estimated_cost);
    if (notes !== undefined)          updates.notes = notes;

    const old = await factoryScope(
      db('budget_items').join('budget_forecasts', 'budget_items.budget_id', 'budget_forecasts.id'),
      req,
      'budget_forecasts',
    )
      .where('budget_items.id', req.params.id)
      .select('budget_items.*')
      .first();
    if (!old) return res.status(404).json({ error: 'Budget item not found' });

    const [updated] = await db('budget_items')
      .where({ id: req.params.id })
      .whereIn('budget_id', factoryScope(db('budget_forecasts'), req, 'budget_forecasts').select('id'))
      .update(updates)
      .returning('*');

    await logAudit({
      userId: req.user.id, action: 'UPDATE', entityType: 'budget_item',
      entityId: req.params.id,
      oldValues: { estimated_cost: old?.estimated_cost },
      newValues: { estimated_cost: updated?.estimated_cost },
      ip: req.ip,
    });
    res.json(updated);
  } catch (err) { next(err); }
});

// ─── PUT /api/budget/forecasts/:id/status ────────────────────────────────────
router.put('/forecasts/:id/status', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { status } = req.body; // draft | approved | rejected
    const old = await factoryScope(db('budget_forecasts'), req, 'budget_forecasts')
      .where({ id: req.params.id })
      .first();
    if (!old) return res.status(404).json({ error: 'Budget forecast not found' });

    const [updated] = await factoryScope(db('budget_forecasts'), req, 'budget_forecasts').where({ id: req.params.id })
      .update({ status, updated_at: new Date() }).returning('*');

    await logAudit({
      userId: req.user.id, action: 'UPDATE', entityType: 'budget_forecast',
      entityId: req.params.id, oldValues: { status: old.status }, newValues: { status }, ip: req.ip,
    });
    res.json(updated);
  } catch (err) { next(err); }
});

// ─── PATCH /api/budget/assets/:id — Update asset replacement fields ───────────
router.patch('/assets/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { replacement_cost_estimate, maintenance_threshold_pct, useful_life_years, priority } = req.body;
    const updates = {};
    if (replacement_cost_estimate !== undefined) updates.replacement_cost_estimate = replacement_cost_estimate;
    if (maintenance_threshold_pct  !== undefined) updates.maintenance_threshold_pct  = maintenance_threshold_pct;
    if (useful_life_years          !== undefined) updates.useful_life_years          = useful_life_years;
    if (priority                   !== undefined) updates.priority                   = priority;

    const old = await factoryScope(db('assets'), req, 'assets')
      .where({ id: req.params.id })
      .whereNull('deleted_at')
      .first();
    if (!old) return res.status(404).json({ error: 'Asset not found' });

    const [updated] = await factoryScope(db('assets'), req, 'assets')
      .where({ id: req.params.id })
      .update({ ...updates, updated_at: new Date() })
      .returning('*');
    await logAudit({ userId: req.user.id, action: 'UPDATE', entityType: 'asset', entityId: req.params.id, oldValues: old, newValues: updated, ip: req.ip });
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
