import { query } from '../config/db.js';
import { mapActivityLog } from '../db/mappers.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { getPagination, sanitizeString } from '../utils/sanitize.js';

export const listActivityLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 30, 100);
  const where = [];
  const params = [];

  if (req.query.action && req.query.action !== 'all') {
    params.push(String(req.query.action).toUpperCase());
    where.push(`action = $${params.length}`);
  }
  if (req.query.entityType && req.query.entityType !== 'all') {
    params.push(req.query.entityType);
    where.push(`entity_type = $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${sanitizeString(req.query.search, 100)}%`);
    const p = `$${params.length}`;
    where.push(`(broker_name ILIKE ${p} OR broker_email ILIKE ${p} OR description ILIKE ${p} OR entity_type ILIKE ${p})`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rowsRes, countRes, typesRes] = await Promise.all([
    query(`SELECT * FROM activity_logs ${clause} ORDER BY timestamp DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, skip]),
    query(`SELECT COUNT(*)::int AS cnt FROM activity_logs ${clause}`, params),
    query('SELECT DISTINCT entity_type FROM activity_logs ORDER BY entity_type ASC'),
  ]);

  const total = countRes.rows[0].cnt;
  res.json({
    success: true,
    data: rowsRes.rows.map(mapActivityLog),
    filters: { entityTypes: typesRes.rows.map((r) => r.entity_type) },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});
