import React, { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { User, LoginCredentials } from '@shared/types/user';
import { authService } from '../services/auth.service';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  clearError: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!authService.isAuthenticated()) {
      return;
    }

    try {
      const currentUser = await authService.getCurrentUser();
      setUser(currentUser);
      setError(null);
    } catch (error: any) {
      console.error('Failed to refresh user:', error);
      setError('Session expired. Please log in again.');
      // Clear invalid token
      await authService.logout();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const initializeAuth = async () => {
      if (authService.isAuthenticated()) {
        try {
          const currentUser = await authService.getCurrentUser();
          if (mounted) {
            setUser(currentUser);
            setError(null);
          }
        } catch (error: any) {
          console.error('Failed to get current user:', error);
          if (mounted) {
            setError('Session expired. Please log in again.');
            // Clear invalid token
            await authService.logout();
          }
        }
      }
      
      if (mounted) {
        setLoading(false);
      }
    };

    initializeAuth();

    // Set up token refresh interval
    const refreshInterval = setInterval(() => {
      if (authService.isAuthenticated() && mounted) {
        refreshUser();
      }
    }, 5 * 60 * 1000); // Refresh every 5 minutes

    return () => {
      mounted = false;
      clearInterval(refreshInterval);
    };
  }, [refreshUser]);

  const login = async (credentials: LoginCredentials) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await authService.login(credentials);
      setUser(result.user);
      setError(null);
    } catch (error: any) {
      console.error('Login failed:', error);
      setError(error.message || 'Login failed. Please check your credentials.');
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    setError(null);
    
    try {
      await authService.logout();
      setUser(null);
    } catch (error: any) {
      console.error('Logout failed:', error);
      // Still clear user state even if logout API fails
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const value: AuthContextType = {
    user,
    loading,
    error,
    login,
    logout,
    refreshUser,
    clearError,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};