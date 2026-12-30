export const MAX_ADMINS = 2;
export const MAX_BROKERS = 15;

export const BROKER_PERMISSIONS = [
  'manage_stocks',
  'manage_companies',
  'manage_prices',
  'manage_indices',
  'manage_markets',
  'manage_users',
  'manage_brokers',
  'manage_news',
  'manage_notifications',
  'view_reports',
  'view_logs',
  'manage_settings',
];

export const NEWS_CATEGORIES = [
  'Markets',
  'Earnings',
  'Economy',
  'Technology',
  'Banking',
  'Energy',
  'Commodities',
  'Regulation',
  'Global',
];

export function mapAdmin(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    department: row.department || 'Platform Governance',
    role: 'admin',
    status: row.status,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTransaction(row, pnlExtra = null) {
  if (!row) return null;
  const isBuy = row.type === 'BUY';
  const brokerName = row.broker_name || 'Assigned Broker';
  const averageBuyPrice =
    pnlExtra?.averageBuyPrice !== undefined && pnlExtra?.averageBuyPrice !== null
      ? Number(pnlExtra.averageBuyPrice)
      : row.average_buy_price !== null && row.average_buy_price !== undefined
      ? Number(row.average_buy_price)
      : null;
  const costBasis =
    pnlExtra?.costBasis !== undefined && pnlExtra?.costBasis !== null
      ? Number(pnlExtra.costBasis)
      : row.cost_basis !== null && row.cost_basis !== undefined
      ? Number(row.cost_basis)
      : null;
  const realizedPnl =
    pnlExtra?.realizedPnl !== undefined && pnlExtra?.realizedPnl !== null
      ? Number(pnlExtra.realizedPnl)
      : row.realized_pnl !== null && row.realized_pnl !== undefined
      ? Number(row.realized_pnl)
      : null;
  const realizedPnlPercent =
    pnlExtra?.realizedPnlPercent !== undefined && pnlExtra?.realizedPnlPercent !== null
      ? Number(pnlExtra.realizedPnlPercent)
      : row.realized_pnl_percent !== null && row.realized_pnl_percent !== undefined
      ? Number(row.realized_pnl_percent)
      : null;

  return {
    id: row.id,
    _id: row.id,
    transactionCode: row.transaction_code,
    userId: row.user_id,
    userName: row.user_name || '',
    userEmail: row.user_email || '',
    brokerId: row.broker_id,
    brokerName,
    brokerEmail: row.broker_email || '',
    stockId: row.stock_id,
    stockSymbol: row.stock_symbol,
    stockName: row.stock_name,
    type: row.type,
    quantity: Number(row.quantity),
    executionPrice: Number(row.execution_price),
    totalAmount: Number(row.total_amount),
    averageBuyPrice,
    costBasis,
    realizedPnl,
    realizedPnlPercent,
    currentPrice: pnlExtra?.currentPrice ?? null,
    currentValue: pnlExtra?.currentValue ?? null,
    unrealizedPnl: pnlExtra?.unrealizedPnl ?? null,
    unrealizedPnlPercent: pnlExtra?.unrealizedPnlPercent ?? null,
    currency: pnlExtra?.currency || row.currency || 'INR',
    status: row.status,
    note: row.note || '',
    message: isBuy
      ? `Purchased by Broker ${brokerName} on your behalf.`
      : `Sold by Broker ${brokerName} on your behalf.`,
    executedAt: row.executed_at,
  };
}

export function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    bio: row.bio || '',
    country: row.country || 'India',
    role: 'user',
    status: row.status,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapBroker(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    name: row.name,
    email: row.email,
    licenseNumber: row.license_number || '',
    department: row.department || 'Market Operations',
    phone: row.phone || '',
    permissions: Array.isArray(row.permissions) ? row.permissions : [],
    role: 'broker',
    status: row.status,
    isPrimary: Boolean(row.is_primary),
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapCompany(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    name: row.name,
    symbol: row.symbol,
    sector: row.sector,
    industry: row.industry || '',
    exchange: row.exchange,
    description: row.description || '',
    headquarters: row.headquarters || '',
    ceo: row.ceo || '',
    foundedYear: row.founded_year,
    employees: row.employees,
    website: row.website || '',
    marketCap: Number(row.market_cap || 0),
    isin: row.isin || '',
    status: row.status,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapStock(row, company = undefined) {
  if (!row) return null;
  const obj = {
    id: row.id,
    _id: row.id,
    companyId: company !== undefined ? company : row.company_id,
    symbol: row.symbol,
    name: row.name,
    exchange: row.exchange,
    sector: row.sector,
    currency: row.currency,
    listingStatus: row.listing_status,
    currentPrice: Number(row.current_price || 0),
    previousClose: Number(row.previous_close || 0),
    openPrice: Number(row.open_price || 0),
    dayHigh: Number(row.day_high || 0),
    dayLow: Number(row.day_low || 0),
    week52High: Number(row.week52_high || 0),
    week52Low: Number(row.week52_low || 0),
    change: Number(row.change || 0),
    changePercent: Number(row.change_percent || 0),
    volume: Number(row.volume || 0),
    marketCap: Number(row.market_cap || 0),
    peRatio: row.pe_ratio !== null && row.pe_ratio !== undefined ? Number(row.pe_ratio) : null,
    dividendYield:
      row.dividend_yield !== null && row.dividend_yield !== undefined
        ? Number(row.dividend_yield)
        : null,
    sparkline: Array.isArray(row.sparkline) ? row.sparkline : [],
    dataSource: row.data_source,
    isFeatured: Boolean(row.is_featured),
    lastPriceUpdatedAt: row.last_price_updated_at,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (company === undefined && row.company_name) {
    obj.companyId = {
      id: row.company_id,
      _id: row.company_id,
      name: row.company_name,
      symbol: row.company_symbol,
      sector: row.company_sector || row.sector,
      exchange: row.company_exchange || row.exchange,
      description: row.company_description || '',
      headquarters: row.company_headquarters || '',
      ceo: row.company_ceo || '',
      foundedYear: row.company_founded_year ?? null,
      employees: row.company_employees ?? null,
      website: row.company_website || '',
      marketCap: Number(row.company_market_cap || 0),
      isin: row.company_isin || '',
    };
  }
  return obj;
}

export function mapStockPrice(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    stockId: row.stock_symbol
      ? {
          id: row.stock_id,
          _id: row.stock_id,
          symbol: row.stock_symbol,
          name: row.stock_name,
          exchange: row.stock_exchange,
          currency: row.stock_currency || 'INR',
        }
      : row.stock_id,
    symbol: row.symbol,
    price: Number(row.price || 0),
    previousClose: Number(row.previous_close || 0),
    change: Number(row.change || 0),
    changePercent: Number(row.change_percent || 0),
    volume: Number(row.volume || 0),
    open: row.open !== null && row.open !== undefined ? Number(row.open) : null,
    high: row.high !== null && row.high !== undefined ? Number(row.high) : null,
    low: row.low !== null && row.low !== undefined ? Number(row.low) : null,
    dataSource: row.data_source,
    notes: row.notes || '',
    recordedAt: row.recorded_at,
    recordedBy: row.broker_name
      ? { id: row.recorded_by, name: row.broker_name, email: row.broker_email }
      : row.recorded_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapIndex(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    name: row.name,
    symbol: row.symbol,
    exchange: row.exchange,
    category: row.category,
    value: Number(row.value || 0),
    previousClose: Number(row.previous_close || 0),
    open: Number(row.open || 0),
    dayHigh: Number(row.day_high || 0),
    dayLow: Number(row.day_low || 0),
    change: Number(row.change || 0),
    changePercent: Number(row.change_percent || 0),
    description: row.description || '',
    sparkline: Array.isArray(row.sparkline) ? row.sparkline : [],
    dataSource: row.data_source,
    status: row.status,
    lastUpdatedAt: row.last_updated_at,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapHistory(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    stockId: row.stock_id,
    indexId: row.index_id,
    symbol: row.symbol,
    entityType: row.entity_type,
    open: Number(row.open || 0),
    high: Number(row.high || 0),
    low: Number(row.low || 0),
    close: Number(row.close || 0),
    volume: Number(row.volume || 0),
    dataSource: row.data_source,
    date: row.date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapNews(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    title: row.title,
    summary: row.summary,
    body: row.body,
    category: row.category,
    source: row.source,
    relatedSymbols: Array.isArray(row.related_symbols) ? row.related_symbols : [],
    sentiment: row.sentiment,
    status: row.status,
    publishedAt: row.published_at,
    authorBrokerId: row.author_name
      ? { id: row.author_broker_id, name: row.author_name, email: row.author_email }
      : row.author_broker_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapNotification(row, currentUserId = null) {
  if (!row) return null;
  const readBy = Array.isArray(row.read_by) ? row.read_by : [];
  return {
    id: row.id,
    _id: row.id,
    userId: row.user_id,
    targetAudience: row.target_audience,
    title: row.title,
    message: row.message,
    type: row.type,
    priority: row.priority,
    isActive: Boolean(row.is_active),
    readBy,
    isRead: currentUserId ? readBy.includes(String(currentUserId)) : false,
    readAt: row.read_at,
    createdBy: row.creator_name
      ? { id: row.created_by, name: row.creator_name, email: row.creator_email }
      : row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapActivityLog(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    brokerId: row.broker_id,
    brokerName: row.broker_name,
    brokerEmail: row.broker_email,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    description: row.description,
    metadata: row.metadata || {},
    timestamp: row.timestamp,
  };
}

export function mapMarketConfig(row) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    key: row.key,
    marketStatus: row.market_status,
    statusMessage: row.status_message,
    activeDataMode: row.active_data_mode,
    defaultCurrency: row.default_currency,
    exchanges: Array.isArray(row.exchanges) ? row.exchanges : [],
    platformSettings: row.platform_settings || {},
    contactInquiries: Array.isArray(row.contact_inquiries) ? row.contact_inquiries : [],
    lastSyncedAt: row.last_synced_at,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
