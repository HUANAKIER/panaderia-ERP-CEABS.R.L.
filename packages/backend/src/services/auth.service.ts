import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { 
  AuthResult, 
  LoginCredentials, 
  User, 
  SessionInfo,
  CreateUserRequest
} from '@bakery-crm-erp/shared';
import { UserModel } from '../models/user.model';
import { createLogger } from '../utils/logger';
import { Pool } from 'pg';

const logger = createLogger('AuthService');

// Constants
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-key-change-in-production';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
const MAX_LOGIN_ATTEMPTS = 3;
const LOCKOUT_DURATION_MINUTES = 15;

/**
 * Authentication service for user login, registration, and token management
 */
export class AuthService {
  private userModel: UserModel;
  private pool: Pool;
  private failedLoginAttempts: Map<string, { count: number, lastAttempt: Date }> = new Map();
  
  constructor(pool: Pool) {
    this.pool = pool;
    this.userModel = new UserModel(pool);
  }
  
  /**
   * Authenticate a user with email and password
   * @param credentials User login credentials
   * @param tenantId Tenant ID
   * @returns Authentication result with tokens
   */
  async login(credentials: LoginCredentials, tenantId: string): Promise<AuthResult> {
    try {
      const { email, password } = credentials;
      
      // Check if account is locked
      const lockoutKey = `${tenantId}:${email}`;
      const lockoutInfo = this.failedLoginAttempts.get(lockoutKey);
      
      if (lockoutInfo && lockoutInfo.count >= MAX_LOGIN_ATTEMPTS) {
        const lockoutTime = new Date(lockoutInfo.lastAttempt);
        lockoutTime.setMinutes(lockoutTime.getMinutes() + LOCKOUT_DURATION_MINUTES);
        
        if (new Date() < lockoutTime) {
          const minutesLeft = Math.ceil((lockoutTime.getTime() - new Date().getTime()) / (1000 * 60));
          logger.warn('Account locked due to too many failed attempts', { email, tenantId, minutesLeft });
          throw new Error(`Account locked. Try again in ${minutesLeft} minutes.`);
        } else {
          // Reset lockout after duration has passed
          this.failedLoginAttempts.delete(lockoutKey);
        }
      }
      
      // Verify credentials
      const user = await this.userModel.verifyCredentials(email, password, tenantId);
      
      if (!user) {
        // Increment failed login attempts
        if (!lockoutInfo) {
          this.failedLoginAttempts.set(lockoutKey, { count: 1, lastAttempt: new Date() });
        } else {
          this.failedLoginAttempts.set(lockoutKey, { 
            count: lockoutInfo.count + 1, 
            lastAttempt: new Date() 
          });
          
          // Check if this attempt caused a lockout
          if (lockoutInfo.count + 1 >= MAX_LOGIN_ATTEMPTS) {
            logger.warn('Account locked due to too many failed attempts', { email, tenantId });
            throw new Error(`Account locked due to too many failed attempts. Try again in ${LOCKOUT_DURATION_MINUTES} minutes.`);
          }
        }
        
        logger.warn('Failed login attempt', { 
          email, 
          tenantId, 
          attempts: this.failedLoginAttempts.get(lockoutKey)?.count || 1,
          maxAttempts: MAX_LOGIN_ATTEMPTS
        });
        
        throw new Error('Invalid email or password');
      }
      
      // Reset failed login attempts on successful login
      this.failedLoginAttempts.delete(lockoutKey);
      
      // Generate tokens
      const { token, refreshToken, expiresAt } = this.generateTokens(user);
      
      logger.info('User logged in successfully', { userId: user.id, tenantId });
      
      return {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          permissions: user.permissions,
          tenantId: user.tenantId,
          isActive: user.isActive,
          lastLoginAt: user.lastLoginAt,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        },
        token,
        refreshToken,
        expiresAt
      };
    } catch (error) {
      logger.error('Login error', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Register a new user
   * @param userData User registration data
   * @returns Created user
   */
  async register(userData: CreateUserRequest): Promise<User> {
    try {
      // Create user
      const user = await this.userModel.createUser(userData);
      
      logger.info('User registered successfully', { userId: user.id, tenantId: userData.tenantId });
      
      return user;
    } catch (error) {
      logger.error('Registration error', { error, email: userData.email, tenantId: userData.tenantId });
      throw error;
    }
  }
  
  /**
   * Refresh an access token using a refresh token
   * @param refreshToken Refresh token
   * @returns New authentication result with tokens
   */
  async refreshToken(refreshToken: string): Promise<AuthResult> {
    try {
      // Verify refresh token
      const decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as { 
        userId: string;
        tenantId: string;
      };
      
      // Get user
      const user = await this.userModel.findById(decoded.userId, decoded.tenantId);
      
      if (!user) {
        throw new Error('Invalid refresh token');
      }
      
      // Generate new tokens
      const tokens = this.generateTokens(user);
      
      logger.info('Token refreshed successfully', { userId: user.id, tenantId: user.tenantId });
      
      return {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          permissions: user.permissions,
          tenantId: user.tenantId,
          isActive: user.isActive,
          lastLoginAt: user.lastLoginAt,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        },
        ...tokens
      };
    } catch (error) {
      logger.error('Token refresh error', { error });
      throw new Error('Invalid refresh token');
    }
  }
  
  /**
   * Verify and decode a JWT token
   * @param token JWT token
   * @returns Session information
   */
  verifyToken(token: string): SessionInfo {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as SessionInfo;
      return decoded;
    } catch (error) {
      logger.error('Token verification error', { error });
      throw new Error('Invalid token');
    }
  }
  
  /**
   * Initiate password reset process
   * @param email User email
   * @param tenantId Tenant ID
   * @returns Reset token
   */
  async initiatePasswordReset(email: string, tenantId: string): Promise<string> {
    try {
      // Find user
      const user = await this.userModel.findByEmail(email, tenantId);
      
      if (!user) {
        // Return a fake token to prevent email enumeration
        return uuidv4();
      }
      
      // Generate reset token (valid for 1 hour)
      const resetToken = jwt.sign(
        { userId: user.id, tenantId: user.tenantId, purpose: 'password-reset' },
        JWT_SECRET,
        { expiresIn: '1h' }
      );
      
      // In a real implementation, we would store this token in a database
      // and send an email to the user with a reset link
      
      logger.info('Password reset initiated', { userId: user.id, tenantId });
      
      return resetToken;
    } catch (error) {
      logger.error('Password reset initiation error', { error, email, tenantId });
      throw error;
    }
  }
  
  /**
   * Complete password reset process
   * @param resetToken Reset token
   * @param newPassword New password
   * @returns True if password was reset
   */
  async completePasswordReset(resetToken: string, newPassword: string): Promise<boolean> {
    try {
      // Verify reset token
      const decoded = jwt.verify(resetToken, JWT_SECRET) as { 
        userId: string;
        tenantId: string;
        purpose: string;
      };
      
      if (decoded.purpose !== 'password-reset') {
        throw new Error('Invalid reset token');
      }
      
      // Update password
      const success = await this.userModel.updatePassword(
        decoded.userId,
        newPassword,
        decoded.tenantId
      );
      
      if (success) {
        logger.info('Password reset completed', { userId: decoded.userId, tenantId: decoded.tenantId });
      }
      
      return success;
    } catch (error) {
      logger.error('Password reset completion error', { error });
      throw new Error('Invalid or expired reset token');
    }
  }
  
  /**
   * Change user password (when user is authenticated)
   * @param userId User ID
   * @param currentPassword Current password
   * @param newPassword New password
   * @param tenantId Tenant ID
   * @returns True if password was changed
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    tenantId: string
  ): Promise<boolean> {
    try {
      // Get user
      const user = await this.userModel.findById(userId, tenantId);
      
      if (!user) {
        throw new Error('User not found');
      }
      
      // Verify current password
      const isValid = await this.verifyUserPassword(user.email, currentPassword, tenantId);
      
      if (!isValid) {
        throw new Error('Current password is incorrect');
      }
      
      // Update password
      const success = await this.userModel.updatePassword(userId, newPassword, tenantId);
      
      if (success) {
        logger.info('Password changed', { userId, tenantId });
      }
      
      return success;
    } catch (error) {
      logger.error('Password change error', { error, userId, tenantId });
      throw error;
    }
  }
  
  /**
   * Verify a user's password
   * @param email User email
   * @param password Password to verify
   * @param tenantId Tenant ID
   * @returns True if password is valid
   */
  private async verifyUserPassword(email: string, password: string, tenantId: string): Promise<boolean> {
    const user = await this.userModel.verifyCredentials(email, password, tenantId);
    return !!user;
  }
  
  /**
   * Generate JWT tokens for authentication
   * @param user User object
   * @returns Token, refresh token, and expiration timestamp
   */
  private generateTokens(user: User): { token: string; refreshToken: string; expiresAt: number } {
    // Calculate expiration time
    const expiresIn = JWT_EXPIRES_IN;
    const expiresInMs = this.parseExpiresIn(expiresIn);
    const expiresAt = Date.now() + expiresInMs;
    
    // Create session info
    const sessionInfo: SessionInfo = {
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      permissions: user.permissions,
      expiresAt
    };
    
    // Generate access token
    const token = jwt.sign(sessionInfo, JWT_SECRET, { expiresIn });
    
    // Generate refresh token
    const refreshToken = jwt.sign(
      { userId: user.id, tenantId: user.tenantId },
      JWT_REFRESH_SECRET,
      { expiresIn: JWT_REFRESH_EXPIRES_IN }
    );
    
    return { token, refreshToken, expiresAt };
  }
  
  /**
   * Parse JWT expiration string to milliseconds
   * @param expiresIn JWT expiration string (e.g., '1h', '7d')
   * @returns Milliseconds
   */
  private parseExpiresIn(expiresIn: string): number {
    const match = expiresIn.match(/^(\d+)([smhd])$/);
    
    if (!match) {
      return 3600 * 1000; // Default to 1 hour
    }
    
    const value = parseInt(match[1], 10);
    const unit = match[2];
    
    switch (unit) {
      case 's': return value * 1000;
      case 'm': return value * 60 * 1000;
      case 'h': return value * 60 * 60 * 1000;
      case 'd': return value * 24 * 60 * 60 * 1000;
      default: return 3600 * 1000;
    }
  }
}