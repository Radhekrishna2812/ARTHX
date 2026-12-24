import { query } from '../config/db.js';
import { mapNews, NEWS_CATEGORIES } from '../db/mappers.js';
import { logBrokerActivity, getBrokerActorId } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { getPagination, sanitizeString } from '../utils/sanitize.js';

export const listNews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 24, 100);
  const isBroker = req.user?.role === 'broker';
  const where = [];
  const params = [];

  if (!isBroker) {
    where.push("n.status = 'published'");
  } else if (req.query.status === 'published' || req.query.status === 'draft') {
    params.push(req.query.status);
    where.push(`n.status = $${params.length}`);
  }

  if (req.query.category && req.query.category !== 'all') {
    params.push(req.query.category);
    where.push(`n.category = $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${sanitizeString(req.query.search, 100)}%`);
    const p = `$${params.length}`;
    where.push(`(n.title ILIKE ${p} OR n.summary ILIKE ${p} OR n.source ILIKE ${p})`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rowsRes, countRes] = await Promise.all([
    query(
      `SELECT n.*, b.name AS author_name, b.email AS author_email
       FROM news n LEFT JOIN brokers b ON b.id = n.author_broker_id
       ${clause}
       ORDER BY n.published_at DESC NULLS LAST, n.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, skip]
    ),
    query(`SELECT COUNT(*)::int AS cnt FROM news n ${clause}`, params),
  ]);

  const total = countRes.rows[0].cnt;
  res.json({
    success: true,
    data: rowsRes.rows.map(mapNews),
    categories: NEWS_CATEGORIES,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

export const getNewsById = asyncHandler(async (req, res) => {
  const r = await query(
    `SELECT n.*, b.name AS author_name, b.email AS author_email
     FROM news n LEFT JOIN brokers b ON b.id = n.author_broker_id WHERE n.id = $1 LIMIT 1`,
    [req.params.id]
  );
  if (!r.rows[0]) throw new ApiError(404, 'News article not found.');
  if (r.rows[0].status !== 'published' && req.user?.role !== 'broker') {
    throw new ApiError(404, 'News article not found.');
  }
  res.json({ success: true, data: mapNews(r.rows[0]) });
});

export const createNews = asyncHandler(async (req, res) => {
  const title = sanitizeString(req.body?.title, 220);
  const summary = sanitizeString(req.body?.summary, 500);
  const body = sanitizeString(req.body?.body, 10000);
  if (!title || !summary || !body) throw new ApiError(400, 'Title, summary, and article body are required.');

  const status = req.body?.status === 'published' ? 'published' : 'draft';
  const relatedSymbols = Array.isArray(req.body?.relatedSymbols)
    ? req.body.relatedSymbols.map((s) => sanitizeString(s, 20).toUpperCase()).filter(Boolean)
    : typeof req.body?.relatedSymbols === 'string'
    ? req.body.relatedSymbols.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
    : [];

  const r = await query(
    `INSERT INTO news (title, summary, body, category, source, sentiment, related_symbols, status, published_at, author_broker_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10) RETURNING *`,
    [
      title, summary, body,
      NEWS_CATEGORIES.includes(req.body?.category) ? req.body.category : 'Markets',
      sanitizeString(req.body?.source || 'ARTHX Market Desk', 120),
      ['positive', 'neutral', 'negative'].includes(req.body?.sentiment) ? req.body.sentiment : 'neutral',
      JSON.stringify(relatedSymbols),
      status,
      status === 'published' ? new Date() : null,
      getBrokerActorId(req.user),
    ]
  );

  const article = mapNews(r.rows[0]);
  await logBrokerActivity({
    broker: req.user,
    action: 'CREATE',
    entityType: 'news',
    entityId: article.id,
    description: `Created news article "${article.title}" (${status}).`,
  });

  res.status(201).json({
    success: true,
    message: status === 'published' ? 'News article published.' : 'News draft created.',
    data: article,
  });
});

export const updateNews = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM news WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'News article not found.');
  const a = existing.rows[0];

  const relatedSymbols = req.body?.relatedSymbols !== undefined
    ? (Array.isArray(req.body.relatedSymbols)
        ? req.body.relatedSymbols.map((s) => sanitizeString(s, 20).toUpperCase()).filter(Boolean)
        : String(req.body.relatedSymbols).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))
    : a.related_symbols;

  let status = a.status;
  let publishedAt = a.published_at;
  let action = 'UPDATE';
  if (req.body?.status === 'published' && a.status !== 'published') {
    status = 'published';
    publishedAt = a.published_at || new Date();
    action = 'PUBLISH';
  } else if (req.body?.status === 'draft' && a.status !== 'draft') {
    status = 'draft';
    action = 'UNPUBLISH';
  }

  const r = await query(
    `UPDATE news SET title=$1, summary=$2, body=$3, category=$4, source=$5, sentiment=$6, related_symbols=$7::jsonb,
     status=$8, published_at=$9, updated_at=NOW() WHERE id=$10 RETURNING *`,
    [
      req.body?.title !== undefined ? sanitizeString(req.body.title, 220) : a.title,
      req.body?.summary !== undefined ? sanitizeString(req.body.summary, 500) : a.summary,
      req.body?.body !== undefined ? sanitizeString(req.body.body, 10000) : a.body,
      NEWS_CATEGORIES.includes(req.body?.category) ? req.body.category : a.category,
      req.body?.source !== undefined ? sanitizeString(req.body.source, 120) : a.source,
      ['positive', 'neutral', 'negative'].includes(req.body?.sentiment) ? req.body.sentiment : a.sentiment,
      JSON.stringify(relatedSymbols),
      status,
      publishedAt,
      a.id,
    ]
  );

  const article = mapNews(r.rows[0]);
  await logBrokerActivity({
    broker: req.user,
    action,
    entityType: 'news',
    entityId: article.id,
    description: `${action === 'PUBLISH' ? 'Published' : action === 'UNPUBLISH' ? 'Unpublished' : 'Updated'} news article "${article.title}".`,
  });

  res.json({ success: true, message: 'News article updated.', data: article });
});

export const deleteNews = asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM news WHERE id = $1 RETURNING title', [req.params.id]);
  if (!r.rows[0]) throw new ApiError(404, 'News article not found.');

  await logBrokerActivity({
    broker: req.user,
    action: 'DELETE',
    entityType: 'news',
    entityId: req.params.id,
    description: `Deleted news article "${r.rows[0].title}".`,
  });

  res.json({ success: true, message: 'News article deleted.' });
});
