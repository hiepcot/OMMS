const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const service = require('../services/employee-requests.service');

router.use(authenticate);

router.get('/lookup', async (req, res, next) => {
  try {
    res.json(await service.lookup(req));
  } catch (err) {
    next(err);
  }
});

router.get('/assets-by-email', async (req, res, next) => {
  try {
    res.json(await service.getAssetsByEmail(req));
  } catch (err) {
    next(err);
  }
});

router.get('/assignable-assets', async (req, res, next) => {
  try {
    res.json(await service.getAssignableAssets(req));
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    res.json(await service.list(req));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const result = await service.create(req);
    res.status(result.statusCode || 200).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    res.json(await service.update(req));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    res.json(await service.remove(req));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
