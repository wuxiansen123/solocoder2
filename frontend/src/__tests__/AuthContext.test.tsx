import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AuthProvider, useAuth } from '../context/AuthContext';

const mockAuthApi = {
  getCurrentUser: jest.fn(),
};

jest.mock('../services/api', () => ({
  authApi: {
    getCurrentUser: () => mockAuthApi.getCurrentUser(),
  },
  setAuthTokens: jest.fn(),
  clearAuthTokens: jest.fn(),
  getAccessToken: jest.fn(),
}));

const TestComponent: React.FC = () => {
  const { state } = useAuth();

  if (state.isLoading) {
    return <div>Loading...</div>;
  }

  if (state.isAuthenticated && state.user) {
    return <div>Welcome, {state.user.name}</div>;
  }

  return <div>Not authenticated</div>;
};

describe('AuthContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows loading initially', () => {
    const { getAccessToken } = require('../services/api');
    getAccessToken.mockReturnValue(null);

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('shows not authenticated when no token', async () => {
    const { getAccessToken } = require('../services/api');
    getAccessToken.mockReturnValue(null);

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Not authenticated')).toBeInTheDocument();
    });
  });

  it('shows user when authenticated', async () => {
    const { getAccessToken } = require('../services/api');
    getAccessToken.mockReturnValue('mock-token');

    mockAuthApi.getCurrentUser.mockResolvedValue({
      data: {
        success: true,
        data: {
          user: {
            id: '1',
            email: 'test@example.com',
            name: 'Test User',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      },
    });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Welcome, Test User')).toBeInTheDocument();
    });
  });

  it('handles auth error gracefully', async () => {
    const { getAccessToken, clearAuthTokens } = require('../services/api');
    getAccessToken.mockReturnValue('invalid-token');

    mockAuthApi.getCurrentUser.mockRejectedValue(new Error('Auth failed'));

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(clearAuthTokens).toHaveBeenCalled();
      expect(screen.getByText('Not authenticated')).toBeInTheDocument();
    });
  });
});
