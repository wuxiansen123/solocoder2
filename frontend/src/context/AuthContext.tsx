import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { User } from '../types';
import { authApi, setAuthTokens, clearAuthTokens, getAccessToken } from '../services/api';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

type AuthAction =
  | { type: 'AUTH_START' }
  | { type: 'AUTH_SUCCESS'; payload: User }
  | { type: 'AUTH_FAILURE'; payload: string }
  | { type: 'LOGOUT' }
  | { type: 'SET_USER'; payload: User };

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,
};

const AuthContext = createContext<{
  state: AuthState;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
} | null>(null);

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'AUTH_START':
      return { ...state, isLoading: true, error: null };
    case 'AUTH_SUCCESS':
      return {
        ...state,
        isLoading: false,
        isAuthenticated: true,
        user: action.payload,
        error: null,
      };
    case 'AUTH_FAILURE':
      return {
        ...state,
        isLoading: false,
        isAuthenticated: false,
        user: null,
        error: action.payload,
      };
    case 'LOGOUT':
      return {
        ...state,
        isLoading: false,
        isAuthenticated: false,
        user: null,
        error: null,
      };
    case 'SET_USER':
      return {
        ...state,
        isLoading: false,
        isAuthenticated: true,
        user: action.payload,
      };
    default:
      return state;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  useEffect(() => {
    const checkAuth = async () => {
      const token = getAccessToken();

      if (token) {
        try {
          const response = await authApi.getCurrentUser();
          if (response.data.success && response.data.data?.user) {
            dispatch({ type: 'SET_USER', payload: response.data.data.user });
          } else {
            clearAuthTokens();
            dispatch({ type: 'LOGOUT' });
          }
        } catch {
          clearAuthTokens();
          dispatch({ type: 'LOGOUT' });
        }
      } else {
        dispatch({ type: 'LOGOUT' });
      }
    };

    checkAuth();
  }, []);

  const login = async (email: string, password: string, rememberMe?: boolean) => {
    dispatch({ type: 'AUTH_START' });

    try {
      const response = await authApi.login(email, password, rememberMe);

      if (response.data.success && response.data.data) {
        setAuthTokens(
          response.data.data.accessToken,
          response.data.data.refreshToken
        );
        dispatch({ type: 'AUTH_SUCCESS', payload: response.data.data.user });
      } else {
        dispatch({ type: 'AUTH_FAILURE', payload: response.data.error || 'Login failed' });
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      dispatch({
        type: 'AUTH_FAILURE',
        payload: err.response?.data?.error || 'Login failed',
      });
    }
  };

  const register = async (email: string, password: string, name: string) => {
    dispatch({ type: 'AUTH_START' });

    try {
      const response = await authApi.register(email, password, name);

      if (response.data.success) {
        await login(email, password, false);
      } else {
        dispatch({ type: 'AUTH_FAILURE', payload: response.data.error || 'Registration failed' });
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      dispatch({
        type: 'AUTH_FAILURE',
        payload: err.response?.data?.error || 'Registration failed',
      });
    }
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // ignore errors during logout
    }

    clearAuthTokens();
    dispatch({ type: 'LOGOUT' });
  };

  return (
    <AuthContext.Provider value={{ state, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
