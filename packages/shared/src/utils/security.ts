/**
 * Security utilities for authentication and authorization
 */

/**
 * Validates password strength
 * @param password Password to validate
 * @returns Object with validation result and reason
 */
export function validatePasswordStrength(password: string): { 
  isValid: boolean; 
  reason?: string;
} {
  // Check minimum length
  if (password.length < 8) {
    return { 
      isValid: false, 
      reason: 'Password must be at least 8 characters long' 
    };
  }
  
  // Check for uppercase letter
  if (!/[A-Z]/.test(password)) {
    return { 
      isValid: false, 
      reason: 'Password must contain at least one uppercase letter' 
    };
  }
  
  // Check for lowercase letter
  if (!/[a-z]/.test(password)) {
    return { 
      isValid: false, 
      reason: 'Password must contain at least one lowercase letter' 
    };
  }
  
  // Check for number
  if (!/\d/.test(password)) {
    return { 
      isValid: false, 
      reason: 'Password must contain at least one number' 
    };
  }
  
  // Check for special character
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    return { 
      isValid: false, 
      reason: 'Password must contain at least one special character' 
    };
  }
  
  // Check for common passwords (simplified example)
  const commonPasswords = [
    'password123', 'admin123', '12345678', 'qwerty123', 
    'letmein123', 'welcome123', 'monkey123'
  ];
  
  if (commonPasswords.includes(password.toLowerCase())) {
    return { 
      isValid: false, 
      reason: 'Password is too common and easily guessable' 
    };
  }
  
  return { isValid: true };
}

/**
 * Sanitizes user input to prevent XSS attacks
 * @param input User input to sanitize
 * @returns Sanitized input
 */
export function sanitizeInput(input: string): string {
  return input
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Checks if a user has the required permission
 * @param userPermissions User's permissions
 * @param requiredResource Resource to check
 * @param requiredActions Actions to check
 * @returns True if user has permission
 */
export function hasPermission(
  userPermissions: Array<{ resource: string; actions: string[] }>,
  requiredResource: string,
  requiredActions: string[]
): boolean {
  return userPermissions.some(permission => {
    if (permission.resource !== requiredResource) {
      return false;
    }
    
    return requiredActions.every(action => permission.actions.includes(action));
  });
}

/**
 * Generates a random token
 * @param length Token length
 * @returns Random token
 */
export function generateRandomToken(length: number = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  return result;
}

/**
 * Masks sensitive data for logging
 * @param data Data to mask
 * @param fieldsToMask Fields to mask
 * @returns Masked data
 */
export function maskSensitiveData<T extends Record<string, any>>(
  data: T,
  fieldsToMask: string[] = ['password', 'token', 'secret', 'key', 'credit_card']
): T {
  const maskedData = { ...data } as any;
  
  for (const key of Object.keys(maskedData)) {
    if (fieldsToMask.some(field => key.toLowerCase().includes(field))) {
      maskedData[key] = '********';
    } else if (typeof maskedData[key] === 'object' && maskedData[key] !== null) {
      maskedData[key] = maskSensitiveData(maskedData[key], fieldsToMask);
    }
  }
  
  return maskedData;
}