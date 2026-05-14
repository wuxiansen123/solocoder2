import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import { User } from '../types';
import api from '../utils/api';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  loading: boolean;
}

type AuthAction =
  | { type: 'LOGIN_SUCCESS; payload: { user: User; accessToken: string; refreshToken: string } }
  | { type: 'LOGOUT' }
  | { type: 'SET_USER'; payload: User }
  | { type: 'SET_LOADING'; payload: boolean };

const AuthContext = createContext<{
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
  refreshToken: () => Promise<boolean>;
  updateProfile: (data: Partial<User>) => Promise<void>;
} | null>(null);

const initialState: AuthState = {
  user: null,
  accessToken: localStorage.getItem('accessToken'),
  refreshToken: localStorage.getItem('refreshToken'),
  loading: true,
};

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'LOGIN_SUCCESS':
      localStorage.setItem('accessToken', action.payload.accessToken);
      localStorage.setItem('refreshToken', action.payload.refreshToken);
      return {
        ...state,
        user: action.payload.user,
        accessToken: action.payload.accessToken,
        refreshToken: action.payload.refreshToken,
        loading: false,
      };
    case 'LOGOUT':
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      return {
        ...state,
        user: null,
        accessToken: null,
        refreshToken: null,
        loading: false,
      };
    case 'SET_USER':
      return {
        ...state,
        user: action.payload,
        loading: false,
      };
    case 'SET_LOADING':
      return {
        ...state,
        loading: action.payload,
      };
    default:
      return state;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  const login = async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password });
    dispatch({ type: 'LOGIN_SUCCESS', payload: response.data.data });
  };

  const register = async (email: string, password: string, name: string) => {
    const response = await api.post('/auth/register', { email, password, name });
    dispatch({ type: 'LOGIN_SUCCESS', payload: response.data.data });
  };

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
    }
    dispatch({ type: 'LOGOUT' });
  }, []);

  const refreshToken = useCallback(async (): Promise<boolean> => {
    const token = localStorage.getItem('refreshToken');
    if (!token) return false;

    try {
      const response = await api.post('/auth/refresh', { refreshToken: token });
      const { accessToken, refreshToken: newRefreshToken } = response.data.data;
      localStorage.setItem('accessToken', accessToken);
      if (newRefreshToken) {
        localStorage.setItem('refreshToken', newRefreshToken);
      }
      dispatch({ type: 'LOGIN_SUCCESS', payload: { user: state.user!, accessToken, refreshToken: newRefreshToken || token } });
      return true;
    } catch (error) {
      dispatch({ type: 'LOGOUT' });
      return false;
    }
  }, [state.user]);

  const updateProfile = async (data: Partial<User>) => {
    const response = await api.put('/auth/me', data);
    dispatch({ type: 'SET_USER', payload: response.data.data.user });
  };

  useEffect(() => {
    const initializeAuth = async () => {
      if (state.accessToken) {
        try {
          const response = await api.get('/auth/me');
          dispatch({ type: 'SET_USER', payload: response.data.data.user });
        } catch (error) {
          const refreshed = await refreshToken();
          if (!refreshed) {
            dispatch({ type: 'LOGOUT' });
          }
        }
      } else {
        dispatch({ type: 'SET_LOADING', payload: false });
      }
    };

    initializeAuth();
  }, []);

  return (
    <AuthContext.Provider value={{ state, login, register, logout, refreshToken, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
