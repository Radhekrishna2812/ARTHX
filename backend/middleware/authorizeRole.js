export function authorizeRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you do not have permission to access this resource.',
      });
    }
    next();
  };
}

export function authorizePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(403).json({ success: false, message: 'Forbidden: authentication required.' });
    }
    // Admins always pass module permission checks
    if (req.user.role === 'admin') return next();
    if (req.user.role !== 'broker') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Broker or Admin access is required.',
      });
    }
    if (req.user.isPrimary) return next();
    if (!Array.isArray(req.user.permissions) || !req.user.permissions.includes(permission)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: missing required broker permission (${permission}).`,
      });
    }
    next();
  };
}
