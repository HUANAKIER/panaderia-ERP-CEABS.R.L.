import { Request, Response, NextFunction } from 'express';

// Simple mock auth middleware for testing
export const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  // Mock authentication for testing
  (req as any).user = { 
    id: 'test-user',
    userId: 'test-user', 
    tenantId: 'test-tenant', 
    role: 'owner', 
    permissions: [] 
  };
  next();
};