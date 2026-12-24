import { query } from '../config/db.js';
import { mapCompany, mapStock } from '../db/mappers.js';
import { logBrokerActivity, getBrokerActorId } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { validateCompanyPayload } from '../validators/marketValidators.js';
import { getPagination, isValidUuid, sanitizeString } from '../utils/sanitize.js';

export const listCompanies = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 50, 200);
  const where = [];
  const params = [];

  if (req.query.search) {
    params.push(`%${sanitizeString(req.query.search, 100)}%`);
    const p = `$${params.length}`;
    where.push(`(name ILIKE ${p} OR symbol ILIKE ${p} OR sector ILIKE ${p} OR industry ILIKE ${p})`);
  }
  if (req.query.sector && req.query.sector !== 'all') {
    params.push(req.query.sector);
    where.push(`sector = $${params.length}`);
  }
  if (req.query.exchange && req.query.exchange !== 'all') {
    params.push(String(req.query.exchange).toUpperCase());
    where.push(`exchange = $${params.length}`);
  }
  if (req.query.status === 'active' || req.query.status === 'inactive') {
    params.push(req.query.status);
    where.push(`status = $${params.length}`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rowsRes, countRes, secRes, exRes] = await Promise.all([
    query(`SELECT * FROM companies ${clause} ORDER BY market_cap DESC, name ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, skip]),
    query(`SELECT COUNT(*)::int AS cnt FROM companies ${clause}`, params),
    query('SELECT DISTINCT sector FROM companies ORDER BY sector ASC'),
    query('SELECT DISTINCT exchange FROM companies ORDER BY exchange ASC'),
  ]);

  const total = countRes.rows[0].cnt;
  res.json({
    success: true,
    data: rowsRes.rows.map(mapCompany),
    filters: {
      sectors: secRes.rows.map((r) => r.sector),
      exchanges: exRes.rows.map((r) => r.exchange),
    },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

export const getCompany = asyncHandler(async (req, res) => {
  const param = req.params.id;
  const r = isValidUuid(param)
    ? await query('SELECT * FROM companies WHERE id = $1 LIMIT 1', [param])
    : await query('SELECT * FROM companies WHERE symbol = $1 LIMIT 1', [param.toUpperCase()]);

  if (!r.rows[0]) throw new ApiError(404, 'Company not found.');
  const company = mapCompany(r.rows[0]);
  const stocksRes = await query('SELECT * FROM stocks WHERE company_id = $1 ORDER BY symbol ASC', [company.id]);
  res.json({ success: true, data: { ...company, stocks: stocksRes.rows.map((s) => mapStock(s)) } });
});

export const createCompany = asyncHandler(async (req, res) => {
  const { error, data } = validateCompanyPayload(req.body, false);
  if (error) throw new ApiError(400, error);

  const r = await query(
    `INSERT INTO companies (name, symbol, sector, industry, exchange, description, headquarters, ceo, founded_year, employees, website, market_cap, isin, status, updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [
      data.name,
      data.symbol,
      data.sector,
      data.industry || '',
      data.exchange,
      data.description || '',
      data.headquarters || '',
      data.ceo || '',
      data.foundedYear ?? null,
      data.employees ?? null,
      data.website || '',
      data.marketCap ?? 0,
      data.isin || '',
      data.status || 'active',
      getBrokerActorId(req.user),
    ]
  );

  const company = mapCompany(r.rows[0]);
  await logBrokerActivity({
    broker: req.user,
    action: 'CREATE',
    entityType: 'company',
    entityId: company.id,
    description: `Added company ${company.name} (${company.symbol}).`,
  });

  res.status(201).json({ success: true, message: 'Company added successfully.', data: company });
});

export const updateCompany = asyncHandler(async (req, res) => {
  const { error, data } = validateCompanyPayload(req.body, true);
  if (error) throw new ApiError(400, error);

  const existing = await query('SELECT * FROM companies WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Company not found.');
  const c = existing.rows[0];

  const r = await query(
    `UPDATE companies SET name=$1, symbol=$2, sector=$3, industry=$4, exchange=$5, description=$6,
     headquarters=$7, ceo=$8, founded_year=$9, employees=$10, website=$11, market_cap=$12, isin=$13, status=$14,
     updated_by=$15, updated_at=NOW() WHERE id=$16 RETURNING *`,
    [
      data.name ?? c.name,
      data.symbol ?? c.symbol,
      data.sector ?? c.sector,
      data.industry ?? c.industry,
      data.exchange ?? c.exchange,
      data.description ?? c.description,
      data.headquarters ?? c.headquarters,
      data.ceo ?? c.ceo,
      data.foundedYear !== undefined ? data.foundedYear : c.founded_year,
      data.employees !== undefined ? data.employees : c.employees,
      data.website ?? c.website,
      data.marketCap ?? c.market_cap,
      data.isin ?? c.isin,
      data.status ?? c.status,
      getBrokerActorId(req.user),
      c.id,
    ]
  );

  const company = mapCompany(r.rows[0]);
  if (data.sector || data.exchange) {
    await query('UPDATE stocks SET sector=$1, exchange=$2, updated_at=NOW() WHERE company_id=$3', [
      company.sector,
      company.exchange,
      company.id,
    ]);
  }

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'company',
    entityId: company.id,
    description: `Updated company ${company.name} (${company.symbol}).`,
  });

  res.json({ success: true, message: 'Company updated successfully.', data: company });
});

export const deleteCompany = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM companies WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Company not found.');
  const c = existing.rows[0];

  const cntRes = await query('SELECT COUNT(*)::int AS cnt FROM stocks WHERE company_id = $1', [c.id]);
  if (cntRes.rows[0].cnt > 0 && req.query.force !== 'true') {
    throw new ApiError(
      400,
      `This company has ${cntRes.rows[0].cnt} linked stock listing(s). Remove those stocks first or confirm cascading removal.`
    );
  }

  await query('DELETE FROM companies WHERE id = $1', [c.id]);

  await logBrokerActivity({
    broker: req.user,
    action: 'DELETE',
    entityType: 'company',
    entityId: c.id,
    description: `Deleted company ${c.name} (${c.symbol}).`,
  });

  res.json({ success: true, message: 'Company deleted successfully.' });
});
