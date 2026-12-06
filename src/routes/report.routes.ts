import { Router } from 'express';
import { reportController } from '../controllers/report.controller.js';
import { requireAuth, requirePasswordUpdated } from '../middleware/auth.middleware.js';
import { validate, validateUuidParam } from '../middleware/validate.middleware.js';
import {
  createReportSchema,
  listReportsQuerySchema,
  updateReportSchema,
  updateReportStatusSchema,
} from '../validators/report.validator.js';

const router = Router();

router.use(requireAuth, requirePasswordUpdated);

router.get('/', validate(listReportsQuerySchema, 'query'), reportController.listReports);
router.get('/:id', validateUuidParam('id'), reportController.getReportById);
router.post('/', validate(createReportSchema), reportController.createReport);
router.put(
  '/:id',
  validateUuidParam('id'),
  validate(updateReportSchema),
  reportController.updateReport
);
router.patch(
  '/:id/status',
  validateUuidParam('id'),
  validate(updateReportStatusSchema),
  reportController.updateReportStatus
);
router.delete('/:id', validateUuidParam('id'), reportController.deleteReport);

export default router;
