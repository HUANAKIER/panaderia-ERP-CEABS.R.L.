import { Request, Response } from 'express';
import { 
  CreatePaymentRequest,
  UpdatePaymentRequest,
  RefundPaymentRequest,
  CreatePaymentMethodRequest,
  ProcessWebhookRequest,
  PaymentSearchParams
} from '@bakery-crm-erp/shared';
import paymentService from '../services/payment.service';
import { createLogger } from '../utils/logger';

const logger = createLogger('PaymentController');

/**
 * Controller for payment processing endpoints
 */
export class PaymentController {
  /**
   * Create a new payment
   * @route POST /api/payments
   */
  async createPayment(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const data: CreatePaymentRequest = {
        ...req.body,
        tenantId
      };
      
      const result = await paymentService.createPayment(data);
      res.status(201).json(result);
    } catch (error: any) {
      logger.error('Error creating payment', { error });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Confirm a payment
   * @route POST /api/payments/:id/confirm
   */
  async confirmPayment(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const confirmationData = req.body;
      
      const payment = await paymentService.confirmPayment(id, confirmationData, tenantId);
      res.json(payment);
    } catch (error: any) {
      logger.error('Error confirming payment', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Cancel a payment
   * @route POST /api/payments/:id/cancel
   */
  async cancelPayment(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const payment = await paymentService.cancelPayment(id, tenantId);
      res.json(payment);
    } catch (error: any) {
      logger.error('Error cancelling payment', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Refund a payment
   * @route POST /api/payments/:id/refund
   */
  async refundPayment(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const data: RefundPaymentRequest = {
        paymentId: id,
        ...req.body
      };
      
      const payment = await paymentService.refundPayment(data, tenantId);
      res.json(payment);
    } catch (error: any) {
      logger.error('Error refunding payment', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Get a payment by ID
   * @route GET /api/payments/:id
   */
  async getPayment(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const payment = await paymentService.searchPayments({ tenantId });
      const foundPayment = payment.data.find(p => p.id === id);
      
      if (!foundPayment) {
        res.status(404).json({ message: 'Payment not found' });
        return;
      }
      
      res.json(foundPayment);
    } catch (error: any) {
      logger.error('Error getting payment', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Search for payments
   * @route GET /api/payments
   */
  async searchPayments(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      // Parse query parameters
      const params: PaymentSearchParams = {
        tenantId,
        orderId: req.query.orderId as string,
        subscriptionId: req.query.subscriptionId as string,
        status: req.query.status as any,
        provider: req.query.provider as any,
        customerId: req.query.customerId as string,
        minAmount: req.query.minAmount ? parseFloat(req.query.minAmount as string) : undefined,
        maxAmount: req.query.maxAmount ? parseFloat(req.query.maxAmount as string) : undefined
      };
      
      // Parse date range if provided
      if (req.query.startDate && req.query.endDate) {
        params.dateRange = {
          start: new Date(req.query.startDate as string),
          end: new Date(req.query.endDate as string)
        };
      }
      
      const results = await paymentService.searchPayments(params);
      res.json(results);
    } catch (error: any) {
      logger.error('Error searching payments', { error });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Create a payment method
   * @route POST /api/payments/methods
   */
  async createPaymentMethod(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const data: CreatePaymentMethodRequest = {
        ...req.body,
        tenantId
      };
      
      const paymentMethod = await paymentService.createPaymentMethod(data);
      res.status(201).json(paymentMethod);
    } catch (error: any) {
      logger.error('Error creating payment method', { error });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Get payment methods
   * @route GET /api/payments/methods
   */
  async getPaymentMethods(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const customerId = req.query.customerId as string;
      
      const paymentMethods = await paymentService.getPaymentMethods(tenantId, customerId);
      res.json(paymentMethods);
    } catch (error: any) {
      logger.error('Error getting payment methods', { error });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Delete a payment method
   * @route DELETE /api/payments/methods/:id
   */
  async deletePaymentMethod(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const deleted = await paymentService.deletePaymentMethod(id, tenantId);
      
      if (!deleted) {
        res.status(404).json({ message: 'Payment method not found' });
        return;
      }
      
      res.status(204).end();
    } catch (error: any) {
      logger.error('Error deleting payment method', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Set a payment method as default
   * @route POST /api/payments/methods/:id/default
   */
  async setDefaultPaymentMethod(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const paymentMethod = await paymentService.setDefaultPaymentMethod(id, tenantId);
      res.json(paymentMethod);
    } catch (error: any) {
      logger.error('Error setting default payment method', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Process a webhook
   * @route POST /api/payments/webhooks/:provider
   */
  async processWebhook(req: Request, res: Response): Promise<void> {
    try {
      const { provider } = req.params;
      
      const data: ProcessWebhookRequest = {
        provider: provider as any,
        eventType: req.body.event_type || req.body.type,
        eventData: req.body,
        signature: req.headers['stripe-signature'] as string,
        headers: req.headers as Record<string, string>
      };
      
      await paymentService.processWebhook(data);
      
      // Return 200 OK to acknowledge receipt
      res.status(200).end();
    } catch (error: any) {
      logger.error('Error processing webhook', { error, provider: req.params.provider });
      
      // Still return 200 to prevent retries
      res.status(200).json({ error: error.message });
    }
  }
  
  /**
   * Get payment configuration
   * @route GET /api/payments/config
   */
  async getPaymentConfig(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const config = paymentService.getPaymentConfig();
      res.json(config);
    } catch (error: any) {
      logger.error('Error getting payment config', { error });
      res.status(400).json({ message: error.message });
    }
  }
}

// Export singleton instance
export default new PaymentController();