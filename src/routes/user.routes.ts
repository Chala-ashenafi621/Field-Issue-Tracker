import { Router } from 'express';
import { userController } from '../controllers/user.controller.js';
import { requireAuth, requirePasswordUpdated } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { validate, validateObjectIdParam } from '../middleware/validate.middleware.js';
import {
  assignCoordinatorSchema,
  createUserSchema,
  listUsersQuerySchema,
  updateUserRoleSchema,
  updateUserSchema,
  updateUserStatusSchema,
} from '../validators/user.validator.js';

const router = Router();

router.use(requireAuth, requirePasswordUpdated);

router.get('/assignees', requireRoles('COORDINATOR', 'ADMIN'), userController.listAssignees);

router.get(
  '/',
  requireRoles('COORDINATOR', 'ADMIN'),
  validate(listUsersQuerySchema, 'query'),
  userController.listUsers
);
router.get(
  '/:id',
  requireRoles('COORDINATOR', 'ADMIN'),
  validateObjectIdParam('id'),
  userController.getUserById
);
router.post('/', requireRoles('ADMIN'), validate(createUserSchema), userController.createUser);
router.patch(
  '/:id',
  requireRoles('ADMIN'),
  validateObjectIdParam('id'),
  validate(updateUserSchema),
  userController.updateUser
);
router.patch(
  '/:id/status',
  requireRoles('COORDINATOR', 'ADMIN'),
  validateObjectIdParam('id'),
  validate(updateUserStatusSchema),
  userController.updateUserStatus
);
router.patch(
  '/:id/coordinator',
  requireRoles('ADMIN'),
  validateObjectIdParam('id'),
  validate(assignCoordinatorSchema),
  userController.assignCoordinator
);
router.patch(
  '/:id/role',
  requireRoles('ADMIN'),
  validateObjectIdParam('id'),
  validate(updateUserRoleSchema),
  userController.updateUserRole
);

export default router;
