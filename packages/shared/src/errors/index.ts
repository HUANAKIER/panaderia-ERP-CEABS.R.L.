import { ErrorCode } from '../types/common';

/**
 * Base application error class
 */
export class AppError extends Error {
  code: ErrorCode;
  details?: any;
  
  constructor(message: string, code: ErrorCode, details?: any) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

/**
 * Error for invalid input data
 */
export class ValidationError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 'BAD_REQUEST', details);
    this.name = 'ValidationError';
  }
}

/**
 * Error for authentication failures
 */
export class AuthenticationError extends AppError {
  constructor(message: string = 'Authentication failed') {
    super(message, 'UNAUTHORIZED');
    this.name = 'AuthenticationError';
  }
}

/**
 * Error for authorization failures
 */
export class AuthorizationError extends AppError {
  constructor(message: string = 'You do not have permission to perform this action') {
    super(message, 'FORBIDDEN');
    this.name = 'AuthorizationError';
  }
}

/**
 * Error for resource not found
 */
export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    const message = id 
      ? `${resource} with id ${id} not found` 
      : `${resource} not found`;
    super(message, 'NOT_FOUND');
    this.name = 'NotFoundError';
  }
}

/**
 * Error for resource conflicts
 */
export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 'CONFLICT');
    this.name = 'ConflictError';
  }
}

/**
 * Error for service unavailability
 */
export class ServiceUnavailableError extends AppError {
  constructor(service: string, details?: any) {
    super(`Service ${service} is currently unavailable`, 'SERVICE_UNAVAILABLE', details);
    this.name = 'ServiceUnavailableError';
  }
}

/**
 * Error for business logic violations
 */
export class BusinessLogicError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 'BAD_REQUEST', details);
    this.name = 'BusinessLogicError';
  }
}