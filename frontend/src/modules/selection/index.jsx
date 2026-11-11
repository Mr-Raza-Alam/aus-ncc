import React from 'react';
import SelectionAdminDashboardView from './views/SelectionAdminDashboardView';

export default function SelectionModule({ defaultWorkflow = 'intake' }) {
  return <SelectionAdminDashboardView initialWorkflow={defaultWorkflow} />;
}
