# ARTHX Roles & Permissions

## User
- View dashboard, stock listings, stock details, charts and historical data.
- View indices, gainers, losers and market news.
- Create, update and remove their own watchlist entries (optional personal feature).
- Update permitted personal profile fields.
- Cannot create, edit or delete shared market/company/stock data.
- Cannot access broker management routes or APIs.

## Broker
- Full CRUD access to stocks, companies, indices, market records and news.
- Manage user and broker accounts.
- Review reports, analytics and activity logs.
- Configure platform settings.

## Security
- Enforce authorization on every protected backend endpoint.
- Validate and sanitize all request data.
- Hash passwords; never store plaintext passwords.
- Record sensitive broker actions in activity logs.
- Do not trust role values submitted by the browser.
