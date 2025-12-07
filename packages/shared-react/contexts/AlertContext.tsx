// packages/shared-react/contexts/AlertContext.tsx
'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';

export interface ListAlert {
  id: string;
  bookmarkId: string;
  bookmarkTitle: string;
  lists: Array<{ id: string; name: string }>;
}

interface AlertContextType {
  alerts: ListAlert[];
  addListAlert: (alert: Omit<ListAlert, 'id'>) => void;
  removeAlert: (id: string) => void;
  clearAlerts: () => void;
}

const AlertContext = createContext<AlertContextType | undefined>(undefined);

export function AlertProvider({ children }: { children: React.ReactNode }) {
  const [alerts, setAlerts] = useState<ListAlert[]>([]);

  const addListAlert = useCallback((alert: Omit<ListAlert, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9);
    setAlerts(prev => [...prev, { ...alert, id }]);
  }, []);

  const removeAlert = useCallback((id: string) => {
    setAlerts(prev => prev.filter(alert => alert.id !== id));
  }, []);

  const clearAlerts = useCallback(() => {
    setAlerts([]);
  }, []);

  return (
    <AlertContext.Provider value={{ alerts, addListAlert, removeAlert, clearAlerts }}>
      {children}
    </AlertContext.Provider>
  );
}

export function useAlerts() {
  const context = useContext(AlertContext);
  if (!context) {
    throw new Error('useAlerts must be used within AlertProvider');
  }
  return context;
}