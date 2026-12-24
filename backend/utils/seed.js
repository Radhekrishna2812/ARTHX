import bcrypt from 'bcryptjs';
import { connectDB, query, closeDB } from '../config/db.js';
import { BROKER_PERMISSIONS } from '../db/mappers.js';

function hashNoise(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function generateSeries(endPrice, days = 90, volatility = 0.022, seedOffset = 1) {
  const points = [];
  let value = endPrice * (0.94 + ((seedOffset * 13) % 12) / 100);
  const now = new Date();
  const baseDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  for (let i = days; i >= 0; i--) {
    const r1 = hashNoise(i * 3.1 + seedOffset * 17.3);
    const r2 = hashNoise(i * 7.7 + seedOffset * 29.1);
    const r3 = hashNoise(i * 11.3 + seedOffset * 5.9);
    const sign = (i + seedOffset) % 2 === 0 ? (r1 > 0.25 ? 1 : -1) : (r1 > 0.3 ? -1 : 1);
    const magnitude = (0.35 + r2 * 0.95) * volatility;
    const drift = ((endPrice - value) / Math.max(1, i + 1)) * 0.12;
    const gap = (r3 - 0.5) * value * volatility * 0.25;
    const open = Math.max(1, value + gap);
    const close = i === 0 ? endPrice : Math.max(1, open * (1 + sign * magnitude) + drift);
    const wickUp = Math.abs(hashNoise(i * 13.7 + seedOffset)) * Math.max(open, close) * volatility * 0.65;
    const wickDn = Math.abs(hashNoise(i * 19.3 + seedOffset * 2)) * Math.min(open, close) * volatility * 0.65;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(0.5, Math.min(open, close) - wickDn);
    const volume = Math.round(1400000 + r2 * 7200000 + (Math.abs(close - open) / Math.max(1, open)) * 90000000);

    points.push({
      date: new Date(baseDay - i * 86400000),
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
    });
    value = close;
  }
  return points;
}

const SAMPLE_COMPANIES = [
  { name: 'Reliance Industries Limited', symbol: 'RELIANCE', sector: 'Energy', industry: 'Diversified Energy & Digital', exchange: 'NSE', headquarters: 'Mumbai, Maharashtra', ceo: 'Mukesh Ambani', foundedYear: 1973, employees: 347000, website: 'https://www.ril.com', marketCap: 19450000000000, isin: 'INE002A01018', description: 'Integrated Indian conglomerate operating across petrochemicals, refining, retail, telecommunications, and renewable energy.', price: 2874.5, prevClose: 2832.1, volume: 6824500, peRatio: 26.4, dividendYield: 0.35, featured: true },
  { name: 'Tata Consultancy Services', symbol: 'TCS', sector: 'Technology', industry: 'IT Services & Consulting', exchange: 'NSE', headquarters: 'Mumbai, Maharashtra', ceo: 'K. Krithivasan', foundedYear: 1968, employees: 601546, website: 'https://www.tcs.com', marketCap: 15120000000000, isin: 'INE467B01029', description: 'Global leader in IT services, digital transformation, cloud engineering, and enterprise consulting solutions.', price: 4186.25, prevClose: 4128.8, volume: 2914000, peRatio: 30.8, dividendYield: 1.42, featured: true },
  { name: 'HDFC Bank Limited', symbol: 'HDFCBANK', sector: 'Banking', industry: 'Private Sector Banking', exchange: 'NSE', headquarters: 'Mumbai, Maharashtra', ceo: 'Sashidhar Jagdishan', foundedYear: 1994, employees: 213527, website: 'https://www.hdfcbank.com', marketCap: 13280000000000, isin: 'INE040A01034', description: 'One of India’s premier private sector banks delivering retail, corporate, treasury, and digital banking services.', price: 1742.4, prevClose: 1756.9, volume: 11420800, peRatio: 18.6, dividendYield: 1.12, featured: true },
  { name: 'Infosys Limited', symbol: 'INFY', sector: 'Technology', industry: 'IT Services & Consulting', exchange: 'NSE', headquarters: 'Bengaluru, Karnataka', ceo: 'Salil Parekh', foundedYear: 1981, employees: 317240, website: 'https://www.infosys.com', marketCap: 7940000000000, isin: 'INE009A01021', description: 'Next-generation digital services and consulting corporation enabling enterprises to navigate cloud and AI transformations.', price: 1912.75, prevClose: 1879.2, volume: 5340200, peRatio: 28.2, dividendYield: 2.04, featured: true },
  { name: 'ICICI Bank Limited', symbol: 'ICICIBANK', sector: 'Banking', industry: 'Private Sector Banking', exchange: 'NSE', headquarters: 'Mumbai, Maharashtra', ceo: 'Sandeep Bakhshi', foundedYear: 1994, employees: 141009, website: 'https://www.icicibank.com', marketCap: 9120000000000, isin: 'INE090A01021', description: 'Leading financial services group offering banking, insurance, asset management, and investment solutions across India.', price: 1294.6, prevClose: 1276.35, volume: 8941000, peRatio: 19.8, dividendYield: 0.77, featured: true },
  { name: 'Bharti Airtel Limited', symbol: 'BHARTIARTL', sector: 'Telecom', industry: 'Wireless Telecommunications', exchange: 'NSE', headquarters: 'New Delhi, India', ceo: 'Gopal Vittal', foundedYear: 1995, employees: 21500, website: 'https://www.airtel.in', marketCap: 9640000000000, isin: 'INE397D01024', description: 'Global communications solutions provider serving mobile, broadband, enterprise connectivity, and digital payments.', price: 1628.9, prevClose: 1598.4, volume: 4215600, peRatio: 48.5, dividendYield: 0.49, featured: true },
  { name: 'Larsen & Toubro Limited', symbol: 'LT', sector: 'Infrastructure', industry: 'Engineering & Construction', exchange: 'BSE', headquarters: 'Mumbai, Maharashtra', ceo: 'S. N. Subrahmanyan', foundedYear: 1938, employees: 53000, website: 'https://www.larsentoubro.com', marketCap: 4980000000000, isin: 'INE018A01030', description: 'Multinational engaged in EPC projects, hi-tech manufacturing, defense engineering, and technology services.', price: 3618.15, prevClose: 3664.7, volume: 1984300, peRatio: 35.1, dividendYield: 0.78, featured: false },
  { name: 'State Bank of India', symbol: 'SBIN', sector: 'Banking', industry: 'Public Sector Banking', exchange: 'BSE', headquarters: 'Mumbai, Maharashtra', ceo: 'Challa Sreenivasulu Setty', foundedYear: 1955, employees: 232296, website: 'https://sbi.co.in', marketCap: 7420000000000, isin: 'INE062A01020', description: 'India’s largest public sector bank serving millions of retail, rural, SME, and corporate customers nationwide.', price: 832.45, prevClose: 845.8, volume: 14820000, peRatio: 10.6, dividendYield: 1.65, featured: true },
  { name: 'Sun Pharmaceutical Industries', symbol: 'SUNPHARMA', sector: 'Healthcare', industry: 'Specialty Pharmaceuticals', exchange: 'NSE', headquarters: 'Mumbai, Maharashtra', ceo: 'Dilip Shanghvi', foundedYear: 1983, employees: 41000, website: 'https://www.sunpharma.com', marketCap: 4410000000000, isin: 'INE044A01036', description: 'Global specialty generic pharmaceutical company developing therapies across dermatology, oncology, and chronic care.', price: 1838.3, prevClose: 1802.5, volume: 2310400, peRatio: 39.2, dividendYield: 0.73, featured: false },
  { name: 'Tata Motors Limited', symbol: 'TATAMOTORS', sector: 'Automotive', industry: 'Automobiles & EV', exchange: 'BSE', headquarters: 'Mumbai, Maharashtra', ceo: 'Shailesh Chandra', foundedYear: 1945, employees: 91000, website: 'https://www.tatamotors.com', marketCap: 3320000000000, isin: 'INE155A01022', description: 'Leading global automobile manufacturer spanning commercial vehicles, passenger cars, EVs, and luxury mobility.', price: 902.15, prevClose: 928.6, volume: 9842300, peRatio: 11.4, dividendYield: 0.66, featured: true },
  { name: 'ITC Limited', symbol: 'ITC', sector: 'Consumer Goods', industry: 'FMCG & Diversified', exchange: 'NSE', headquarters: 'Kolkata, West Bengal', ceo: 'Sanjiv Puri', foundedYear: 1910, employees: 36500, website: 'https://www.itcportal.com', marketCap: 5980000000000, isin: 'INE154A01025', description: 'Diversified Indian conglomerate with strong presence in FMCG, agri-business, paperboards, and specialty packaging.', price: 478.6, prevClose: 471.9, volume: 12194000, peRatio: 28.9, dividendYield: 2.86, featured: false },
  { name: 'Wipro Limited', symbol: 'WIPRO', sector: 'Technology', industry: 'IT Services & Consulting', exchange: 'NSE', headquarters: 'Bengaluru, Karnataka', ceo: 'Srini Pallia', foundedYear: 1945, employees: 234000, website: 'https://www.wipro.com', marketCap: 3040000000000, isin: 'INE075A01022', description: 'Leading technology services and consulting company focused on engineering, cybersecurity, cloud, and AI solutions.', price: 291.4, prevClose: 298.85, volume: 7621400, peRatio: 24.7, dividendYield: 0.34, featured: false },
  { name: 'HCL Technologies Limited', symbol: 'HCLTECH', sector: 'Technology', industry: 'Software & Cloud Services', exchange: 'NSE', headquarters: 'Noida, Uttar Pradesh', ceo: 'C. Vijayakumar', foundedYear: 1976, employees: 219000, website: 'https://www.hcltech.com', marketCap: 5020000000000, isin: 'INE860A01027', description: 'Global technology company delivering digital, engineering, cloud, and enterprise software modernization services.', price: 1852.2, prevClose: 1811.7, volume: 3428700, peRatio: 29.5, dividendYield: 2.81, featured: false },
  { name: 'NTPC Limited', symbol: 'NTPC', sector: 'Energy', industry: 'Power Generation & Renewables', exchange: 'BSE', headquarters: 'New Delhi, India', ceo: 'Gurdeep Singh', foundedYear: 1975, employees: 18700, website: 'https://www.ntpc.co.in', marketCap: 3690000000000, isin: 'INE733E01010', description: 'India’s largest integrated energy utility actively expanding solar, wind, and grid-scale clean power capacity.', price: 380.75, prevClose: 387.4, volume: 10940500, peRatio: 17.3, dividendYield: 2.09, featured: false },
];

const SAMPLE_INDICES = [
  { name: 'NIFTY 50', symbol: 'NIFTY50', exchange: 'NSE', category: 'benchmark', value: 24618.35, previousClose: 24442.8, description: 'Tracks the behavior of a portfolio of 50 largest and most liquid Indian companies on NSE.' },
  { name: 'BSE SENSEX', symbol: 'SENSEX', exchange: 'BSE', category: 'benchmark', value: 81244.7, previousClose: 80731.15, description: 'Benchmark index representing 30 well-established and financially sound companies on BSE.' },
  { name: 'BANK NIFTY', symbol: 'BANKNIFTY', exchange: 'NSE', category: 'sectoral', value: 52894.15, previousClose: 53118.4, description: 'Index of the most liquid and large-capitalized Indian banking stocks traded on NSE.' },
  { name: 'NIFTY IT', symbol: 'NIFTYIT', exchange: 'NSE', category: 'sectoral', value: 43912.6, previousClose: 43198.25, description: 'Captures performance of India’s premier information technology and software export enterprises.' },
  { name: 'NIFTY MIDCAP 100', symbol: 'NIFTYMID100', exchange: 'NSE', category: 'broad', value: 57428.9, previousClose: 57094.3, description: 'Measures the movement of the mid-capitalization segment across diversified industries.' },
  { name: 'NIFTY PHARMA', symbol: 'NIFTYPHARMA', exchange: 'NSE', category: 'sectoral', value: 22984.45, previousClose: 23062.1, description: 'Reflects the performance of leading pharmaceutical and healthcare enterprises.' },
];

const SAMPLE_NEWS = [
  { title: 'Benchmark Indices Edge Higher on Strong Technology and Telecom Momentum', summary: 'Simulated market desk summary highlighting broad-based institutional interest across IT services and telecom leaders.', body: 'Equity benchmarks opened firm and maintained steady intraday momentum as investors rotated into large-cap technology, telecom, and specialty pharmaceutical counters.\n\nNote: Sample platform content seeded for demonstration on ARTHX.', category: 'Markets', source: 'ARTHX Market Desk', sentiment: 'positive', relatedSymbols: ['NIFTY50', 'SENSEX', 'TCS', 'INFY'], status: 'published' },
  { title: 'Enterprise Cloud Demand Continues to Support IT Services Order Pipelines', summary: 'Large-cap technology firms report resilient multi-year digital modernization and AI advisory pipelines.', body: 'Leading Indian software exporters continue to report disciplined margin execution and healthy deal inflows across banking, manufacturing, and retail verticals.\n\nNote: Sample platform content seeded for demonstration on ARTHX.', category: 'Technology', source: 'ARTHX Research', sentiment: 'positive', relatedSymbols: ['TCS', 'INFY', 'HCLTECH', 'WIPRO'], status: 'published' },
  { title: 'Banking Sector Navigates Tight Liquidity Conditions With Steady Credit Quality', summary: 'Private and public sector lenders balance deposit mobilization while maintaining resilient asset quality metrics.', body: 'Indian lenders saw mixed trading activity during the session as treasury desks assessed short-term liquidity trends and credit growth expectations.\n\nNote: Sample platform content seeded for demonstration on ARTHX.', category: 'Banking', source: 'ARTHX Financial Wire', sentiment: 'neutral', relatedSymbols: ['BANKNIFTY', 'HDFCBANK', 'ICICIBANK', 'SBIN'], status: 'published' },
  { title: 'Clean Energy Expansion Accelerates Across Integrated Power Utilities', summary: 'Domestic power producers outline phased solar, wind, and storage capacity additions over the next five years.', body: 'Major energy corporations continue accelerating capital allocation toward renewable generation, grid-scale battery storage, and green hydrogen pilot facilities.\n\nNote: Sample platform content seeded for demonstration on ARTHX.', category: 'Energy', source: 'ARTHX Sector Brief', sentiment: 'positive', relatedSymbols: ['NTPC', 'RELIANCE'], status: 'published' },
  { title: 'Automotive Stocks Witness Selective Profit Booking Ahead of Monthly Volume Updates', summary: 'Market participants await upcoming dispatch figures across passenger vehicles, EVs, and commercial segments.', body: 'Select automotive manufacturers experienced cautious selling ahead of monthly wholesales and retail registration updates.\n\nNote: Sample platform content seeded for demonstration on ARTHX.', category: 'Earnings', source: 'ARTHX Market Desk', sentiment: 'negative', relatedSymbols: ['TATAMOTORS'], status: 'published' },
  { title: 'Exchange Data Transparency Standards Strengthen Market Information Platforms', summary: 'Updated disclosure practices emphasize clear labeling between live, delayed, historical, and simulated market datasets.', body: 'Modern market information platforms increasingly distinguish real-time exchange feeds from delayed snapshots, historical records, and simulated demo environments.\n\nNote: Sample platform content seeded for demonstration on ARTHX.', category: 'Regulation', source: 'ARTHX Governance Desk', sentiment: 'neutral', relatedSymbols: ['NIFTY50', 'SENSEX'], status: 'published' },
];

async function bulkInsertHistory(rows) {
  if (!rows.length) return;
  const cols = '(stock_id, index_id, symbol, entity_type, open, high, low, close, volume, data_source, date)';
  const values = [];
  const placeholders = rows.map((r, i) => {
    const b = i * 11;
    values.push(r.stockId, r.indexId, r.symbol, r.entityType, r.open, r.high, r.low, r.close, r.volume, 'simulated', r.date);
    return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11})`;
  });
  await query(`INSERT INTO market_history ${cols} VALUES ${placeholders.join(',')} ON CONFLICT (entity_type, symbol, date) DO NOTHING`, values);
}

async function seed() {
  await connectDB();
  console.log('Seeding ARTHX Neon Postgres database...');

  const brokerHash = await bcrypt.hash('Broker@123', 12);
  const userHash = await bcrypt.hash('User@123', 12);

  // 1. Brokers
  const primaryBrokerRes = await query(
    `INSERT INTO brokers (name, email, password_hash, license_number, department, phone, permissions, role, status, is_primary)
     VALUES ('Arjun Mehta', 'broker@arthx.market', $1, 'ARTHX-BRK-001', 'Head of Market Operations', '+91 22 4000 1001', $2::jsonb, 'broker', 'active', TRUE)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [brokerHash, JSON.stringify(BROKER_PERMISSIONS)]
  );
  const primaryBrokerId = primaryBrokerRes.rows[0].id;

  await query(
    `INSERT INTO brokers (name, email, password_hash, license_number, department, phone, permissions, role, status, is_primary)
     VALUES ('Neha Sharma', 'ops.broker@arthx.market', $1, 'ARTHX-BRK-002', 'Equities & Data Ops', '+91 22 4000 1002', $2::jsonb, 'broker', 'active', FALSE)
     ON CONFLICT (email) DO NOTHING`,
    [brokerHash, JSON.stringify(['manage_stocks', 'manage_companies', 'manage_prices', 'manage_indices', 'manage_news', 'view_reports'])]
  );

  // 2. Users
  const demoUserRes = await query(
    `INSERT INTO users (name, email, password_hash, phone, country, bio, role, status)
     VALUES ('Riya Patel', 'user@arthx.market', $1, '+91 98200 12345', 'India', 'Tracking Indian benchmark equities and technology sector trends.', 'user', 'active')
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [userHash]
  );
  const demoUserId = demoUserRes.rows[0].id;

  await query(
    `INSERT INTO users (name, email, password_hash, phone, country, bio, role, status)
     VALUES ('Rohan Verma', 'rohan.verma@arthx.market', $1, '+91 98111 67890', 'India', 'Long-term market observer focused on banking and energy.', 'user', 'active')
     ON CONFLICT (email) DO NOTHING`,
    [userHash]
  );

  // 3. Companies, Stocks, Prices, History
  const stockIds = [];
  for (let i = 0; i < SAMPLE_COMPANIES.length; i++) {
    const item = SAMPLE_COMPANIES[i];
    const cRes = await query(
      `INSERT INTO companies (name, symbol, sector, industry, exchange, description, headquarters, ceo, founded_year, employees, website, market_cap, isin, status, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'active',$14)
       ON CONFLICT (symbol) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [item.name, item.symbol, item.sector, item.industry, item.exchange, item.description, item.headquarters, item.ceo, item.foundedYear, item.employees, item.website, item.marketCap, item.isin, primaryBrokerId]
    );
    const companyId = cRes.rows[0].id;
    const change = Number((item.price - item.prevClose).toFixed(2));
    const changePercent = Number(((change / item.prevClose) * 100).toFixed(2));
    const series = generateSeries(item.price, 90, 0.022, i + 1);
    const sparkline = series.slice(-12).map((p) => p.close);
    const highs = series.map((p) => p.high);
    const lows = series.map((p) => p.low);
    const openPrice = Number((item.prevClose * 1.002).toFixed(2));
    const dayHigh = Number((Math.max(item.price, item.prevClose) * 1.008).toFixed(2));
    const dayLow = Number((Math.min(item.price, item.prevClose) * 0.993).toFixed(2));

    const existingStock = await query('SELECT id FROM stocks WHERE symbol = $1 LIMIT 1', [item.symbol]);
    let stockId;
    if (existingStock.rows[0]) {
      stockId = existingStock.rows[0].id;
    } else {
      const sRes = await query(
        `INSERT INTO stocks (company_id, symbol, name, exchange, sector, currency, listing_status,
         current_price, previous_close, open_price, day_high, day_low, week52_high, week52_low,
         change, change_percent, volume, market_cap, pe_ratio, dividend_yield, sparkline, data_source, is_featured, last_price_updated_at, updated_by)
         VALUES ($1,$2,$3,$4,$5,'INR','active',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,'simulated',$20,NOW(),$21)
         RETURNING id`,
        [companyId, item.symbol, item.name, item.exchange, item.sector, item.price, item.prevClose, openPrice, dayHigh, dayLow, Number((Math.max(...highs) * 1.06).toFixed(2)), Number((Math.min(...lows) * 0.88).toFixed(2)), change, changePercent, item.volume, item.marketCap, item.peRatio, item.dividendYield, JSON.stringify(sparkline), item.featured, primaryBrokerId]
      );
      stockId = sRes.rows[0].id;

      await query(
        `INSERT INTO stock_prices (stock_id, symbol, price, previous_close, change, change_percent, volume, open, high, low, data_source, notes, recorded_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'simulated','Seeded sample market snapshot (simulated data)',$11)`,
        [stockId, item.symbol, item.price, item.prevClose, change, changePercent, item.volume, openPrice, dayHigh, dayLow, primaryBrokerId]
      );

      await bulkInsertHistory(series.map((pt) => ({ stockId, indexId: null, symbol: item.symbol, entityType: 'stock', ...pt })));
    }
    stockIds.push(stockId);
  }

  // 4. Market Indices & History
  for (let i = 0; i < SAMPLE_INDICES.length; i++) {
    const idx = SAMPLE_INDICES[i];
    const existingIdx = await query('SELECT id FROM market_indices WHERE symbol = $1 LIMIT 1', [idx.symbol]);
    if (!existingIdx.rows[0]) {
      const change = Number((idx.value - idx.previousClose).toFixed(2));
      const changePercent = Number(((change / idx.previousClose) * 100).toFixed(2));
      const series = generateSeries(idx.value, 90, 0.013, i + 30);
      const sparkline = series.slice(-12).map((p) => p.close);

      const ixRes = await query(
        `INSERT INTO market_indices (name, symbol, exchange, category, value, previous_close, open, day_high, day_low, change, change_percent, description, sparkline, data_source, status, last_updated_at, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,'simulated','active',NOW(),$14)
         RETURNING id`,
        [idx.name, idx.symbol, idx.exchange, idx.category, idx.value, idx.previousClose, Number((idx.previousClose * 1.001).toFixed(2)), Number((Math.max(idx.value, idx.previousClose) * 1.004).toFixed(2)), Number((Math.min(idx.value, idx.previousClose) * 0.996).toFixed(2)), change, changePercent, idx.description, JSON.stringify(sparkline), primaryBrokerId]
      );
      await bulkInsertHistory(series.map((pt) => ({ stockId: null, indexId: ixRes.rows[0].id, symbol: idx.symbol, entityType: 'index', ...pt })));
    }
  }

  // 5. Watchlist
  await query(
    `INSERT INTO watchlists (user_id, name, stock_ids) VALUES ($1, 'Core India Watchlist', $2::jsonb)
     ON CONFLICT (user_id) DO NOTHING`,
    [demoUserId, JSON.stringify(stockIds.slice(0, 4))]
  );

  // 6. News
  const nCount = await query('SELECT COUNT(*)::int AS cnt FROM news');
  if (nCount.rows[0].cnt === 0) {
    const now = Date.now();
    for (let i = 0; i < SAMPLE_NEWS.length; i++) {
      const n = SAMPLE_NEWS[i];
      await query(
        `INSERT INTO news (title, summary, body, category, source, sentiment, related_symbols, status, published_at, author_broker_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10)`,
        [n.title, n.summary, n.body, n.category, n.source, n.sentiment, JSON.stringify(n.relatedSymbols), n.status, new Date(now - i * 3600000 * 6), primaryBrokerId]
      );
    }
  }

  // 7. Notifications
  const notifCount = await query('SELECT COUNT(*)::int AS cnt FROM notifications');
  if (notifCount.rows[0].cnt === 0) {
    const items = [
      { title: 'Welcome to ARTHX Market Information Platform', message: 'Powered by Neon Serverless Postgres! Sample records are labeled SIMULATED until an external live feed is configured.', type: 'announcement', priority: 'medium', target: 'all' },
      { title: 'Data Source Transparency Notice', message: 'Every stock quote and index card displays its provenance badge (LIVE, DELAYED, HISTORICAL, SIMULATED, or MANUAL) along with timestamps.', type: 'market', priority: 'high', target: 'users' },
      { title: 'Broker Desk Reminder: Review Draft Releases', message: 'Verify newly added company disclosures and price entries before marking announcements active for users.', type: 'info', priority: 'low', target: 'brokers' },
    ];
    for (const it of items) {
      await query(
        `INSERT INTO notifications (title, message, type, priority, target_audience, is_active, created_by)
         VALUES ($1,$2,$3,$4,$5,TRUE,$6)`,
        [it.title, it.message, it.type, it.priority, it.target, primaryBrokerId]
      );
    }
  }

  // 8. Market Config
  const exchanges = [
    { code: 'NSE', name: 'National Stock Exchange of India', country: 'India', timezone: 'Asia/Kolkata', openTime: '09:15', closeTime: '15:30', currency: 'INR', status: 'open', description: 'Primary Indian equities exchange hosting NIFTY 50 benchmark constituents.' },
    { code: 'BSE', name: 'Bombay Stock Exchange', country: 'India', timezone: 'Asia/Kolkata', openTime: '09:15', closeTime: '15:30', currency: 'INR', status: 'open', description: 'Asia’s oldest stock exchange hosting the S&P BSE SENSEX index.' },
    { code: 'NASDAQ', name: 'Nasdaq Stock Market', country: 'United States', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00', currency: 'USD', status: 'open', description: 'Global technology and growth equities venue.' },
  ];
  const platformSettings = {
    siteName: 'ARTHX',
    tagline: 'Smarter Insights. Better Market Visibility.',
    supportEmail: 'support@arthx.market',
    allowUserRegistration: true,
    maintenanceMode: false,
    disclaimerText: 'ARTHX is a stock market information and management platform. It does not execute real-money trades or provide investment advice.',
    dataRefreshIntervalSec: 60,
    sessionTimeoutHours: 168,
  };
  await query(
    `INSERT INTO market_configs (key, market_status, status_message, active_data_mode, default_currency, exchanges, platform_settings, updated_by)
     VALUES ('default', 'open', 'Simulated live market session is open. Connect an external market API key in backend/.env for real exchange feeds.', 'simulated', 'INR', $1::jsonb, $2::jsonb, $3)
     ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify(exchanges), JSON.stringify(platformSettings), primaryBrokerId]
  );

  // 9. Activity Log
  const lCount = await query('SELECT COUNT(*)::int AS cnt FROM activity_logs');
  if (lCount.rows[0].cnt === 0) {
    await query(
      `INSERT INTO activity_logs (broker_id, broker_name, broker_email, action, entity_type, entity_id, description)
       VALUES ($1, 'Arjun Mehta', 'broker@arthx.market', 'CREATE', 'system_seed', 'neon-initial', 'Initialized ARTHX Neon Postgres database with clearly labeled simulated market records.')`,
      [primaryBrokerId]
    );
  }

  console.log('ARTHX Neon Postgres seed complete.');
  console.log('Sample Broker Account -> Email: broker@arthx.market | Password: Broker@123');
  console.log('Sample User Account   -> Email: user@arthx.market   | Password: User@123');
  await closeDB();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err);
  await closeDB();
  process.exit(1);
});
