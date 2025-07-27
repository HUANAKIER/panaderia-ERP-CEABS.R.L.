import React from 'react'
import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider, useAuth } from '../AuthContext'
import { authService } from '../../services/auth.service'

// Mock the auth service
vi.mock('../../services/auth.service', () => ({
  authService: {
    isAuthenticated: vi.fn(),
    getCurrentUser: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
}))

const mockAuthService = authService as any

// Test component that uses the auth context
const TestComponent = () => {
  const { user, loading, error, login, logout, refreshUser, clearError, isAuthenticated } = useAuth()
  
  if (loading) return <div>Loading...</div>
  
  return (
    <div>
      <div data-testid="authenticated">{isAuthenticated ? 'true' : 'false'}</div>
      <div data-testid="user">{user ? `${user.firstName} ${user.lastName}` : 'No user'}</div>
      <div data-testid="error">{error || 'No error'}</div>
      <button onClick={() => login({ email: 'test@example.com', password: 'password' })}>
        Login
      </button>
      <button onClick={logout}>Logout</button>
      <button onClick={refreshUser}>Refresh User</button>
      <button onClick={clearError}>Clear Error</button>
    </div>
  )
}

const renderWithRouter = (component: React.ReactElement) => {
  return render(
    <BrowserRouter>
      <AuthProvider>
        {component}
      </AuthProvider>
    </BrowserRouter>
  )
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows loading state initially', () => {
    mockAuthService.isAuthenticated.mockReturnValue(false)
    
    renderWithRouter(<TestComponent />)
    expect(screen.getByText('Loading...')).toBeInTheDocument()
  })

  it('shows not authenticated when no token', async () => {
    mockAuthService.isAuthenticated.mockReturnValue(false)
    
    renderWithRouter(<TestComponent />)
    
    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
      expect(screen.getByTestId('user')).toHaveTextContent('No user')
    })
  })

  it('loads user when authenticated', async () => {
    const mockUser = {
      id: '1',
      email: 'test@example.com',
      firstName: 'Test',
      lastName: 'User',
      role: 'owner' as const,
      tenantId: 'tenant1',
      permissions: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    mockAuthService.isAuthenticated.mockReturnValue(true)
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser)
    
    renderWithRouter(<TestComponent />)
    
    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('true')
      expect(screen.getByTestId('user')).toHaveTextContent('Test User')
      expect(screen.getByTestId('error')).toHaveTextContent('No error')
    })
  })

  it('handles login successfully', async () => {
    const user = userEvent.setup()
    const mockUser = {
      id: '1',
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      role: 'owner' as const,
      tenantId: 'tenant1',
      permissions: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    mockAuthService.isAuthenticated.mockReturnValue(false)
    mockAuthService.login.mockResolvedValue({ user: mockUser, token: 'token', refreshToken: 'refresh' })

    renderWithRouter(<TestComponent />)

    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
    })

    const loginButton = screen.getByText('Login')
    await user.click(loginButton)

    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('true')
      expect(screen.getByTestId('user')).toHaveTextContent('John Doe')
      expect(screen.getByTestId('error')).toHaveTextContent('No error')
    })
  })

  it('handles login failure', async () => {
    const user = userEvent.setup()
    const loginError = new Error('Invalid credentials')

    mockAuthService.isAuthenticated.mockReturnValue(false)
    mockAuthService.login.mockRejectedValue(loginError)

    renderWithRouter(<TestComponent />)

    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
    })

    const loginButton = screen.getByText('Login')
    await user.click(loginButton)

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent('Invalid credentials')
      expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
    })
  })

  it('handles authentication error during initialization', async () => {
    mockAuthService.isAuthenticated.mockReturnValue(true)
    mockAuthService.getCurrentUser.mockRejectedValue(new Error('Auth failed'))
    mockAuthService.logout.mockResolvedValue(undefined)
    
    renderWithRouter(<TestComponent />)
    
    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('false')
      expect(screen.getByTestId('error')).toHaveTextContent('Session expired. Please log in again.')
    })
    
    expect(mockAuthService.logout).toHaveBeenCalled()
  })

  it('clears error when clearError is called', async () => {
    const user = userEvent.setup()
    const loginError = new Error('Invalid credentials')

    mockAuthService.isAuthenticated.mockReturnValue(false)
    mockAuthService.login.mockRejectedValue(loginError)

    renderWithRouter(<TestComponent />)

    // Trigger login error
    const loginButton = screen.getByText('Login')
    await user.click(loginButton)

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent('Invalid credentials')
    })

    // Clear error
    const clearErrorButton = screen.getByText('Clear Error')
    await user.click(clearErrorButton)

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent('No error')
    })
  })

  it('sets up refresh interval', async () => {
    const mockUser = {
      id: '1',
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      role: 'owner' as const,
      tenantId: 'tenant1',
      permissions: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    mockAuthService.isAuthenticated.mockReturnValue(true)
    mockAuthService.getCurrentUser.mockResolvedValue(mockUser)

    renderWithRouter(<TestComponent />)

    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('true')
    })

    // Fast-forward 5 minutes to trigger refresh
    act(() => {
      vi.advanceTimersByTime(5 * 60 * 1000)
    })

    await waitFor(() => {
      expect(mockAuthService.getCurrentUser).toHaveBeenCalledTimes(2) // Initial + refresh
    })
  })

  it('throws error when used outside provider', () => {
    // Suppress console.error for this test
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    
    expect(() => {
      render(<TestComponent />)
    }).toThrow('useAuth must be used within an AuthProvider')
    
    consoleSpy.mockRestore()
  })
})