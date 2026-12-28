export const PORTAL_SERVICES = [
  { key: 'cadets', label: 'Cadet Directory Hub', scope: 'Per-Unit' },
  { key: 'attendance', label: 'Attendance Board', scope: 'Per-Unit' },
  { key: 'selection', label: 'Cadet Intake & Selection', scope: 'Per-Unit' },
  { key: 'camps_events', label: 'Camp & Event', scope: 'Camps: Per-Unit · Events: Shared' },
  {
    key: 'learning',
    label: 'Learning & Training Management',
    scope: 'Syllabus/Mock: Shared · Tests/PYQ: Per-Unit',
  },
  { key: 'vendors', label: 'Vendor Management', scope: 'Per-Unit' },
  { key: 'gallery', label: 'Gallery Management', scope: 'Shared' },
];

export const ALL_SERVICE_KEYS = PORTAL_SERVICES.map((s) => s.key);

export function canUserAccessService(user, serviceKey) {
  if (!user) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [];
  if (roles.includes('lead_admin')) return true;

  const isOfficer = roles.includes('cto') || roles.includes('suo');
  if (!isOfficer) {
    // Promoted Cadet SUOs keep operational access; regular Cadets use Cadet Portal
    return user.rank === 'SUO';
  }

  // Legacy CTO accounts created before Role Management keep full access until updated
  if (!user.permissionsConfigured && roles.includes('cto') && (!user.permissions || user.permissions.length === 0)) {
    return true;
  }

  return Array.isArray(user.permissions) && user.permissions.includes(serviceKey);
}
