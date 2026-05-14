import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api';

const WS_URL = import.meta.env.VITE_WS_URL || '';

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) {
    const token = getAccessToken();
    socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
    });

    socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
    });
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

export const joinDashboard = (dashboardId: string) => {
  const s = getSocket();
  s.emit('join:dashboard', dashboardId);
};

export const leaveDashboard = (dashboardId: string) => {
  const s = getSocket();
  s.emit('leave:dashboard', dashboardId);
};

export const refreshChart = (chartId: string, linkFilterValues = {}) => {
  const s = getSocket();
  s.emit('chart:refresh', { chartId, linkFilterValues });
};

export const refreshDashboard = (dashboardId: string) => {
  const s = getSocket();
  s.emit('dashboard:refresh', dashboardId);
};

export const applyFilter = (chartId: string, filterValue: unknown, filterField: string) => {
  const s = getSocket();
  s.emit('filter:change', { chartId, filterValue, filterField });
};

export const onDashboardData = (callback: (data: unknown) => void) => {
  const s = getSocket();
  s.on('dashboard:data', callback);
};

export const onChartData = (callback: (data: unknown) => void) => {
  const s = getSocket();
  s.on('chart:data', callback);
};

export const onDashboardSnapshot = (callback: (data: unknown) => void) => {
  const s = getSocket();
  s.on('dashboard:snapshot', callback);
};

export const onFilterApplied = (callback: (data: unknown) => void) => {
  const s = getSocket();
  s.on('filter:applied', callback);
};

export const offDashboardData = (callback: (data: unknown) => void) => {
  if (socket) socket.off('dashboard:data', callback);
};

export const offChartData = (callback: (data: unknown) => void) => {
  if (socket) socket.off('chart:data', callback);
};

export const offDashboardSnapshot = (callback: (data: unknown) => void) => {
  if (socket) socket.off('dashboard:snapshot', callback);
};

export const offFilterApplied = (callback: (data: unknown) => void) => {
  if (socket) socket.off('filter:applied', callback);
};
