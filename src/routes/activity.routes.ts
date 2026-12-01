import { Router } from 'express';
import { activityController } from '../controllers/activity.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateObjectIdParam } from '../middleware/validate.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', activityController.listActivities);
router.get('/:reportId', validateObjectIdParam('reportId'), activityController.listReportActivities);

export default router;
