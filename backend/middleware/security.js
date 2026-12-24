export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.removeHeader('X-Powered-By');
  next();
}

const buckets = new Map();

export function rateLimit({ windowMs = 60000, max = 120, message = 'Too many requests. Please slow down.' } = {}) {
  return (req, res, next) => {
    const clientIp = req.headers['cf-connecting-ip'] || req.ip || 'unknown';
    const key = `${clientIp}:${req.baseUrl || ''}`;
    const now = Date.now();
    const record = buckets.get(key);

    if (!record || now > record.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    record.count += 1;
    if (record.count > max) {
      return res.status(429).json({ success: false, message });
    }
    return next();
  };
}
