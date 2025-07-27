import { Router } from 'express';
import paymentController from '../controllers/payment.controller';
import { authMiddleware } from '../middleware/mock-auth.middleware';

const router = Router();

// Public webhook routes (no auth required)
router.post('/webhooks/:provider', paymentController.processWebhook.bind(paymentController));

// Protected routes
router.use(authMiddleware);

// Payment routes
router.post('/', paymentController.createPayment.bind(paymentController));
router.get('/', paymentController.searchPayments.bind(paymentController));
router.get('/:id', paymentController.getPayment.bind(paymentController));
router.post('/:id/confirm', paymentController.confirmPayment.bind(paymentController));
router.post('/:id/cancel', paymentController.cancelPayment.bind(paymentController));
router.post('/:id/refund', paymentController.refundPayment.bind(paymentController));

// Payment method routes
router.post('/methods', paymentController.createPaymentMethod.bind(paymentController));
router.get('/methods', paymentController.getPaymentMethods.bind(paymentController));
router.delete('/methods/:id', paymentController.deletePaymentMethod.bind(paymentController));
router.post('/methods/:id/default', paymentController.setDefaultPaymentMethod.bind(paymentController));

// Configuration route
router.get('/config', paymentController.getPaymentConfig.bind(paymentController));

export default router;