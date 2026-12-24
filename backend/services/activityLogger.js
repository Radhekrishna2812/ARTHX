import { query } from '../config/db.js';

export function getBrokerActorId(user) {
  return user?.role === 'broker' ? (user?.id || user?._id || null) : null;
}

export async function logBrokerActivity({
  broker,
  action,
  entityType,
  entityId = '',
  description = '',
  metadata = {},
}) {
  try {
    const actorId = getBrokerActorId(broker);
    await query(
      `INSERT INTO activity_logs (broker_id, broker_name, broker_email, action, entity_type, entity_id, description, metadata, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())`,
      [
        actorId,
        broker?.name || 'Broker',
        broker?.email || '',
        action,
        entityType,
        entityId ? String(entityId) : '',
        description,
        JSON.stringify(metadata || {}),
      ]
    );
  } catch (err) {
    console.error('Failed to record activity log:', err.message);
  }
}
