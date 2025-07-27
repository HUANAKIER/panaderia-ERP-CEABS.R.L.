import { BaseEntity, TenantScoped } from './common';

export type UserRole = 'owner' | 'manager' | 'employee';

export interface Permission {
  resource: string;
  actions: string[];
}

export interface User extends BaseEntity, TenantScoped {
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  permissions: Permission[];
  lastLoginAt?: Date;
  isActive: boolean;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthResult {
  user: Omit<User, 'password'>;
  token: string;
  refreshToken: string;
  expiresAt: number;
}

export interface CreateUserRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  tenantId: string;
}

export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  isActive?: boolean;
}

export interface SessionInfo {
  userId: string;
  tenantId: string;
  role: UserRole;
  permissions: Permission[];
  expiresAt: number;
}