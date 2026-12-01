import { Router } from 'express';
import { dashboardController } from '../controllers/dashboard.controller.js';
import { requireAuth, requirePasswordUpdated } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(requireAuth, requirePasswordUpdated);

router.get('/worker', requireRoles('FIELD_WORKER', 'ADMIN'), dashboardController.getWorkerDashboard);
router.get(
  '/coordinator',
  requireRoles('COORDINATOR', 'ADMIN'),
  dashboardController.getCoordinatorDashboard
);
router.get('/admin', requireRoles('ADMIN'), dashboardController.getAdminDashboard);

export default router;
