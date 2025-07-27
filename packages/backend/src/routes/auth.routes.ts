import { Router } from 'express';
import { Pool } from 'pg';
import { AuthController } from '../controllers/auth.controller';
import { AuthService } from '../services/auth.service';
import { UserModel } from '../models/user.model';
import { authMiddleware } from '../middleware/mock-auth.middleware';
import { authRateLimit } from '../middleware/rate-limit.middleware';

/**
 * @swagger
 * components:
 *   schemas:
 *     LoginRequest:
 *       type: object
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *           description: User email address
 *         password:
 *           type: string
 *           format: password
 *           description: User password
 *       required:
 *         - email
 *         - password
 *     
 *     LoginResponse:
 *       type: object
 *       properties:
 *         user:
 *           type: object
 *           properties:
 *             id:
 *               type: string
 *               format: uuid
 *             email:
 *               type: string
 *               format: email
 *             role:
 *               type: string
 *               enum: [owner, manager, employee]
 *             tenantId:
 *               type: string
 *               format: uuid
 *         tokens:
 *           type: object
 *           properties:
 *             accessToken:
 *               type: string
 *               description: JWT access token
 *             refreshToken:
 *               type: string
 *               description: JWT refresh token
 *             expiresIn:
 *               type: integer
 *               description: Token expiration time in seconds
 *     
 *     RefreshTokenRequest:
 *       type: object
 *       properties:
 *         refreshToken:
 *           type: string
 *           description: Valid refresh token
 *       required:
 *         - refreshToken
 *     
 *     ChangePasswordRequest:
 *       type: object
 *       properties:
 *         currentPassword:
 *           type: string
 *           format: password
 *           description: Current password
 *         newPassword:
 *           type: string
 *           format: password
 *           description: New password
 *       required:
 *         - currentPassword
 *         - newPassword
 */

const createAuthRoutes = (pool: Pool) => {
  const router = Router();
  // Mock controllers for testing
  const authController = {
    login: (req: any, res: any) => res.json({ message: 'Login endpoint' }),
    refreshToken: (req: any, res: any) => res.json({ message: 'Refresh token endpoint' }),
    logout: (req: any, res: any) => res.json({ message: 'Logout endpoint' }),
    getCurrentUser: (req: any, res: any) => res.json({ message: 'Get current user endpoint' }),
    changePassword: (req: any, res: any) => res.json({ message: 'Change password endpoint' })
  };

  /**
   * @swagger
   * /api/v1/auth/login:
   *   post:
   *     summary: Authenticate user and get access token
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/LoginRequest'
   *     responses:
   *       200:
   *         description: Login successful
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/LoginResponse'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         description: Invalid credentials
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/Error'
   *       429:
   *         $ref: '#/components/responses/TooManyRequests'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.post('/login', authRateLimit, authController.login.bind(authController));

  /**
   * @swagger
   * /api/v1/auth/refresh-token:
   *   post:
   *     summary: Refresh access token using refresh token
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/RefreshTokenRequest'
   *     responses:
   *       200:
   *         description: Token refreshed successfully
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/LoginResponse'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         description: Invalid refresh token
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/Error'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.post('/refresh-token', authController.refreshToken.bind(authController));

  // Protected routes
  router.use(authMiddleware);

  /**
   * @swagger
   * /api/v1/auth/logout:
   *   post:
   *     summary: Logout user and invalidate tokens
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Logout successful
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: Logout successful
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.post('/logout', authController.logout.bind(authController));

  /**
   * @swagger
   * /api/v1/auth/me:
   *   get:
   *     summary: Get current user information
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Current user information
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 id:
   *                   type: string
   *                   format: uuid
   *                 email:
   *                   type: string
   *                   format: email
   *                 role:
   *                   type: string
   *                   enum: [owner, manager, employee]
   *                 tenantId:
   *                   type: string
   *                   format: uuid
   *                 permissions:
   *                   type: array
   *                   items:
   *                     type: string
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.get('/me', authController.getCurrentUser.bind(authController));

  /**
   * @swagger
   * /api/v1/auth/change-password:
   *   post:
   *     summary: Change user password
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/ChangePasswordRequest'
   *     responses:
   *       200:
   *         description: Password changed successfully
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 message:
   *                   type: string
   *                   example: Password changed successfully
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.post('/change-password', authController.changePassword.bind(authController));

  return router;
};

export default createAuthRoutes;