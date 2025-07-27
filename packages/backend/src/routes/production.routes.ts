import { Router } from 'express';
import { Pool } from 'pg';
import { ProductionController } from '../controllers/production.controller';
import { ProductionService } from '../services/production.service';
import { ProductionModel } from '../models/production.model';
import { authMiddleware } from '../middleware/auth.middleware';
import { creationRateLimit, searchRateLimit } from '../middleware/rate-limit.middleware';

/**
 * @swagger
 * components:
 *   schemas:
 *     ProductionSchedule:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           format: uuid
 *           description: Schedule ID
 *         tenantId:
 *           type: string
 *           format: uuid
 *           description: Tenant ID
 *         recipeId:
 *           type: string
 *           format: uuid
 *           description: Recipe ID
 *         orderId:
 *           type: string
 *           format: uuid
 *           description: Related order ID
 *         quantity:
 *           type: integer
 *           description: Quantity to produce
 *         scheduledDate:
 *           type: string
 *           format: date-time
 *           description: Scheduled production date
 *         status:
 *           type: string
 *           enum: [scheduled, in_progress, completed, cancelled]
 *           description: Production status
 *         priority:
 *           type: string
 *           enum: [low, medium, high, urgent]
 *           description: Production priority
 *         estimatedDuration:
 *           type: integer
 *           description: Estimated duration in minutes
 *         actualDuration:
 *           type: integer
 *           description: Actual duration in minutes
 *         notes:
 *           type: string
 *           description: Production notes
 *         createdAt:
 *           type: string
 *           format: date-time
 *           description: Creation timestamp
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           description: Last update timestamp
 *       required:
 *         - recipeId
 *         - quantity
 *         - scheduledDate
 *         - status
 *         - priority
 *     
 *     ProductionCapacity:
 *       type: object
 *       properties:
 *         date:
 *           type: string
 *           format: date
 *         totalCapacity:
 *           type: integer
 *           description: Total production capacity in minutes
 *         usedCapacity:
 *           type: integer
 *           description: Used production capacity in minutes
 *         availableCapacity:
 *           type: integer
 *           description: Available production capacity in minutes
 *         utilizationRate:
 *           type: number
 *           format: decimal
 *           description: Capacity utilization rate as percentage
 */

const createProductionRoutes = (pool: Pool) => {
  const router = Router();
  const productionModel = new ProductionModel(pool);
  const productionService = new ProductionService(productionModel);
  const productionController = new ProductionController(productionService);

  // Apply authentication middleware to all routes
  router.use(authMiddleware);

  /**
   * @swagger
   * /api/v1/production/schedules:
   *   get:
   *     summary: Get production schedules
   *     tags: [Production]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - $ref: '#/components/parameters/Page'
   *       - $ref: '#/components/parameters/Limit'
   *       - name: status
   *         in: query
   *         schema:
   *           type: string
   *           enum: [scheduled, in_progress, completed, cancelled]
   *         description: Filter by production status
   *       - name: priority
   *         in: query
   *         schema:
   *           type: string
   *           enum: [low, medium, high, urgent]
   *         description: Filter by priority
   *       - name: startDate
   *         in: query
   *         schema:
   *           type: string
   *           format: date
   *         description: Start date for filtering
   *       - name: endDate
   *         in: query
   *         schema:
   *           type: string
   *           format: date
   *         description: End date for filtering
   *     responses:
   *       200:
   *         description: List of production schedules
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data:
   *                   type: array
   *                   items:
   *                     $ref: '#/components/schemas/ProductionSchedule'
   *                 meta:
   *                   $ref: '#/components/schemas/PaginationMeta'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       429:
   *         $ref: '#/components/responses/TooManyRequests'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.get('/schedules', searchRateLimit, productionController.getSchedules.bind(productionController));

  /**
   * @swagger
   * /api/v1/production/schedules:
   *   post:
   *     summary: Create a new production schedule
   *     tags: [Production]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               recipeId:
   *                 type: string
   *                 format: uuid
   *               orderId:
   *                 type: string
   *                 format: uuid
   *               quantity:
   *                 type: integer
   *               scheduledDate:
   *                 type: string
   *                 format: date-time
   *               priority:
   *                 type: string
   *                 enum: [low, medium, high, urgent]
   *               notes:
   *                 type: string
   *             required:
   *               - recipeId
   *               - quantity
   *               - scheduledDate
   *               - priority
   *     responses:
   *       201:
   *         description: Production schedule created successfully
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ProductionSchedule'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       429:
   *         $ref: '#/components/responses/TooManyRequests'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.post('/schedules', creationRateLimit, productionController.createSchedule.bind(productionController));

  /**
   * @swagger
   * /api/v1/production/schedules/{id}:
   *   get:
   *     summary: Get a specific production schedule
   *     tags: [Production]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: id
   *         in: path
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: Schedule ID
   *     responses:
   *       200:
   *         description: Production schedule details
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ProductionSchedule'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.get('/schedules/:id', productionController.getScheduleById.bind(productionController));

  /**
   * @swagger
   * /api/v1/production/schedules/{id}:
   *   put:
   *     summary: Update a production schedule
   *     tags: [Production]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: id
   *         in: path
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: Schedule ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               quantity:
   *                 type: integer
   *               scheduledDate:
   *                 type: string
   *                 format: date-time
   *               status:
   *                 type: string
   *                 enum: [scheduled, in_progress, completed, cancelled]
   *               priority:
   *                 type: string
   *                 enum: [low, medium, high, urgent]
   *               actualDuration:
   *                 type: integer
   *               notes:
   *                 type: string
   *     responses:
   *       200:
   *         description: Production schedule updated successfully
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ProductionSchedule'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.put('/schedules/:id', productionController.updateSchedule.bind(productionController));

  /**
   * @swagger
   * /api/v1/production/schedules/{id}:
   *   delete:
   *     summary: Delete a production schedule
   *     tags: [Production]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: id
   *         in: path
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: Schedule ID
   *     responses:
   *       204:
   *         description: Production schedule deleted successfully
   *       404:
   *         $ref: '#/components/responses/NotFound'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.delete('/schedules/:id', productionController.deleteSchedule.bind(productionController));

  /**
   * @swagger
   * /api/v1/production/capacity:
   *   get:
   *     summary: Get production capacity information
   *     tags: [Production]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: startDate
   *         in: query
   *         required: true
   *         schema:
   *           type: string
   *           format: date
   *         description: Start date for capacity check
   *       - name: endDate
   *         in: query
   *         required: true
   *         schema:
   *           type: string
   *           format: date
   *         description: End date for capacity check
   *     responses:
   *       200:
   *         description: Production capacity information
   *         content:
   *           application/json:
   *             schema:
   *               type: array
   *               items:
   *                 $ref: '#/components/schemas/ProductionCapacity'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.get('/capacity', productionController.getCapacity.bind(productionController));

  /**
   * @swagger
   * /api/v1/production/optimize:
   *   post:
   *     summary: Optimize production schedule
   *     tags: [Production]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               startDate:
   *                 type: string
   *                 format: date
   *               endDate:
   *                 type: string
   *                 format: date
   *               constraints:
   *                 type: object
   *                 properties:
   *                   maxDailyHours:
   *                     type: integer
   *                   prioritizeUrgent:
   *                     type: boolean
   *             required:
   *               - startDate
   *               - endDate
   *     responses:
   *       200:
   *         description: Optimized production schedule
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 optimizedSchedules:
   *                   type: array
   *                   items:
   *                     $ref: '#/components/schemas/ProductionSchedule'
   *                 conflicts:
   *                   type: array
   *                   items:
   *                     type: object
   *                     properties:
   *                       scheduleId:
   *                         type: string
   *                         format: uuid
   *                       reason:
   *                         type: string
   *                       suggestions:
   *                         type: array
   *                         items:
   *                           type: string
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.post('/optimize', productionController.optimizeSchedule.bind(productionController));

  return router;
};

export default createProductionRoutes;