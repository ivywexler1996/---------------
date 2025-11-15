import { Router } from 'express';
import { listRuntimeAssets } from '../services/assetService';

const router = Router();

router.get('/', (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const assets = listRuntimeAssets({ includeInactive }).map(asset => {
    const { override, ...rest } = asset;
    return rest;
  });
  res.json({ assets });
});

export const assetsRouter = router;
