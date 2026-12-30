import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { ensureDB } from './config/db.js';
import { startMarketLiveFeed } from './services/marketDataService.js';
import { securityHeaders, rateLimit } from './middleware/security.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import brokerRoutes from './routes/brokerRoutes.js';
import stockRoutes from './routes/stockRoutes.js';
import companyRoutes from './routes/companyRoutes.js';
import priceRoutes from './routes/priceRoutes.js';
import indexRoutes from './routes/indexRoutes.js';
import marketRoutes from './routes/marketRoutes.js';
import watchlistRoutes from './routes/watchlistRoutes.js';
import newsRoutes from './routes/newsRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import activityLogRoutes from './routes/activityLogRoutes.js';
import tradingRoutes from './routes/tradingRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

const app = express();

// Respect Cloudflare Tunnel / reverse proxy headers for accurate client IPs
app.set('trust proxy', 1);
app.set('etag', false);

const isVercel = Boolean(process.env.VERCEL);

const allowedOrigins = [
  ...env.clientOrigin.split(',').map((s) => s.trim()).filter(Boolean),
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
    : []),
];

app.use(securityHeaders);
app.use(
  cors({
    origin: env.isProduction
      ? (origin, callback) => {
          if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
          return callback(null, false);
        }
      : true,
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(rateLimit({ windowMs: 60000, max: 1500 }));

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    app: 'ARTHX API',
    database: 'Neon Postgres',
    tagline: 'Smarter Insights. Better Market Visibility.',
    status: 'running',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  if (req.path === '/health') return next();
  try {
    await ensureDB();
    return next();
  } catch (err) {
    return next(err);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/brokers', brokerRoutes);
app.use('/api/stocks', stockRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/prices', priceRoutes);
app.use('/api/indices', indexRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/watchlists', watchlistRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/activity-logs', activityLogRoutes);
app.use('/api/trading', tradingRoutes);
app.use('/api/admin', adminRoutes);

// Serve built ARTHX React frontend on http://localhost:5000 (not used on Vercel)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cfAssetsDir = path.resolve(__dirname, '../frontend/.cloudflare/output/v1/workers/default/assets');
const distAssetsDir = path.resolve(__dirname, '../frontend/dist');
const frontendDir = !isVercel
  ? fs.existsSync(path.join(cfAssetsDir, 'index.html'))
    ? cfAssetsDir
    : fs.existsSync(path.join(distAssetsDir, 'index.html'))
    ? distAssetsDir
    : null
  : null;

if (frontendDir) {
  app.use(express.static(frontendDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(frontendDir, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

async function start() {
  try {
    await ensureDB();
    app.listen(env.port, '0.0.0.0', () => {
      console.log(`ARTHX running on http://localhost:${env.port} (LAN: http://0.0.0.0:${env.port})`);
      if (frontendDir) console.log(`Serving frontend from: ${frontendDir}`);
      startMarketLiveFeed();
    });
  } catch (err) {
    console.error('Failed to start ARTHX API:', err.message);
    process.exit(1);
  }
}

if (!isVercel) {
  start();
}

export default app;
