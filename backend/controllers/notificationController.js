import { query } from '../config/db.js';
import { mapNotification } from '../db/mappers.js';
import { logBrokerActivity, getBrokerActorId } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { isValidUuid, sanitizeString } from '../utils/sanitize.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const isBroker = req.user.role === 'broker';
  let sql = '';
  let params = [];

  if (isBroker && req.query.manage === 'true') {
    sql = `SELECT n.*, b.name AS creator_name, b.email AS creator_email
           FROM notifications n LEFT JOIN brokers b ON b.id = n.created_by
           ORDER BY n.created_at DESC LIMIT 50`;
  } else if (isBroker) {
    sql = `SELECT n.*, b.name AS creator_name, b.email AS creator_email
           FROM notifications n LEFT JOIN brokers b ON b.id = n.created_by
           WHERE n.is_active = TRUE AND n.target_audience IN ('all', 'brokers')
           ORDER BY n.created_at DESC LIMIT 50`;
  } else {
    params = [req.user.id];
    sql = `SELECT n.*, b.name AS creator_name, b.email AS creator_email
           FROM notifications n LEFT JOIN brokers b ON b.id = n.created_by
           WHERE n.is_active = TRUE AND ((n.target_audience IN ('all', 'users') AND n.user_id IS NULL) OR n.user_id = $1)
           ORDER BY n.created_at DESC LIMIT 50`;
  }

  const r = await query(sql, params);
  res.json({ success: true, data: r.rows.map((row) => mapNotification(row, req.user.id)) });
});

export const createNotification = asyncHandler(async (req, res) => {
  const title = sanitizeString(req.body?.title, 160);
  const message = sanitizeString(req.body?.message, 1000);
  if (!title || !message) throw new ApiError(400, 'Notification title and message are required.');

  const targetAudience = ['all', 'users', 'brokers', 'single'].includes(req.body?.targetAudience) ? req.body.targetAudience : 'all';
  const userId = targetAudience === 'single' && isValidUuid(String(req.body?.userId || '')) ? req.body.userId : null;

  const r = await query(
    `INSERT INTO notifications (title, message, type, priority, target_audience, user_id, is_active, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [
      title, message,
      ['info', 'market', 'alert', 'announcement', 'maintenance'].includes(req.body?.type) ? req.body.type : 'announcement',
      ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : 'medium',
      targetAudience, userId, req.body?.isActive !== false, getBrokerActorId(req.user),
    ]
  );

  const notification = mapNotification(r.rows[0], req.user.id);
  await logBrokerActivity({
    broker: req.user,
    action: 'CREATE',
    entityType: 'notification',
    entityId: notification.id,
    description: `Published announcement "${notification.title}" to ${targetAudience}.`,
  });

  res.status(201).json({ success: true, message: 'Announcement created successfully.', data: notification });
});

export const updateNotification = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM notifications WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Notification not found.');
  const n = existing.rows[0];

  const r = await query(
    `UPDATE notifications SET title=$1, message=$2, type=$3, priority=$4, target_audience=$5, is_active=$6, updated_at=NOW()
     WHERE id=$7 RETURNING *`,
    [
      req.body?.title !== undefined ? sanitizeString(req.body.title, 160) : n.title,
      req.body?.message !== undefined ? sanitizeString(req.body.message, 1000) : n.message,
      ['info', 'market', 'alert', 'announcement', 'maintenance'].includes(req.body?.type) ? req.body.type : n.type,
      ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : n.priority,
      ['all', 'users', 'brokers', 'single'].includes(req.body?.targetAudience) ? req.body.targetAudience : n.target_audience,
      typeof req.body?.isActive === 'boolean' ? req.body.isActive : n.is_active,
      n.id,
    ]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'notification',
    entityId: n.id,
    description: `Updated announcement "${r.rows[0].title}".`,
  });

  res.json({ success: true, message: 'Announcement updated.', data: mapNotification(r.rows[0], req.user.id) });
});

export const markAsRead = asyncHandler(async (req, res) => {
  const existing = await query('SELECT read_by FROM notifications WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Notification not found.');
  const readBy = Array.isArray(existing.rows[0].read_by) ? existing.rows[0].read_by : [];
  if (!readBy.includes(String(req.user.id))) readBy.push(String(req.user.id));

  await query('UPDATE notifications SET read_by = $1::jsonb, read_at = NOW(), updated_at = NOW() WHERE id = $2', [
    JSON.stringify(readBy), req.params.id,
  ]);
  res.json({ success: true, message: 'Marked as read.' });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM notifications WHERE id = $1 RETURNING title', [req.params.id]);
  if (!r.rows[0]) throw new ApiError(404, 'Notification not found.');

  await logBrokerActivity({
    broker: req.user,
    action: 'DELETE',
    entityType: 'notification',
    entityId: req.params.id,
    description: `Deleted announcement "${r.rows[0].title}".`,
  });

  res.json({ success: true, message: 'Announcement deleted.' });
});
