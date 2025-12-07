// packages/shared-react/components/alerts/AlertContainer.tsx
'use client';

import React from 'react';
import { ListAdditionAlert } from './ListAdditionAlert';
import { useAlerts } from '../../contexts/AlertContext';

export function AlertContainer() {
  const { alerts, removeAlert } = useAlerts();

  if (alerts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-3">
      {alerts.map((alert) => (
        <ListAdditionAlert
          key={alert.id}
          bookmarkId={alert.bookmarkId}
          bookmarkTitle={alert.bookmarkTitle}
          lists={alert.lists}
          onDismiss={() => removeAlert(alert.id)}
        />
      ))}
    </div>
  );
}