import { verifyToken } from '../services/tokenService.js';
import { query } from '../config/db.js';
import { mapUser, mapBroker, mapAdmin } from '../db/mappers.js';
import { isValidUuid } from '../utils/sanitize.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

async function resolveAccountFromPayload(payload) {
  if (!payload?.sub || !payload?.role || !isValidUuid(String(payload.sub))) return null;
  const tokenVersion = Number(payload.tv || 0);

  if (payload.role === 'admin') {
    const { rows } = await query('SELECT * FROM admins WHERE id = $1 LIMIT 1', [payload.sub]);
    const row = rows[0];
    if (!row || row.status !== 'active') return null;
    if (Number(row.token_version || 0) !== tokenVersion) return null;
    return mapAdmin(row);
  }
  if (payload.role === 'broker') {
    const { rows } = await query('SELECT * FROM brokers WHERE id = $1 LIMIT 1', [payload.sub]);
    const row = rows[0];
    if (!row || row.status !== 'active') return null;
    if (Number(row.token_version || 0) !== tokenVersion) return null;
    return mapBroker(row);
  }
  if (payload.role === 'user') {
    const { rows } = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [payload.sub]);
    const row = rows[0];
    if (!row || row.status !== 'active') return null;
    if (Number(row.token_version || 0) !== tokenVersion) return null;
    return mapUser(row);
  }
  return null;
}

export async function authenticate(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in to continue.',
      });
    }

    const payload = verifyToken(token);
    const account = await resolveAccountFromPayload(payload);
    if (!account) {
      return res.status(401).json({
        success: false,
        message: 'Session revoked, account suspended, or not found. Please sign in again.',
      });
    }

    req.user = account;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: err.name === 'TokenExpiredError' ? 'Session expired. Please sign in again.' : 'Invalid authentication token.',
    });
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) return next();
    const payload = verifyToken(token);
    const account = await resolveAccountFromPayload(payload);
    if (account) req.user = account;
  } catch {
    // Ignore invalid tokens for public optional-auth endpoints
  }
  next();
}
