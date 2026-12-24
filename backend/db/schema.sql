CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone VARCHAR(25) NOT NULL DEFAULT '',
  bio VARCHAR(300) NOT NULL DEFAULT '',
  country VARCHAR(80) NOT NULL DEFAULT 'India',
  role VARCHAR(16) NOT NULL DEFAULT 'user' CHECK (role = 'user'),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brokers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  license_number VARCHAR(60) NOT NULL DEFAULT '',
  department VARCHAR(80) NOT NULL DEFAULT 'Market Operations',
  phone VARCHAR(25) NOT NULL DEFAULT '',
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  role VARCHAR(16) NOT NULL DEFAULT 'broker' CHECK (role = 'broker'),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  symbol VARCHAR(20) NOT NULL UNIQUE,
  sector VARCHAR(80) NOT NULL,
  industry VARCHAR(100) NOT NULL DEFAULT '',
  exchange VARCHAR(20) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  headquarters VARCHAR(120) NOT NULL DEFAULT '',
  ceo VARCHAR(100) NOT NULL DEFAULT '',
  founded_year INT NULL,
  employees INT NULL,
  website VARCHAR(250) NOT NULL DEFAULT '',
  market_cap DOUBLE PRECISION NOT NULL DEFAULT 0,
  isin VARCHAR(20) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  updated_by UUID NULL REFERENCES brokers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  symbol VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  exchange VARCHAR(20) NOT NULL,
  sector VARCHAR(80) NOT NULL DEFAULT 'General',
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  listing_status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (listing_status IN ('active', 'suspended', 'delisted')),
  current_price DOUBLE PRECISION NOT NULL DEFAULT 0,
  previous_close DOUBLE PRECISION NOT NULL DEFAULT 0,
  open_price DOUBLE PRECISION NOT NULL DEFAULT 0,
  day_high DOUBLE PRECISION NOT NULL DEFAULT 0,
  day_low DOUBLE PRECISION NOT NULL DEFAULT 0,
  week52_high DOUBLE PRECISION NOT NULL DEFAULT 0,
  week52_low DOUBLE PRECISION NOT NULL DEFAULT 0,
  change DOUBLE PRECISION NOT NULL DEFAULT 0,
  change_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
  volume BIGINT NOT NULL DEFAULT 0,
  market_cap DOUBLE PRECISION NOT NULL DEFAULT 0,
  pe_ratio DOUBLE PRECISION NULL,
  dividend_yield DOUBLE PRECISION NULL,
  sparkline JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_source VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (data_source IN ('live', 'delayed', 'historical', 'simulated', 'manual')),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  last_price_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID NULL REFERENCES brokers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_id UUID NOT NULL REFERENCES stocks(id) ON DELETE CASCADE,
  symbol VARCHAR(20) NOT NULL,
  price DOUBLE PRECISION NOT NULL,
  previous_close DOUBLE PRECISION NOT NULL DEFAULT 0,
  change DOUBLE PRECISION NOT NULL DEFAULT 0,
  change_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
  volume BIGINT NOT NULL DEFAULT 0,
  open DOUBLE PRECISION NULL,
  high DOUBLE PRECISION NULL,
  low DOUBLE PRECISION NULL,
  data_source VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (data_source IN ('live', 'delayed', 'historical', 'simulated', 'manual')),
  notes VARCHAR(250) NOT NULL DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  recorded_by UUID NULL REFERENCES brokers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS market_indices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  symbol VARCHAR(30) NOT NULL UNIQUE,
  exchange VARCHAR(20) NOT NULL DEFAULT 'NSE',
  category VARCHAR(20) NOT NULL DEFAULT 'benchmark' CHECK (category IN ('benchmark', 'sectoral', 'broad', 'volatility')),
  value DOUBLE PRECISION NOT NULL DEFAULT 0,
  previous_close DOUBLE PRECISION NOT NULL DEFAULT 0,
  open DOUBLE PRECISION NOT NULL DEFAULT 0,
  day_high DOUBLE PRECISION NOT NULL DEFAULT 0,
  day_low DOUBLE PRECISION NOT NULL DEFAULT 0,
  change DOUBLE PRECISION NOT NULL DEFAULT 0,
  change_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  sparkline JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_source VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (data_source IN ('live', 'delayed', 'historical', 'simulated', 'manual')),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID NULL REFERENCES brokers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS market_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_id UUID NULL REFERENCES stocks(id) ON DELETE CASCADE,
  index_id UUID NULL REFERENCES market_indices(id) ON DELETE CASCADE,
  symbol VARCHAR(30) NOT NULL,
  entity_type VARCHAR(10) NOT NULL CHECK (entity_type IN ('stock', 'index')),
  open DOUBLE PRECISION NOT NULL,
  high DOUBLE PRECISION NOT NULL,
  low DOUBLE PRECISION NOT NULL,
  close DOUBLE PRECISION NOT NULL,
  volume BIGINT NOT NULL DEFAULT 0,
  data_source VARCHAR(20) NOT NULL DEFAULT 'historical' CHECK (data_source IN ('live', 'delayed', 'historical', 'simulated', 'manual')),
  date TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (entity_type, symbol, date)
);

CREATE TABLE IF NOT EXISTS watchlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL DEFAULT 'My Watchlist',
  stock_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS news (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(220) NOT NULL,
  summary VARCHAR(500) NOT NULL,
  body TEXT NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'Markets',
  source VARCHAR(120) NOT NULL DEFAULT 'ARTHX Market Desk',
  related_symbols JSONB NOT NULL DEFAULT '[]'::jsonb,
  sentiment VARCHAR(16) NOT NULL DEFAULT 'neutral' CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at TIMESTAMPTZ NULL,
  author_broker_id UUID NULL REFERENCES brokers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES users(id) ON DELETE CASCADE,
  target_audience VARCHAR(16) NOT NULL DEFAULT 'all' CHECK (target_audience IN ('all', 'users', 'brokers', 'single')),
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'announcement' CHECK (type IN ('info', 'market', 'alert', 'announcement', 'maintenance')),
  priority VARCHAR(12) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  read_by JSONB NOT NULL DEFAULT '[]'::jsonb,
  read_at TIMESTAMPTZ NULL,
  created_by UUID NULL REFERENCES brokers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id UUID NULL REFERENCES brokers(id) ON DELETE SET NULL,
  broker_name VARCHAR(120) NOT NULL DEFAULT 'System',
  broker_email VARCHAR(180) NOT NULL DEFAULT '',
  action VARCHAR(20) NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'STATUS_CHANGE', 'PUBLISH', 'UNPUBLISH', 'EXPORT', 'SYNC')),
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(80) NOT NULL DEFAULT '',
  description VARCHAR(500) NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS market_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key VARCHAR(40) NOT NULL UNIQUE DEFAULT 'default',
  market_status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (market_status IN ('open', 'closed', 'pre-open', 'after-hours', 'holiday', 'maintenance')),
  status_message TEXT NOT NULL DEFAULT 'Simulated live market session is open. Connect an external market API key in backend/.env for real exchange feeds.',
  active_data_mode VARCHAR(20) NOT NULL DEFAULT 'simulated' CHECK (active_data_mode IN ('live', 'delayed', 'historical', 'simulated', 'manual')),
  default_currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  exchanges JSONB NOT NULL DEFAULT '[]'::jsonb,
  platform_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  contact_inquiries JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID NULL REFERENCES brokers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stocks_exchange_sector ON stocks(exchange, sector, listing_status);
CREATE INDEX IF NOT EXISTS idx_stocks_change_pct ON stocks(change_percent DESC);
CREATE INDEX IF NOT EXISTS idx_stock_prices_stock_time ON stock_prices(stock_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_market_history_symbol_date ON market_history(symbol, date DESC);
CREATE INDEX IF NOT EXISTS idx_news_status_published ON news(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_active ON notifications(is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_time ON activity_logs(timestamp DESC);

-- Broker-Controlled Trading System & Admin Panel extensions
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;
ALTER TABLE brokers ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone VARCHAR(25) NOT NULL DEFAULT '',
  department VARCHAR(80) NOT NULL DEFAULT 'Platform Governance',
  role VARCHAR(16) NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  token_version INT NOT NULL DEFAULT 0,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  balance DOUBLE PRECISION NOT NULL DEFAULT 1000000.00 CHECK (balance >= 0),
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portfolios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stock_id UUID NOT NULL REFERENCES stocks(id) ON DELETE CASCADE,
  quantity INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  average_buy_price DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (average_buy_price >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, stock_id)
);

CREATE TABLE IF NOT EXISTS broker_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  broker_id UUID NOT NULL REFERENCES brokers(id) ON DELETE RESTRICT,
  assigned_by UUID NULL REFERENCES admins(id) ON DELETE SET NULL,
  notes VARCHAR(250) NOT NULL DEFAULT '',
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_code VARCHAR(40) NOT NULL UNIQUE,
  idempotency_key VARCHAR(100) NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  broker_id UUID NOT NULL REFERENCES brokers(id) ON DELETE RESTRICT,
  stock_id UUID NOT NULL REFERENCES stocks(id) ON DELETE RESTRICT,
  stock_symbol VARCHAR(20) NOT NULL,
  stock_name VARCHAR(150) NOT NULL,
  type VARCHAR(8) NOT NULL CHECK (type IN ('BUY', 'SELL')),
  quantity INT NOT NULL CHECK (quantity > 0),
  execution_price DOUBLE PRECISION NOT NULL CHECK (execution_price >= 0),
  total_amount DOUBLE PRECISION NOT NULL CHECK (total_amount >= 0),
  status VARCHAR(16) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed', 'reversed')),
  note VARCHAR(300) NOT NULL DEFAULT '',
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trading_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key VARCHAR(30) NOT NULL UNIQUE DEFAULT 'default',
  trading_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  enforce_hours BOOLEAN NOT NULL DEFAULT TRUE,
  open_time VARCHAR(5) NOT NULL DEFAULT '09:15',
  close_time VARCHAR(5) NOT NULL DEFAULT '15:30',
  trading_days JSONB NOT NULL DEFAULT '[1,2,3,4,5]'::jsonb,
  timezone VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
  updated_by UUID NULL REFERENCES admins(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portfolios_user ON portfolios(user_id);
CREATE INDEX IF NOT EXISTS idx_assignments_broker ON broker_assignments(broker_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_time ON transactions(user_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_broker_time ON transactions(broker_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_stock_time ON transactions(stock_id, executed_at DESC);

ALTER TABLE admins ADD COLUMN IF NOT EXISTS username VARCHAR(80) UNIQUE;

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS average_buy_price DOUBLE PRECISION NULL;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS cost_basis DOUBLE PRECISION NULL;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS realized_pnl DOUBLE PRECISION NULL;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS realized_pnl_percent DOUBLE PRECISION NULL;
