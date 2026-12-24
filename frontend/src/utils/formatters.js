export function formatCurrency(value, currency = 'INR') {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '₹';
  return `${symbol}${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSignedCurrency(value, currency = 'INR') {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '₹';
  const sign = num > 0 ? '+' : num < 0 ? '-' : '';
  return `${sign}${symbol}${Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value, decimals = 2) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCompact(value, currencyPrefix = '') {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return '—';
  const abs = Math.abs(num);
  if (abs >= 1e12) return `${currencyPrefix}${(num / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${currencyPrefix}${(num / 1e9).toFixed(2)}B`;
  if (abs >= 1e7) return `${currencyPrefix}${(num / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${currencyPrefix}${(num / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${currencyPrefix}${(num / 1e3).toFixed(1)}K`;
  return `${currencyPrefix}${num.toLocaleString('en-IN')}`;
}

export function formatPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0.00%';
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2)}%`;
}

export function formatChange(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0.00';
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2)}`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeTime(value) {
  if (!value) return '—';
  const diffSec = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}
