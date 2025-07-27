import { LoginCredentials, AuthResult, User } from '@shared/types/user';
import { apiService } from './api';

export class AuthService {
  private tokenRefreshPromise: Promise<AuthResult> | null = null;

  async login(credentials: LoginCredentials): Promise<AuthResult> {
    const result = await apiService.post<AuthResult>('/auth/login', credentials);
    
    // Store tokens securely
    this.storeTokens(result.token, result.refreshToken);
    
    return result;
  }

  async logout(): Promise<void> {
    try {
      // Attempt to notify server of logout
      await apiService.post('/auth/logout');
    } catch (error) {
      // Continue with logout even if API call fails
      console.error('Logout API call failed:', error);
    } finally {
      // Clear all stored data
      this.clearTokens();
    }
  }

  async getCurrentUser(): Promise<User> {
    return apiService.get<User>('/auth/me');
  }

  async refreshToken(): Promise<AuthResult> {
    // Prevent multiple simultaneous refresh attempts
    if (this.tokenRefreshPromise) {
      return this.tokenRefreshPromise;
    }

    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    this.tokenRefreshPromise = apiService.post<AuthResult>('/auth/refresh', {
      refreshToken,
    });

    try {
      const result = await this.tokenRefreshPromise;
      
      // Update stored tokens
      this.storeTokens(result.token, result.refreshToken);
      
      return result;
    } catch (error) {
      // Clear tokens if refresh fails
      this.clearTokens();
      throw error;
    } finally {
      this.tokenRefreshPromise = null;
    }
  }

  isAuthenticated(): boolean {
    const token = this.getToken();
    if (!token) return false;

    // Check if token is expired
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const currentTime = Date.now() / 1000;
      
      // If token expires in less than 5 minutes, consider it expired
      return payload.exp > currentTime + 300;
    } catch (error) {
      // If we can't parse the token, consider it invalid
      return false;
    }
  }

  getToken(): string | null {
    return localStorage.getItem('auth_token');
  }

  getRefreshToken(): string | null {
    return localStorage.getItem('refresh_token');
  }

  private storeTokens(token: string, refreshToken: string): void {
    localStorage.setItem('auth_token', token);
    localStorage.setItem('refresh_token', refreshToken);
    
    // Store token expiry for quick checks
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      localStorage.setItem('token_expiry', payload.exp.toString());
    } catch (error) {
      console.error('Failed to parse token payload:', error);
    }
  }

  private clearTokens(): void {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('token_expiry');
  }

  // Check if token needs refresh (expires in less than 10 minutes)
  shouldRefreshToken(): boolean {
    const expiry = localStorage.getItem('token_expiry');
    if (!expiry) return false;

    const currentTime = Date.now() / 1000;
    const expiryTime = parseInt(expiry, 10);
    
    return expiryTime - currentTime < 600; // 10 minutes
  }
}

export const authService = new AuthService();