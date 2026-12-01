import { Router } from 'express';
import { syncController } from '../controllers/sync.controller.js';
import { requireAuth, requirePasswordUpdated } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { listSyncLogsQuerySchema, syncReportsBatchSchema } from '../validators/sync.validator.js';

const router = Router();

router.use(requireAuth, requirePasswordUpdated);

router.post('/reports', validate(syncReportsBatchSchema), syncController.syncReports);
router.get('/status', syncController.getSyncStatus);
router.get('/logs', validate(listSyncLogsQuerySchema, 'query'), syncController.getSyncLogs);

export default router;
