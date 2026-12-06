import { Router } from 'express';
import { notificationController } from '../controllers/notification.controller.js';
import { requireAuth, requirePasswordUpdated } from '../middleware/auth.middleware.js';
import { validateUuidParam } from '../middleware/validate.middleware.js';

const router = Router();

router.use(requireAuth, requirePasswordUpdated);

router.get('/', notificationController.listNotifications);
router.patch('/read-all', notificationController.markAllRead);
router.patch('/:id/read', validateUuidParam('id'), notificationController.markRead);

export default router;
