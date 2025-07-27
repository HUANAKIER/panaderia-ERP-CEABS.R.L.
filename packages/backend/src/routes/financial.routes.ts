import { Router } from 'express';
import { Pool } from 'pg';
import { FinancialController } from '../controllers/financial.controller';
import { FinancialService } from '../services/financial.service';
import { FinancialModel } from '../models/financial.model';
import { authMiddleware } from '../middleware/auth.middleware';
import { creationRateLimit, searchRateLimit } from '../middleware/rate-limit.middleware';

/**
 * @swagger
 * components:
 *   schemas:
 *     FinancialTransaction:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           format: uuid
 *           description: Transaction ID
 *         tenantId:
 *           type: string
 *           format: uuid
 *           description: Tenant ID
 *         type:
 *           type: string
 *           enum: [revenue, expense, refund, adjustment]
 *           description: Transaction type
 *         category:
 *           type: string
 *           description: Transaction category
 *         amount:
 *           type: number
 *           format: decimal
 *           description: Transaction amount
 *         description:
 *           type: string
 *           description: Transaction description
 *         orderId:
 *           type: string
 *           format: uuid
 *           description: Related order ID (if applicable)
 *         date:
 *           type: string
 *           format: date-time
 *           description: Transaction date
 *         createdAt:
 *           type: string
 *           format: date-time
 *           description: Creation timestamp
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           description: Last update timestamp
 *       required:
 *         - type
 *         - category
 *         - amount
 *         - description
 *         - date
 *     
 *     FinancialReport:
 *       type: object
 *       properties:
 *         period:
 *           type: object
 *           properties:
 *             start:
 *               type: string
 *               format: date
 *             end:
 *               type: string
 *               format: date
 *         revenue:
 *           type: object
 *           properties:
 *             total:
 *               type: number
 *               format: decimal
 *             byCategory:
 *               type: object
 *               additionalProperties:
 *                 type: number
 *                 format: decimal
 *         expenses:
 *           type: object
 *           properties:
 *             total:
 *               type: number
 *               format: decimal
 *             byCategory:
 *               type: object
 *               additionalProperties:
 *                 type: number
 *                 format: decimal
 *         profit:
 *           type: number
 *           format: decimal
 *         profitMargin:
 *           type: number
 *           format: decimal
 *           description: Profit margin as percentage
 */

const createFinancialRoutes = (pool: Pool) => {
  const router = Router();
  const financialModel = new FinancialModel(pool);
  const financialService = new FinancialService(financialModel);
  const financialController = new FinancialController(financialService);

  // Apply authentication middleware to all routes
  router.use(authMiddleware);

  /**
   * @swagger
   * /api/v1/financial/transactions:
   *   get:
   *     summary: Get financial transactions
   *     tags: [Financial]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - $ref: '#/components/parameters/Page'
   *       - $ref: '#/components/parameters/Limit'
   *       - name: type
   *         in: query
   *         schema:
   *           type: string
   *           enum: [revenue, expense, refund, adjustment]
   *         description: Filter by transaction type
   *       - name: category
   *         in: query
   *         schema:
   *           type: string
   *         description: Filter by category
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
   *         description: List of financial transactions
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data:
   *                   type: array
   *                   items:
   *                     $ref: '#/components/schemas/FinancialTransaction'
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
  router.get('/transactions', searchRateLimit, financialController.getTransactions.bind(financialController));

  /**
   * @swagger
   * /api/v1/financial/transactions:
   *   post:
   *     summary: Create a new financial transaction
   *     tags: [Financial]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               type:
   *                 type: string
   *                 enum: [revenue, expense, refund, adjustment]
   *               category:
   *                 type: string
   *               amount:
   *                 type: number
   *                 format: decimal
   *               description:
   *                 type: string
   *               orderId:
   *                 type: string
   *                 format: uuid
   *               date:
   *                 type: string
   *                 format: date-time
   *             required:
   *               - type
   *               - category
   *               - amount
   *               - description
   *               - date
   *     responses:
   *       201:
   *         description: Transaction created successfully
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/FinancialTransaction'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       429:
   *         $ref: '#/components/responses/TooManyRequests'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.post('/transactions', creationRateLimit, financialController.createTransaction.bind(financialController));

  /**
   * @swagger
   * /api/v1/financial/transactions/{id}:
   *   get:
   *     summary: Get a specific financial transaction
   *     tags: [Financial]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: id
   *         in: path
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: Transaction ID
   *     responses:
   *       200:
   *         description: Financial transaction details
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/FinancialTransaction'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.get('/transactions/:id', financialController.getTransactionById.bind(financialController));

  /**
   * @swagger
   * /api/v1/financial/transactions/{id}:
   *   put:
   *     summary: Update a financial transaction
   *     tags: [Financial]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: id
   *         in: path
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: Transaction ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               category:
   *                 type: string
   *               amount:
   *                 type: number
   *                 format: decimal
   *               description:
   *                 type: string
   *               date:
   *                 type: string
   *                 format: date-time
   *     responses:
   *       200:
   *         description: Transaction updated successfully
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/FinancialTransaction'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.put('/transactions/:id', financialController.updateTransaction.bind(financialController));

  /**
   * @swagger
   * /api/v1/financial/transactions/{id}:
   *   delete:
   *     summary: Delete a financial transaction
   *     tags: [Financial]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: id
   *         in: path
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: Transaction ID
   *     responses:
   *       204:
   *         description: Transaction deleted successfully
   *       404:
   *         $ref: '#/components/responses/NotFound'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.delete('/transactions/:id', financialController.deleteTransaction.bind(financialController));

  /**
   * @swagger
   * /api/v1/financial/reports/summary:
   *   get:
   *     summary: Get financial summary report
   *     tags: [Financial]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: startDate
   *         in: query
   *         required: true
   *         schema:
   *           type: string
   *           format: date
   *         description: Report start date
   *       - name: endDate
   *         in: query
   *         required: true
   *         schema:
   *           type: string
   *           format: date
   *         description: Report end date
   *     responses:
   *       200:
   *         description: Financial summary report
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/FinancialReport'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.get('/reports/summary', financialController.getFinancialSummary.bind(financialController));

  /**
   * @swagger
   * /api/v1/financial/reports/profit-loss:
   *   get:
   *     summary: Get profit and loss report
   *     tags: [Financial]
   *     parameters:
   *       - $ref: '#/components/parameters/TenantId'
   *       - name: startDate
   *         in: query
   *         required: true
   *         schema:
   *           type: string
   *           format: date
   *         description: Report start date
   *       - name: endDate
   *         in: query
   *         required: true
   *         schema:
   *           type: string
   *           format: date
   *         description: Report end date
   *     responses:
   *       200:
   *         description: Profit and loss report
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 period:
   *                   type: object
   *                   properties:
   *                     start:
   *                       type: string
   *                       format: date
   *                     end:
   *                       type: string
   *                       format: date
   *                 revenue:
   *                   type: number
   *                   format: decimal
   *                 expenses:
   *                   type: number
   *                   format: decimal
   *                 grossProfit:
   *                   type: number
   *                   format: decimal
   *                 netProfit:
   *                   type: number
   *                   format: decimal
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       500:
   *         $ref: '#/components/responses/InternalServerError'
   */
  router.get('/reports/profit-loss', financialController.getProfitLossReport.bind(financialController));

  return router;
};

export default createFinancialRoutes;