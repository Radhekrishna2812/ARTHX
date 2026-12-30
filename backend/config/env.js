import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be defined in production');
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'arthx_dev_secret_change_me_in_production_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  marketDataProvider: (process.env.MARKET_DATA_API_PROVIDER || 'none').toLowerCase().trim(),
  marketDataApiUrl: process.env.MARKET_DATA_API_URL || '',
  marketDataApiKey: process.env.MARKET_DATA_API_KEY || '',
  marketDataCacheTtlMs: Number(process.env.MARKET_DATA_CACHE_TTL_MS) || 15000,
  marketDataSyncIntervalMs: Math.max(5000, Number(process.env.MARKET_DATA_SYNC_INTERVAL_MS) || 15000),
  marketLiveFluctuation: String(process.env.MARKET_LIVE_FLUCTUATION ?? 'true').toLowerCase() !== 'false',
  marketTickIntervalMs: Math.max(3000, Number(process.env.MARKET_TICK_INTERVAL_MS) || 5000),
};
