import ExcelJS from 'exceljs';
import { toCsv } from './csvExport.js';

const round2 = (n) => Number((Number(n) || 0).toFixed(2));

const COLORS = {
  headerBg: 'FF0F172A',
  headerText: 'FFFFFFFF',
  subHeaderBg: 'FF1E293B',
  sectionBg: 'FFE2E8F0',
  zebraBg: 'FFF8FAFC',
  border: 'FFCBD5E1',
  profitText: 'FF0F9D58',
  profitBg: 'FFE6F4EA',
  lossText: 'FFD93025',
  lossBg: 'FFFCE8E6',
  mutedText: 'FF64748B',
  accentText: 'FF065F46',
};

const CURRENCY_FMT = '"₹"#,##0.00;-"₹"#,##0.00;"₹"0.00';
const SIGNED_CURRENCY_FMT = '+"₹"#,##0.00;-"₹"#,##0.00;"₹"0.00';
const PERCENT_FMT = '+0.00"%";-0.00"%";0.00"%"';
const INT_FMT = '#,##0';

function applyBorder(cell) {
  cell.border = {
    top: { style: 'thin', color: { argb: COLORS.border } },
    left: { style: 'thin', color: { argb: COLORS.border } },
    bottom: { style: 'thin', color: { argb: COLORS.border } },
    right: { style: 'thin', color: { argb: COLORS.border } },
  };
}

function styleHeaderRow(row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
    cell.font = { bold: true, color: { argb: COLORS.headerText }, size: 10, name: 'Calibri' };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    applyBorder(cell);
  });
}

function stylePnlCell(cell, value, numFmt = SIGNED_CURRENCY_FMT) {
  if (value === null || value === undefined || value === '') {
    cell.value = '';
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    return;
  }
  const num = Number(value);
  cell.value = Number.isFinite(num) ? round2(num) : '';
  cell.numFmt = numFmt;
  cell.alignment = { vertical: 'middle', horizontal: 'right' };
  if (Number.isFinite(num)) {
    if (num > 0) {
      cell.font = { bold: true, color: { argb: COLORS.profitText }, name: 'Calibri', size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.profitBg } };
    } else if (num < 0) {
      cell.font = { bold: true, color: { argb: COLORS.lossText }, name: 'Calibri', size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lossBg } };
    }
  }
}

function formatDateForExport(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function getTxResultLabel(tx) {
  if (tx.type === 'SELL') {
    if (tx.realizedPnl === null || tx.realizedPnl === undefined) return 'COMPLETED';
    if (tx.realizedPnl > 0) return 'PROFIT';
    if (tx.realizedPnl < 0) return 'LOSS';
    return 'BREAK-EVEN';
  }
  if (tx.type === 'BUY') {
    if (tx.unrealizedPnl === null || tx.unrealizedPnl === undefined) return 'OPEN';
    if (tx.unrealizedPnl > 0) return 'UNREALIZED PROFIT';
    if (tx.unrealizedPnl < 0) return 'UNREALIZED LOSS';
    return 'BREAK-EVEN';
  }
  return tx.status || '';
}

function setAutoWidths(sheet, minWidth = 11, maxWidth = 34) {
  sheet.columns.forEach((col) => {
    let best = minWidth;
    col.eachCell({ includeEmpty: false }, (cell) => {
      const val = cell.value;
      const len = val === null || val === undefined ? 0 : String(val).length;
      if (len + 3 > best) best = Math.min(maxWidth, len + 3);
    });
    col.width = best;
  });
}

export function buildPnlCsv(report, section = 'transactions') {
  const key = String(section || 'transactions').toLowerCase();

  if (key === 'stocks') {
    return toCsv(report.stockSummary || [], [
      { label: 'Symbol', key: 'symbol' },
      { label: 'Stock Name', key: 'name' },
      { label: 'Status', key: 'status' },
      { label: 'BUY Trades', key: 'buyCount' },
      { label: 'SELL Trades', key: 'sellCount' },
      { label: 'Bought Qty', key: 'boughtQty' },
      { label: 'Sold Qty', key: 'soldQty' },
      { label: 'Open Qty', key: 'openQty' },
      { label: 'Current Price (INR)', key: 'currentPrice' },
      { label: 'Total Bought Value (INR)', key: 'totalBoughtAmount' },
      { label: 'Total Sold Value (INR)', key: 'totalSoldAmount' },
      { label: 'Cost Basis Sold (INR)', key: 'costBasisSold' },
      { label: 'Open Invested Value (INR)', key: 'investedValue' },
      { label: 'Open Current Value (INR)', key: 'currentValue' },
      { label: 'Realized P&L (INR)', key: 'realizedPnl' },
      { label: 'Realized P&L %', key: 'realizedPnlPercent' },
      { label: 'Unrealized P&L (INR)', key: 'unrealizedPnl' },
      { label: 'Unrealized P&L %', key: 'unrealizedPnlPercent' },
      { label: 'Net Total P&L (INR)', key: 'totalPnl' },
      { label: 'Net Total P&L %', key: 'totalPnlPercent' },
    ]);
  }

  if (key === 'users') {
    return toCsv(report.userSummary || [], [
      { label: 'User Name', key: 'userName' },
      { label: 'Assigned Broker', key: 'brokerName' },
      { label: 'Total Trades', key: 'totalTrades' },
      { label: 'BUY Trades', key: 'buyCount' },
      { label: 'SELL Trades', key: 'sellCount' },
      { label: 'Total Bought Value (INR)', key: 'totalBoughtAmount' },
      { label: 'Total Sold Value (INR)', key: 'totalSoldAmount' },
      { label: 'Cost Basis Sold (INR)', key: 'totalCostBasisSold' },
      { label: 'Open Invested Value (INR)', key: 'investedValue' },
      { label: 'Open Current Value (INR)', key: 'currentValue' },
      { label: 'Realized P&L (INR)', key: 'realizedPnl' },
      { label: 'Realized P&L %', key: 'realizedPnlPercent' },
      { label: 'Unrealized P&L (INR)', key: 'unrealizedPnl' },
      { label: 'Unrealized P&L %', key: 'unrealizedPnlPercent' },
      { label: 'Net Total P&L (INR)', key: 'totalPnl' },
      { label: 'Net Total P&L %', key: 'totalPnlPercent' },
      { label: 'Winning Sells', key: 'winningSells' },
      { label: 'Losing Sells', key: 'losingSells' },
      { label: 'Win Rate %', key: 'winRate' },
    ]);
  }

  return toCsv(report.transactions || [], [
    { label: 'TX Code', key: 'transactionCode' },
    { label: 'Date & Time (IST)', value: (tx) => formatDateForExport(tx.executedAt) },
    { label: 'User', key: 'userName' },
    { label: 'Broker', key: 'brokerName' },
    { label: 'Stock Symbol', key: 'stockSymbol' },
    { label: 'Stock Name', key: 'stockName' },
    { label: 'Type', key: 'type' },
    { label: 'Status', key: 'status' },
    { label: 'Quantity', key: 'quantity' },
    { label: 'Execution Price (INR)', key: 'executionPrice' },
    { label: 'Total Amount (INR)', key: 'totalAmount' },
    { label: 'Avg Buy Price (INR)', value: (tx) => (tx.averageBuyPrice ?? '') },
    { label: 'Cost Basis (INR)', value: (tx) => (tx.costBasis ?? '') },
    { label: 'Current Price (INR)', value: (tx) => (tx.currentPrice ?? '') },
    { label: 'Realized P&L (INR)', value: (tx) => (tx.type === 'SELL' ? tx.realizedPnl ?? '' : '') },
    { label: 'Realized P&L %', value: (tx) => (tx.type === 'SELL' ? tx.realizedPnlPercent ?? '' : '') },
    { label: 'Unrealized P&L (INR)', value: (tx) => (tx.type === 'BUY' ? tx.unrealizedPnl ?? '' : '') },
    { label: 'Unrealized P&L %', value: (tx) => (tx.type === 'BUY' ? tx.unrealizedPnlPercent ?? '' : '') },
    { label: 'Result', value: getTxResultLabel },
    { label: 'Note', key: 'note' },
  ]);
}

export async function buildPnlWorkbookBuffer(report, meta = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ARTHX Admin Console';
  wb.created = new Date();

  const s = report.summary || {};
  const filters = meta.filters || {};

  // Sheet 1: Summary
  const summarySheet = wb.addWorksheet('Summary', {
    views: [{ showGridLines: true }],
  });
  summarySheet.mergeCells('A1:D1');
  const titleCell = summarySheet.getCell('A1');
  titleCell.value = 'ARTHX — Stock BUY / SELL Profit & Loss Report';
  titleCell.font = { bold: true, size: 15, color: { argb: COLORS.headerText }, name: 'Calibri' };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summarySheet.getRow(1).height = 34;

  summarySheet.addRow([]);
  const metaRows = [
    ['Generated At (IST)', formatDateForExport(new Date())],
    ['Generated By', meta.adminName || 'Admin'],
    ['Stock Filter', filters.stock || 'All Stocks'],
    ['Trade Type Filter', filters.type || 'BUY & SELL'],
    ['Broker Filter', filters.brokerLabel || 'All Brokers'],
    ['User Filter', filters.userLabel || 'All Users'],
    ['Date Range', filters.from || filters.to ? `${filters.from || 'Start'} to ${filters.to || 'Present'}` : 'All Time'],
  ];
  for (const [label, val] of metaRows) {
    const r = summarySheet.addRow([label, val]);
    r.getCell(1).font = { bold: true, color: { argb: COLORS.mutedText }, name: 'Calibri', size: 10 };
    r.getCell(2).font = { bold: false, name: 'Calibri', size: 10 };
    r.height = 19;
  }

  summarySheet.addRow([]);
  const kpiHeader = summarySheet.addRow(['Metric', 'Value', 'Percentage / Detail']);
  styleHeaderRow(kpiHeader);

  const kpiData = [
    ['Total Trades (Filtered)', s.totalTrades || 0, INT_FMT, `${s.buyCount || 0} BUY / ${s.sellCount || 0} SELL`],
    ['Total BUY Value', s.totalBoughtAmount || 0, CURRENCY_FMT, `${s.buyCount || 0} buy order(s)`],
    ['Total SELL Value', s.totalSoldAmount || 0, CURRENCY_FMT, `${s.sellCount || 0} sell order(s)`],
    ['Total Cost Basis Sold', s.totalCostBasisSold || 0, CURRENCY_FMT, 'Weighted avg buy cost of sold shares'],
    ['Realized Profit / Loss (SELLs)', s.realizedPnl || 0, 'PNL_CURRENCY', s.realizedPnlPercent || 0],
    ['Unrealized Profit / Loss (Open Holdings)', s.unrealizedPnl || 0, 'PNL_CURRENCY', s.unrealizedPnlPercent || 0],
    ['Net Total Profit / Loss', s.totalPnl || 0, 'PNL_CURRENCY', s.totalPnlPercent || 0],
    ['Open Invested Value', s.investedValue || 0, CURRENCY_FMT, 'Across active holdings'],
    ['Open Current Value', s.currentValue || 0, CURRENCY_FMT, 'Marked to current price'],
    ['Winning SELL Trades', s.winningSells || 0, INT_FMT, `${s.losingSells || 0} losing / ${s.breakEvenSells || 0} break-even`],
    ['SELL Win Rate', s.winRate || 0, '0.00"%"', 'Winning SELLs / Total SELLs'],
  ];

  kpiData.forEach(([label, val, fmt, detail], i) => {
    const row = summarySheet.addRow([label, val, detail]);
    row.height = 22;
    row.getCell(1).font = { bold: true, name: 'Calibri', size: 10 };
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
    if (i % 2 === 1) {
      row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebraBg } };
    }
    if (fmt === 'PNL_CURRENCY') {
      stylePnlCell(row.getCell(2), val, SIGNED_CURRENCY_FMT);
      stylePnlCell(row.getCell(3), detail, PERCENT_FMT);
    } else {
      row.getCell(2).value = val;
      row.getCell(2).numFmt = fmt;
      row.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(3).alignment = { vertical: 'middle', horizontal: 'left' };
      row.getCell(3).font = { color: { argb: COLORS.mutedText }, name: 'Calibri', size: 9.5 };
    }
    row.eachCell((cell) => applyBorder(cell));
  });

  summarySheet.getColumn(1).width = 38;
  summarySheet.getColumn(2).width = 22;
  summarySheet.getColumn(3).width = 34;
  summarySheet.getColumn(4).width = 16;

  // Sheet 2: Transactions P&L
  const txSheet = wb.addWorksheet('Transactions P&L', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const txHeaders = [
    'TX Code',
    'Date & Time (IST)',
    'User',
    'Broker',
    'Symbol',
    'Stock Name',
    'Type',
    'Qty',
    'Exec Price',
    'Total Amount',
    'Avg Buy Price',
    'Cost Basis',
    'Current Price',
    'Realized P&L',
    'Realized %',
    'Unrealized P&L',
    'Unrealized %',
    'Result',
    'Note',
  ];
  styleHeaderRow(txSheet.addRow(txHeaders));

  (report.transactions || []).forEach((tx, idx) => {
    const isSell = tx.type === 'SELL';
    const isBuy = tx.type === 'BUY';
    const row = txSheet.addRow([
      tx.transactionCode,
      formatDateForExport(tx.executedAt),
      tx.userName,
      tx.brokerName,
      tx.stockSymbol,
      tx.stockName,
      tx.type,
      Number(tx.quantity || 0),
      Number(tx.executionPrice || 0),
      Number(tx.totalAmount || 0),
      tx.averageBuyPrice ?? '',
      tx.costBasis ?? '',
      tx.currentPrice ?? '',
      isSell ? tx.realizedPnl ?? '' : '',
      isSell ? tx.realizedPnlPercent ?? '' : '',
      isBuy ? tx.unrealizedPnl ?? '' : '',
      isBuy ? tx.unrealizedPnlPercent ?? '' : '',
      getTxResultLabel(tx),
      tx.note || '',
    ]);
    row.height = 20;
    if (idx % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebraBg } };
      });
    }
    row.getCell(7).font = {
      bold: true,
      color: { argb: isBuy ? COLORS.profitText : COLORS.lossText },
      name: 'Calibri',
      size: 10,
    };
    row.getCell(7).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(8).numFmt = INT_FMT;
    [9, 10, 11, 12, 13].forEach((c) => {
      if (row.getCell(c).value !== '') row.getCell(c).numFmt = CURRENCY_FMT;
    });
    stylePnlCell(row.getCell(14), isSell ? tx.realizedPnl : null, SIGNED_CURRENCY_FMT);
    stylePnlCell(row.getCell(15), isSell ? tx.realizedPnlPercent : null, PERCENT_FMT);
    stylePnlCell(row.getCell(16), isBuy ? tx.unrealizedPnl : null, SIGNED_CURRENCY_FMT);
    stylePnlCell(row.getCell(17), isBuy ? tx.unrealizedPnlPercent : null, PERCENT_FMT);
    row.getCell(18).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(18).font = { bold: true, size: 9, name: 'Calibri' };
    row.eachCell((cell) => applyBorder(cell));
  });

  if ((report.transactions || []).length > 0) {
    const totals = txSheet.addRow([
      'TOTAL',
      '',
      '',
      '',
      '',
      '',
      `${s.buyCount || 0}B / ${s.sellCount || 0}S`,
      '',
      '',
      round2((s.totalBoughtAmount || 0) + (s.totalSoldAmount || 0)),
      '',
      s.totalCostBasisSold || 0,
      '',
      s.realizedPnl || 0,
      s.realizedPnlPercent || 0,
      s.unrealizedPnl || 0,
      s.unrealizedPnlPercent || 0,
      'NET',
      '',
    ]);
    totals.height = 23;
    totals.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.sectionBg } };
      cell.font = { bold: true, name: 'Calibri', size: 10 };
      applyBorder(cell);
    });
    totals.getCell(10).numFmt = CURRENCY_FMT;
    totals.getCell(12).numFmt = CURRENCY_FMT;
    stylePnlCell(totals.getCell(14), s.realizedPnl || 0, SIGNED_CURRENCY_FMT);
    stylePnlCell(totals.getCell(15), s.realizedPnlPercent || 0, PERCENT_FMT);
    stylePnlCell(totals.getCell(16), s.unrealizedPnl || 0, SIGNED_CURRENCY_FMT);
    stylePnlCell(totals.getCell(17), s.unrealizedPnlPercent || 0, PERCENT_FMT);
  }
  txSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: txHeaders.length },
  };
  setAutoWidths(txSheet, 11, 30);

  // Sheet 3: By Stock
  const stockSheet = wb.addWorksheet('By Stock', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const stockHeaders = [
    'Symbol',
    'Stock Name',
    'Status',
    'BUY Trades',
    'SELL Trades',
    'Bought Qty',
    'Sold Qty',
    'Open Qty',
    'Current Price',
    'Bought Value',
    'Sold Value',
    'Cost Basis Sold',
    'Open Invested',
    'Open Value',
    'Realized P&L',
    'Realized %',
    'Unrealized P&L',
    'Unrealized %',
    'Net Total P&L',
    'Net %',
  ];
  styleHeaderRow(stockSheet.addRow(stockHeaders));

  (report.stockSummary || []).forEach((st, idx) => {
    const row = stockSheet.addRow([
      st.symbol,
      st.name,
      st.status,
      st.buyCount,
      st.sellCount,
      st.boughtQty,
      st.soldQty,
      st.openQty,
      st.currentPrice,
      st.totalBoughtAmount,
      st.totalSoldAmount,
      st.costBasisSold,
      st.investedValue,
      st.currentValue,
      st.realizedPnl,
      st.realizedPnlPercent,
      st.unrealizedPnl,
      st.unrealizedPnlPercent,
      st.totalPnl,
      st.totalPnlPercent,
    ]);
    row.height = 20;
    if (idx % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebraBg } };
      });
    }
    [4, 5, 6, 7, 8].forEach((c) => { row.getCell(c).numFmt = INT_FMT; });
    [9, 10, 11, 12, 13, 14].forEach((c) => { row.getCell(c).numFmt = CURRENCY_FMT; });
    stylePnlCell(row.getCell(15), st.realizedPnl, SIGNED_CURRENCY_FMT);
    stylePnlCell(row.getCell(16), st.realizedPnlPercent, PERCENT_FMT);
    stylePnlCell(row.getCell(17), st.unrealizedPnl, SIGNED_CURRENCY_FMT);
    stylePnlCell(row.getCell(18), st.unrealizedPnlPercent, PERCENT_FMT);
    stylePnlCell(row.getCell(19), st.totalPnl, SIGNED_CURRENCY_FMT);
    stylePnlCell(row.getCell(20), st.totalPnlPercent, PERCENT_FMT);
    row.eachCell((cell) => applyBorder(cell));
  });
  stockSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: stockHeaders.length },
  };
  setAutoWidths(stockSheet, 11, 28);

  // Sheet 4: By User
  const userSheet = wb.addWorksheet('By User', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const userHeaders = [
    'User Name',
    'Assigned Broker',
    'Total Trades',
    'BUY Trades',
    'SELL Trades',
    'Bought Value',
    'Sold Value',
    'Cost Basis Sold',
    'Open Invested',
    'Open Value',
    'Realized P&L',
    'Realized %',
    'Unrealized P&L',
    'Unrealized %',
    'Net Total P&L',
    'Net %',
    'Win Rate %',
  ];
  styleHeaderRow(userSheet.addRow(userHeaders));

  (report.userSummary || []).forEach((u, idx) => {
    const row = userSheet.addRow([
      u.userName,
      u.brokerName || 'Unassigned',
      u.totalTrades,
      u.buyCount,
      u.sellCount,
      u.totalBoughtAmount,
      u.totalSoldAmount,
      u.totalCostBasisSold,
      u.investedValue,
      u.currentValue,
      u.realizedPnl,
      u.realizedPnlPercent,
      u.unrealizedPnl,
      u.unrealizedPnlPercent,
      u.totalPnl,
      u.totalPnlPercent,
      u.winRate,
    ]);
    row.height = 20;
    if (idx % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebraBg } };
      });
    }
    [3, 4, 5].forEach((c) => { row.getCell(c).numFmt = INT_FMT; });
    [6, 7, 8, 9, 10].forEach((c) => { row.getCell(c).numFmt = CURRENCY_FMT; });
    stylePnlCell(row.getCell(11), u.realizedPnl, SIGNED_CURRENCY_FMT);
    stylePnlCell(row.getCell(12), u.realizedPnlPercent, PERCENT_FMT);
    stylePnlCell(row.getCell(13), u.unrealizedPnl, SIGNED_CURRENCY_FMT);
    stylePnlCell(row.getCell(14), u.unrealizedPnlPercent, PERCENT_FMT);
    stylePnlCell(row.getCell(15), u.totalPnl, SIGNED_CURRENCY_FMT);
    stylePnlCell(row.getCell(16), u.totalPnlPercent, PERCENT_FMT);
    row.getCell(17).numFmt = '0.00"%"';
    row.eachCell((cell) => applyBorder(cell));
  });
  userSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: userHeaders.length },
  };
  setAutoWidths(userSheet, 11, 28);

  return wb.xlsx.writeBuffer();
}
