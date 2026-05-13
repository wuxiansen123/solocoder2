import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { BrowserRouter } from 'react-router-dom';

const mockSetAuthTokens = vi.fn();
const mockClearAuthTokens = vi.fn();
const mockGetAccessToken = vi.fn();

vi.mock('../services/api', () => ({
  authApi: {
    getCurrentUser: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
  setAuthTokens: (...args: any[]) => mockSetAuthTokens(...args),
  clearAuthTokens: () => mockClearAuthTokens(),
  getAccessToken: () => mockGetAccessToken(),
}));

const api = require('../services/api');

const TestComponent: React.FC = () => {
  const { state, login, register, logout } = useAuth();
  return (
    <div>
      <div data-testid="is-authenticated">{state.isAuthenticated.toString()}</div>
      <div data-testid="is-loading">{state.isLoading.toString()}</div>
      <div data-testid="user-name">{state.user?.name || ''}</div>
      <button data-testid="login-btn" onClick={() => login('test@example.com', 'Password123')}>
        Login
      </button>
      <button data-testid="logout-btn" onClick={() => logout()}>
        Logout
      </button>
    </div>
  );
};

const renderComponent = () => {
  return render(
    <BrowserRouter>
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    </BrowserRouter>
  );
};

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('should initialize with loading state', () => {
    mockGetAccessToken.mockReturnValue(null);
    renderComponent();
    expect(screen.getByTestId('is-loading').textContent).toBe('true');
  });

  it('should handle logout', async () => {
    mockGetAccessToken.mockReturnValue(null);
    renderComponent();

    await waitFor(() => {
      expect(screen.getByTestId('is-authenticated').textContent).toBe('false');
    });

    fireEvent.click(screen.getByTestId('logout-btn'));

    expect(mockClearAuthTokens).toHaveBeenCalled();
  });
});
