# Suggested MongoDB Collections

- `users`: name, email, passwordHash, status, createdAt
- `brokers`: name, email, passwordHash, permissions, status, createdAt
- `companies`: name, symbol, sector, exchange, description
- `stocks`: companyId, symbol, exchange, currency, listingStatus
- `stock_prices`: stockId, price, change, changePercent, volume, recordedAt
- `market_indices`: name, symbol, value, change, changePercent
- `market_history`: stockId/indexId, open, high, low, close, volume, date
- `watchlists`: userId, name, stockIds
- `news`: title, summary, body, source, publishedAt, status
- `notifications`: userId, title, message, readAt
- `activity_logs`: brokerId, action, entityType, entityId, timestamp
