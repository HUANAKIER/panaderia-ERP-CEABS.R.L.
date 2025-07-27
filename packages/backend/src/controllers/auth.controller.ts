import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { createLogger } from '../utils/logger';
import { LoginCredentials, CreateUserRequest } from '@bakery-crm-erp/shared';

const logger = createLogger('AuthController');

/**
 * Authentication controller for handling auth-related API endpoints
 */
export class AuthController {
  private authService: AuthService;
  
  constructor(authService: AuthService) {
    this.authService = authService;
  }
  
  /**
   * Login endpoint
   * @route POST /api/auth/login
   */
  login = async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;
      const tenantId = req.headers['x-tenant-id'] as string;
      
      if (!email || !password || !tenantId) {
        return res.status(400).json({ error: 'Email, password, and tenant ID are required' });
      }
      
      const credentials: LoginCredentials = { email, password };
      const result = await this.authService.login(credentials, tenantId);
      
      // Set refresh token as HTTP-only cookie
      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        sameSite: 'strict'
      });
      
      return res.json({
        user: result.user,
        token: result.token,
        expiresAt: result.expiresAt
      });
    } catch (error) {
      logger.error('Login error', { error });
      
      if (error instanceof Error && error.message.includes('Account locked')) {
        return res.status(429).json({ error: error.message });
      }
      
      return res.status(401).json({ error: 'Invalid email or password' });
    }
  };
  
  /**
   * Register endpoint
   * @route POST /api/auth/register
   */
  register = async (req: Request, res: Response) => {
    try {
      const userData: CreateUserRequest = req.body;
      
      // Validate required fields
      if (!userData.email || !userData.password || !userData.firstName || 
          !userData.lastName || !userData.role || !userData.tenantId) {
        return res.status(400).json({ 
          error: 'Email, password, firstName, lastName, role, and tenantId are required' 
        });
      }
      
      // Validate password strength
      if (!this.isStrongPassword(userData.password)) {
        return res.status(400).json({ 
          error: 'Password must be at least 8 characters long and include uppercase, lowercase, number, and special character' 
        });
      }
      
      const user = await this.authService.register(userData);
      
      return res.status(201).json({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        tenantId: user.tenantId
      });
    } catch (error) {
      logger.error('Registration error', { error });
      
      if (error instanceof Error && error.message.includes('already registered')) {
        return res.status(409).json({ error: error.message });
      }
      
      return res.status(500).json({ error: 'Registration failed' });
    }
  };
  
  /**
   * Refresh token endpoint
   * @route POST /api/auth/refresh-token
   */
  refreshToken = async (req: Request, res: Response) => {
    try {
      // Get refresh token from cookie
      const refreshToken = req.cookies.refreshToken;
      
      if (!refreshToken) {
        return res.status(401).json({ error: 'Refresh token required' });
      }
      
      const result = await this.authService.refreshToken(refreshToken);
      
      // Update refresh token cookie
      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        sameSite: 'strict'
      });
      
      return res.json({
        user: result.user,
        token: result.token,
        expiresAt: result.expiresAt
      });
    } catch (error) {
      logger.error('Token refresh error', { error });
      return res.status(401).json({ error: 'Invalid refresh token' });
    }
  };
  
  /**
   * Logout endpoint
   * @route POST /api/auth/logout
   */
  logout = (req: Request, res: Response) => {
    try {
      // Clear refresh token cookie
      res.clearCookie('refreshToken');
      
      return res.json({ message: 'Logged out successfully' });
    } catch (error) {
      logger.error('Logout error', { error });
      return res.status(500).json({ error: 'Logout failed' });
    }
  };
  
  /**
   * Initiate password reset endpoint
   * @route POST /api/auth/forgot-password
   */
  forgotPassword = async (req: Request, res: Response) => {
    try {
      const { email } = req.body;
      const tenantId = req.headers['x-tenant-id'] as string;
      
      if (!email || !tenantId) {
        return res.status(400).json({ error: 'Email and tenant ID are required' });
      }
      
      // Always return success to prevent email enumeration
      await this.authService.initiatePasswordReset(email, tenantId);
      
      return res.json({ message: 'If your email is registered, you will receive password reset instructions' });
    } catch (error) {
      logger.error('Password reset initiation error', { error });
      // Always return success to prevent email enumeration
      return res.json({ message: 'If your email is registered, you will receive password reset instructions' });
    }
  };
  
  /**
   * Complete password reset endpoint
   * @route POST /api/auth/reset-password
   */
  resetPassword = async (req: Request, res: Response) => {
    try {
      const { token, newPassword } = req.body;
      
      if (!token || !newPassword) {
        return res.status(400).json({ error: 'Token and new password are required' });
      }
      
      // Validate password strength
      if (!this.isStrongPassword(newPassword)) {
        return res.status(400).json({ 
          error: 'Password must be at least 8 characters long and include uppercase, lowercase, number, and special character' 
        });
      }
      
      const success = await this.authService.completePasswordReset(token, newPassword);
      
      if (success) {
        return res.json({ message: 'Password reset successful' });
      } else {
        return res.status(400).json({ error: 'Password reset failed' });
      }
    } catch (error) {
      logger.error('Password reset completion error', { error });
      return res.status(400).json({ error: 'Invalid or expired token' });
    }
  };
  
  /**
   * Change password endpoint (authenticated)
   * @route POST /api/auth/change-password
   */
  changePassword = async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      
      const { currentPassword, newPassword } = req.body;
      
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Current password and new password are required' });
      }
      
      // Validate password strength
      if (!this.isStrongPassword(newPassword)) {
        return res.status(400).json({ 
          error: 'Password must be at least 8 characters long and include uppercase, lowercase, number, and special character' 
        });
      }
      
      const success = await this.authService.changePassword(
        req.user.userId,
        currentPassword,
        newPassword,
        req.user.tenantId
      );
      
      if (success) {
        return res.json({ message: 'Password changed successfully' });
      } else {
        return res.status(400).json({ error: 'Password change failed' });
      }
    } catch (error) {
      logger.error('Password change error', { error });
      
      if (error instanceof Error && error.message === 'Current password is incorrect') {
        return res.status(400).json({ error: error.message });
      }
      
      return res.status(500).json({ error: 'Password change failed' });
    }
  };
  
  /**
   * Get current user endpoint (authenticated)
   * @route GET /api/auth/me
   */
  getCurrentUser = async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      
      return res.json({
        userId: req.user.userId,
        tenantId: req.user.tenantId,
        role: req.user.role,
        permissions: req.user.permissions
      });
    } catch (error) {
      logger.error('Get current user error', { error });
      return res.status(500).json({ error: 'Failed to get user information' });
    }
  };
  
  /**
   * Check if a password meets strength requirements
   * @param password Password to check
   * @returns True if password is strong
   */
  private isStrongPassword(password: string): boolean {
    // At least 8 characters, 1 uppercase, 1 lowercase, 1 number, 1 special character
    const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    return strongPasswordRegex.test(password);
  }
}