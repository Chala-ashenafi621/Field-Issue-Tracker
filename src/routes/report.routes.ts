import { Router } from 'express';
import { reportController } from '../controllers/report.controller.js';
import { requireAuth, requirePasswordUpdated } from '../middleware/auth.middleware.js';
import { validate, validateObjectIdParam } from '../middleware/validate.middleware.js';
import {
  createReportSchema,
  listReportsQuerySchema,
  updateReportSchema,
  updateReportStatusSchema,
} from '../validators/report.validator.js';

const router = Router();

router.use(requireAuth, requirePasswordUpdated);

router.get('/', validate(listReportsQuerySchema, 'query'), reportController.listReports);
router.get('/:id', validateObjectIdParam('id'), reportController.getReportById);
router.post('/', validate(createReportSchema), reportController.createReport);
router.put(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateReportSchema),
  reportController.updateReport
);
router.patch(
  '/:id/status',
  validateObjectIdParam('id'),
  validate(updateReportStatusSchema),
  reportController.updateReportStatus
);
router.delete('/:id', validateObjectIdParam('id'), reportController.deleteReport);

export default router;
