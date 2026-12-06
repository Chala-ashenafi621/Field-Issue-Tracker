import { Router } from 'express';
import { activityController } from '../controllers/activity.controller.js';
import { requireAuth, requirePasswordUpdated } from '../middleware/auth.middleware.js';
import { validateUuidParam } from '../middleware/validate.middleware.js';

const router = Router();

router.use(requireAuth, requirePasswordUpdated);

router.get('/', activityController.listActivities);
router.get('/:reportId', validateUuidParam('reportId'), activityController.listReportActivities);

export default router;
