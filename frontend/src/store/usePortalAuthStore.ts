import { create } from 'zustand';

interface PortalUser {
  id: string;
  name?: string;
  email: string;
}

interface PortalAuthState {
  isAuthenticated: boolean;
  user: PortalUser | null;
  token: string | null;
  login: (token: string, user: PortalUser) => void;
  logout: () => void;
}

export const usePortalAuthStore = create<PortalAuthState>((set) => ({
  isAuthenticated: !!localStorage.getItem('portalToken'),
  user: localStorage.getItem('portalUser')
    ? JSON.parse(localStorage.getItem('portalUser')!)
    : null,
  token: localStorage.getItem('portalToken'),

  login: (token: string, user: PortalUser) => {
    localStorage.setItem('portalToken', token);
    localStorage.setItem('portalUser', JSON.stringify(user));
    set({ isAuthenticated: true, user, token });
  },

  logout: () => {
    localStorage.removeItem('portalToken');
    localStorage.removeItem('portalUser');
    set({ isAuthenticated: false, user: null, token: null });
  },
}));
