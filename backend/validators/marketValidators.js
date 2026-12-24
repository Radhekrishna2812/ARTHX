import { sanitizeString, toNumber, isValidObjectId } from '../utils/sanitize.js';

const DATA_SOURCES = ['live', 'delayed', 'historical', 'simulated', 'manual'];

export function validateCompanyPayload(body, isUpdate = false) {
  const name = sanitizeString(body?.name, 150);
  const symbol = sanitizeString(body?.symbol, 20).toUpperCase();
  const sector = sanitizeString(body?.sector, 80);
  const exchange = sanitizeString(body?.exchange, 20).toUpperCase();

  if (!isUpdate) {
    if (!name) return { error: 'Company name is required.' };
    if (!symbol) return { error: 'Company symbol is required.' };
    if (!sector) return { error: 'Sector is required.' };
    if (!exchange) return { error: 'Exchange is required.' };
  }

  const data = {};
  if (body?.name !== undefined) data.name = name;
  if (body?.symbol !== undefined) data.symbol = symbol;
  if (body?.sector !== undefined) data.sector = sector;
  if (body?.industry !== undefined) data.industry = sanitizeString(body.industry, 100);
  if (body?.exchange !== undefined) data.exchange = exchange;
  if (body?.description !== undefined) data.description = sanitizeString(body.description, 2000);
  if (body?.headquarters !== undefined) data.headquarters = sanitizeString(body.headquarters, 120);
  if (body?.ceo !== undefined) data.ceo = sanitizeString(body.ceo, 100);
  if (body?.foundedYear !== undefined && body.foundedYear !== '') {
    data.foundedYear = Math.round(toNumber(body.foundedYear, 0)) || null;
  }
  if (body?.employees !== undefined && body.employees !== '') {
    data.employees = Math.max(0, Math.round(toNumber(body.employees, 0)));
  }
  if (body?.website !== undefined) data.website = sanitizeString(body.website, 250);
  if (body?.marketCap !== undefined) data.marketCap = Math.max(0, toNumber(body.marketCap, 0));
  if (body?.isin !== undefined) data.isin = sanitizeString(body.isin, 20).toUpperCase();
  if (body?.status === 'active' || body?.status === 'inactive') data.status = body.status;

  return { data };
}

export function validateStockPayload(body, isUpdate = false) {
  if (!isUpdate) {
    if (!isValidObjectId(String(body?.companyId || ''))) {
      return { error: 'A valid company must be selected.' };
    }
    if (!sanitizeString(body?.symbol, 20)) return { error: 'Stock symbol is required.' };
    if (!sanitizeString(body?.name, 150)) return { error: 'Stock name is required.' };
    if (!sanitizeString(body?.exchange, 20)) return { error: 'Exchange is required.' };
  }

  const data = {};
  if (body?.companyId !== undefined) {
    if (!isValidObjectId(String(body.companyId))) return { error: 'Invalid company identifier.' };
    data.companyId = body.companyId;
  }
  if (body?.symbol !== undefined) data.symbol = sanitizeString(body.symbol, 20).toUpperCase();
  if (body?.name !== undefined) data.name = sanitizeString(body.name, 150);
  if (body?.exchange !== undefined) data.exchange = sanitizeString(body.exchange, 20).toUpperCase();
  if (body?.sector !== undefined) data.sector = sanitizeString(body.sector, 80);
  if (body?.currency !== undefined) data.currency = sanitizeString(body.currency, 10).toUpperCase() || 'INR';
  if (['active', 'suspended', 'delisted'].includes(body?.listingStatus)) data.listingStatus = body.listingStatus;
  if (body?.currentPrice !== undefined) data.currentPrice = Math.max(0, toNumber(body.currentPrice, 0));
  if (body?.previousClose !== undefined) data.previousClose = Math.max(0, toNumber(body.previousClose, 0));
  if (body?.openPrice !== undefined) data.openPrice = Math.max(0, toNumber(body.openPrice, 0));
  if (body?.dayHigh !== undefined) data.dayHigh = Math.max(0, toNumber(body.dayHigh, 0));
  if (body?.dayLow !== undefined) data.dayLow = Math.max(0, toNumber(body.dayLow, 0));
  if (body?.week52High !== undefined) data.week52High = Math.max(0, toNumber(body.week52High, 0));
  if (body?.week52Low !== undefined) data.week52Low = Math.max(0, toNumber(body.week52Low, 0));
  if (body?.volume !== undefined) data.volume = Math.max(0, Math.round(toNumber(body.volume, 0)));
  if (body?.marketCap !== undefined) data.marketCap = Math.max(0, toNumber(body.marketCap, 0));
  if (body?.peRatio !== undefined && body.peRatio !== '') data.peRatio = toNumber(body.peRatio, null);
  if (body?.dividendYield !== undefined && body.dividendYield !== '') {
    data.dividendYield = Math.max(0, toNumber(body.dividendYield, 0));
  }
  if (DATA_SOURCES.includes(body?.dataSource)) data.dataSource = body.dataSource;
  if (typeof body?.isFeatured === 'boolean') data.isFeatured = body.isFeatured;

  return { data };
}

export function validatePricePayload(body) {
  if (!isValidObjectId(String(body?.stockId || ''))) {
    return { error: 'A valid stock must be selected.' };
  }
  const price = toNumber(body?.price, -1);
  if (price < 0) return { error: 'Price must be a valid non-negative number.' };

  return {
    data: {
      stockId: body.stockId,
      price: Number(price.toFixed(2)),
      previousClose: body.previousClose !== undefined ? Math.max(0, toNumber(body.previousClose, 0)) : undefined,
      volume: body.volume !== undefined ? Math.max(0, Math.round(toNumber(body.volume, 0))) : 0,
      open: body.open !== undefined && body.open !== '' ? Math.max(0, toNumber(body.open, price)) : price,
      high: body.high !== undefined && body.high !== '' ? Math.max(0, toNumber(body.high, price)) : price,
      low: body.low !== undefined && body.low !== '' ? Math.max(0, toNumber(body.low, price)) : price,
      dataSource: DATA_SOURCES.includes(body?.dataSource) ? body.dataSource : 'manual',
      notes: sanitizeString(body?.notes, 250),
      recordedAt: body?.recordedAt ? new Date(body.recordedAt) : new Date(),
    },
  };
}

export function validateIndexPayload(body, isUpdate = false) {
  if (!isUpdate) {
    if (!sanitizeString(body?.name, 100)) return { error: 'Index name is required.' };
    if (!sanitizeString(body?.symbol, 30)) return { error: 'Index symbol is required.' };
    if (body?.value === undefined || toNumber(body.value, -1) < 0) {
      return { error: 'Index value must be a non-negative number.' };
    }
  }

  const data = {};
  if (body?.name !== undefined) data.name = sanitizeString(body.name, 100);
  if (body?.symbol !== undefined) data.symbol = sanitizeString(body.symbol, 30).toUpperCase();
  if (body?.exchange !== undefined) data.exchange = sanitizeString(body.exchange, 20).toUpperCase();
  if (['benchmark', 'sectoral', 'broad', 'volatility'].includes(body?.category)) data.category = body.category;
  if (body?.value !== undefined) data.value = Math.max(0, toNumber(body.value, 0));
  if (body?.previousClose !== undefined) data.previousClose = Math.max(0, toNumber(body.previousClose, 0));
  if (body?.open !== undefined) data.open = Math.max(0, toNumber(body.open, 0));
  if (body?.dayHigh !== undefined) data.dayHigh = Math.max(0, toNumber(body.dayHigh, 0));
  if (body?.dayLow !== undefined) data.dayLow = Math.max(0, toNumber(body.dayLow, 0));
  if (body?.description !== undefined) data.description = sanitizeString(body.description, 500);
  if (DATA_SOURCES.includes(body?.dataSource)) data.dataSource = body.dataSource;
  if (body?.status === 'active' || body?.status === 'inactive') data.status = body.status;

  return { data };
}
