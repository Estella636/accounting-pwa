// ★ 替換為你部署 GAS Web App 後取得的 /exec 網址
const API_URL = 'https://script.google.com/macros/s/AKfycbwxgb3bAluZd7N1Mg8q4rrE-JfL3sOp7TxDyD44ccLosoQyfXekY5qXRSvMB1ILtWI8fg/exec';
const STORAGE_TOKEN_KEY = 'acct_token_v1';

const DEFAULT_BANK_NAMES = {
  BANK_1: '玉山銀行', BANK_2: '中國信託', BANK_3: '彰化銀行', BANK_4: '永豐大戶',
  BANK_5: '華南銀行', BANK_6: '台新銀行', BANK_7: '元大銀行', BANK_8: '中華郵局'
};
const DEFAULT_PREPAID_NAMES = { CARD_T_1: 'TPASS', CARD_T_2: 'iCASH', CARD_T_3: '會員卡片', CARD_T_4: '儲值卡 4' };
const DEFAULT_JOB_NAMES = { JOB1: '樂聚多', JOB2: '吉豚屋', JOB3: '青花驕' };

const state = {
  token: localStorage.getItem(STORAGE_TOKEN_KEY) || '',
  month: new Date().toISOString().slice(0, 7),
  data: null,
  showAllBanks: false,
  activeAssetTab: 'banks',
  fxRates: { TWD: 1, USD: 32.5, JPY: 0.21, EUR: 35.0 }
};

const $ = (id) => document.getElementById(id);
const fmtTwd = (n) => 'NT$ ' + Math.round(Number(n || 0)).toLocaleString('zh-Hant');
const fmtDiff = (v) => v === null || v === undefined ? '無基準' : (v >= 0 ? '+' : '') + fmtTwd(v);

function getDisplayAccountName(acc) {
  const id = acc.id || acc.AccountId || '';
  return DEFAULT_BANK_NAMES[id] || DEFAULT_PREPAID_NAMES[id] || acc.name || acc.Name || id;
}
function getDisplayJobName(jobId) { return DEFAULT_JOB_NAMES[jobId] || jobId; }

async function apiCall(action, payload = {}) {
  const body = Object.assign({ action, token: state.token }, payload);
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  const json = await res.json();
  if (!json.ok) {
    if (json.code === 401) logout();
    throw new Error(json.error || 'API 請求失敗');
  }
  return json.data;
}

async function fetchLatestFxRates() {
  state.fxRates.USD = Number(state.data?.usdRate || 32.5);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/TWD');
    const json = await res.json();
    if (json && json.result === 'success' && json.rates) {
      if (json.rates.USD) state.fxRates.USD = Number((1 / json.rates.USD).toFixed(2));
      if (json.rates.JPY) state.fxRates.JPY = Number((1 / json.rates.JPY).toFixed(4));
      if (json.rates.EUR) state.fxRates.EUR = Number((1 / json.rates.EUR).toFixed(2));
    }
  } catch (_) {}
}

function setLoginMessage(msg, isSuccess = false) {
  const el = $('loginError');
  el.textContent = msg;
  el.classList.toggle('success', isSuccess);
}
function logout() {
  localStorage.removeItem(STORAGE_TOKEN_KEY);
  state.token = '';
  $('appShell').classList.add('hidden');
  $('loginView').classList.remove('hidden');
}

async function initApp() {
  $('loginView').classList.add('hidden');
  $('appShell').classList.remove('hidden');
  $('monthPicker').value = state.month;
  $('txDate').value = new Date().toISOString().slice(0, 10);
  await loadBootstrap();
  await fetchLatestFxRates();
}
async function loadBootstrap() {
  state.data = await apiCall('bootstrap', { month: state.month });
  renderAll();
}

function renderAll() {
  renderHome();
  renderTransactions();
  renderAssets();
  renderWorkCalendar();
  renderReport();
  populateTxFormOptions();
  syncFxRateInput();
}

function renderHome() {
  const h = state.data.home;
  const incPct = h.incomeTargetTwd ? Math.min(100, Math.round((h.incomeActualTwd / h.incomeTargetTwd) * 100)) : 0;
  const expPct = h.expenseBudgetTwd ? Math.min(100, Math.round((h.expenseActualTwd / h.expenseBudgetTwd) * 100)) : 0;

  $('homeIncomePct').textContent = incPct + '%';
  $('homeIncomeBar').style.width = incPct + '%';
  $('homeIncomeActual').textContent = fmtTwd(h.incomeActualTwd);
  $('homeIncomeTarget').textContent = fmtTwd(h.incomeTargetTwd);

  $('homeExpensePct').textContent = expPct + '%';
  $('homeExpenseBar').style.width = expPct + '%';
  $('homeExpenseActual').textContent = fmtTwd(h.expenseActualTwd);
  $('homeExpenseBudget').textContent = fmtTwd(h.expenseBudgetTwd);

  const cmp = h.prevComparison;
  const snaps = state.data.snapshots || [];
  $('snapshotHint').textContent = snaps.length ? `快照 ${snaps.length} 筆` : '尚無快照';
  $('cmpIncome').textContent = fmtDiff(cmp.incomeDiffTwd);
  $('cmpExpense').textContent = fmtDiff(cmp.expenseDiffTwd);
  $('cmpNetWorth').textContent = cmp.netWorthDiffTwd === null ? '無快照' : fmtDiff(cmp.netWorthDiffTwd);

  const banks = state.showAllBanks ? h.banks : h.banks.slice(0, 4);
  $('homeBanksList').innerHTML = banks.map(b => `
    <div class="list-row">
      <div><strong>${getDisplayAccountName(b)}</strong><div class="muted">本期 ${b.currentMonthDelta >= 0 ? '+' : ''}${Math.round(b.currentMonthDelta).toLocaleString()}｜前期 ${b.pctVsPrev >= 0 ? '+' : ''}${b.pctVsPrev}%</div></div>
      <strong>${fmtTwd(b.balance)}</strong>
    </div>
  `).join('');

  $('homeTaxJobs').innerHTML = h.taxSalary.jobs.map(j => `
    <div class="list-row"><span>${getDisplayJobName(j.id)}（本期 ${fmtTwd(j.currentMonth)}）</span><strong>累計 ${fmtTwd(j.ytd)}</strong></div>
  `).join('');
  $('homeTaxTotal').textContent = fmtTwd(h.taxSalary.totalYtd);

  const usdRate = Number(state.data.usdRate || 32.5);
  const byCat = {};
  (state.data.recentTransactions || []).forEach(tx => {
    if (String(tx.Date || '').slice(0, 7) !== state.month || tx.Type === 'PREPAID_LOG') return;
    const fx = tx.Currency === 'USD' ? Number(tx.FxRate || usdRate) : 1;
    if (tx.Type === 'EXPENSE') {
      const cat = tx.Category || '未分類';
      byCat[cat] = (byCat[cat] || 0) + Number(tx.Amount || 0) * fx;
    } else if (tx.Type === 'DEBT_REPAY' && Number(tx.Interest || 0) > 0) {
      byCat['債務利息'] = (byCat['債務利息'] || 0) + Number(tx.Interest || 0) * fx;
    }
  });
  const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  $('homeCategorySpend').innerHTML = catRows.length
    ? catRows.map(([k, v]) => `<div class="list-row"><span>${k}</span><strong>${fmtTwd(v)}</strong></div>`).join('')
    : '<div class="muted">本月尚無開銷紀錄</div>';
}

function renderTransactions() {
  const q = ($('txSearch').value || '').trim().toLowerCase();
  const list = (state.data.recentTransactions || []).filter(tx => {
    if (!q) return true;
    return [tx.Category, tx.SubCategory, tx.Tags, tx.Note, tx.Type].join(' ').toLowerCase().includes(q);
  });
  $('txList').innerHTML = list.map(tx => {
    const badge = tx.Type === 'PREPAID_LOG' ? '<span class="badge">僅紀錄不扣款</span>' : '';
    return `
      <div class="list-row">
        <div><strong>${tx.Category || tx.Type}</strong> ${tx.SubCategory ? '· ' + tx.SubCategory : ''} ${badge}<div class="muted">${String(tx.Date).slice(0, 10)} ${tx.Tags || ''} ${tx.Note || ''}</div></div>
        <strong>${tx.Currency || 'TWD'} ${Number(tx.Amount || 0).toLocaleString()}</strong>
      </div>
    `;
  }).join('') || '<div class="muted">尚無紀錄</div>';
}

function renderAssets() {
  const s = state.data.assetsSummary || {};
  const d11 = s.day11Comparison || {};
  $('kpiCash').textContent = fmtTwd(s.cashTwd);
  $('kpiDeposit').textContent = fmtTwd(s.depositTwd);
  $('kpiFx').textContent = fmtTwd(s.fxBankTwd);
  $('kpiCashDiff').textContent = 'vs 11日: ' + fmtDiff(d11.cashDiff);
  $('kpiDepositDiff').textContent = 'vs 11日: ' + fmtDiff(d11.depositDiff);
  $('kpiFxDiff').textContent = 'vs 11日: ' + fmtDiff(d11.fxDiff);

  const accs = state.data.accounts || [];
  const banks = accs.filter(a => a.type === 'BANK');
  const cardsAndCash = accs.filter(a => a.type !== 'BANK');

  $('atab-banks').innerHTML = `
    <div class="metric-row"><span>銀行總資產</span><strong>${fmtTwd(banks.reduce((sum, b) => sum + Number(b.balance || 0), 0))}</strong></div>
    ${banks.map(b => `
      <div class="list-row">
        <div><strong>${getDisplayAccountName(b)}</strong> ${b.isDeposit ? '<span class="badge">定存</span>' : ''}<div class="muted">本期 ${b.currentMonthDelta >= 0 ? '+' : ''}${Math.round(b.currentMonthDelta).toLocaleString()}</div></div>
        <strong>${b.currency} ${Number(b.balance || 0).toLocaleString()}</strong>
      </div>
    `).join('')}
  `;

  $('atab-cards').innerHTML = cardsAndCash.map(a => `
    <div class="list-row"><span>${getDisplayAccountName(a)} <small class="muted">(${a.type})</small></span><strong>${a.currency} ${Number(a.balance || 0).toLocaleString()}</strong></div>
  `).join('');

  const debts = state.data.debts || [];
  const twdRem = debts.filter(d => d.Currency !== 'USD' && String(d.IsCompleted || '').toUpperCase() !== 'TRUE').reduce((sum, d) => sum + Number(d.RemainingPrincipal || 0), 0);
  const twdPaid = debts.filter(d => d.Currency !== 'USD').reduce((sum, d) => sum + Number(d.paidCurMonth || 0), 0);
  const usdRem = debts.filter(d => d.Currency === 'USD' && String(d.IsCompleted || '').toUpperCase() !== 'TRUE').reduce((sum, d) => sum + Number(d.RemainingPrincipal || 0), 0);
  const usdPaid = debts.filter(d => d.Currency === 'USD').reduce((sum, d) => sum + Number(d.paidCurMonth || 0), 0);

  $('atab-debts').innerHTML = `
    <div class="grid-2">
      <div class="mini-box"><small>TWD 本月還款 / 剩餘</small><strong>${twdPaid.toLocaleString()} / ${twdRem.toLocaleString()}</strong></div>
      <div class="mini-box"><small>USD 本月還款 / 剩餘</small><strong>${usdPaid.toLocaleString()} / ${usdRem.toLocaleString()}</strong></div>
    </div>
    ${debts.map(d => {
      const done = String(d.IsCompleted || '').toUpperCase() === 'TRUE';
      return `
        <div class="list-row clickable" data-debt-id="${d.DebtId}">
          <div><strong>${d.Name}</strong> ${done ? '<span class="badge done">已完結</span>' : ''}<div class="muted">本月已還 ${Number(d.paidCurMonth || 0).toLocaleString()}｜目標 ${Number(d.MonthlyTarget || 0).toLocaleString()}</div></div>
          <strong>${d.Currency} ${Number(d.RemainingPrincipal || 0).toLocaleString()}</strong>
        </div>
      `;
    }).join('')}
  `;
  $('atab-debts').querySelectorAll('.list-row[data-debt-id]').forEach(el => {
    el.addEventListener('click', () => openDebtDetail(el.dataset.debtId));
  });

  const invs = state.data.investments || [];
  const ins = state.data.insurance || [];
  $('atab-invest').innerHTML = `
    <div class="grid-3">
      <div class="mini-box"><small>投資淨值</small><strong>${fmtTwd(s.investNetTwd)}</strong></div>
      <div class="mini-box"><small>投資市值</small><strong>${fmtTwd(s.investMarketTwd)}</strong></div>
      <div class="mini-box"><small>未實現損益</small><strong>${fmtDiff(s.investUnrealizedTwd)}</strong></div>
    </div>
    <button id="btnOpenTradeModal" class="btn primary full">＋ 買進 / 賣出投資標的</button>
    <div class="card-head" style="margin-top:4px;"><span>投資持股（點擊看詳情）</span></div>
    ${invs.map((i, idx) => `
      <div class="list-row clickable" data-inv-idx="${idx}">
        <div><strong>${i.Symbol} · ${i.Name}</strong><div class="muted">股數 ${i.Shares}｜均價 ${i.AvgCost}｜現價 ${i.MarketPrice}</div></div>
        <strong>${i.Currency} ${(Number(i.Shares) * Number(i.MarketPrice)).toLocaleString()}</strong>
      </div>
    `).join('') || '<div class="muted">尚無持股</div>'}
    <div class="card-head" style="margin-top:6px;"><span>保單明細（點擊看詳情）</span></div>
    ${ins.map((x, idx) => {
      const remP = (Number(x.TotalPeriods || 0) > 0) ? Math.max(0, Number(x.TotalPeriods) - Number(x.PaidPeriods || 0)) : null;
      return `
        <div class="list-row clickable" data-ins-idx="${idx}">
          <div><strong>${x.Name}</strong> <span class="badge">${x.Kind}</span><div class="muted">${remP !== null ? '剩 ' + remP + ' 期｜' : ''}下次扣款 ${x.NextDueDate || '未填'}</div></div>
          <strong>${x.Currency} ${Number(x.CashValue || 0).toLocaleString()}</strong>
        </div>
      `;
    }).join('') || '<div class="muted">尚無保單</div>'}
  `;

  $('btnOpenTradeModal')?.addEventListener('click', () => {
    $('tradeDate').value = new Date().toISOString().slice(0, 10);
    $('tradeModal').classList.remove('hidden');
  });
  $('atab-invest').querySelectorAll('[data-inv-idx]').forEach(el => {
    el.addEventListener('click', () => openInvestmentDetail(invs[Number(el.dataset.invIdx)]));
  });
  $('atab-invest').querySelectorAll('[data-ins-idx]').forEach(el => {
    el.addEventListener('click', () => openInsuranceDetail(ins[Number(el.dataset.insIdx)]));
  });

  switchAssetTab(state.activeAssetTab);
}

function switchAssetTab(tab) {
  state.activeAssetTab = tab;
  document.querySelectorAll('#assetTabs .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.atab === tab));
  ['banks', 'cards', 'debts', 'invest'].forEach(k => $('atab-' + k).classList.toggle('hidden', k !== tab));
}

function openDebtDetail(debtId) {
  const d = (state.data.debts || []).find(x => x.DebtId === debtId);
  if (!d) return;
  const target = Number(d.MonthlyTarget || 0);
  const paid = Number(d.paidCurMonth || 0);
  const ratePct = target > 0 ? Math.min(100, Math.round((paid / target) * 100)) : 0;
  const pays = (state.data.debtPayments || []).filter(p => p.DebtId === debtId).slice(0, 6);

  $('debtDetailTitle').textContent = `${d.Name} · 債務詳情`;
  $('debtDetailBody').innerHTML = `
    <div class="summary-box">
      剩餘本金：<strong>${d.Currency} ${Number(d.RemainingPrincipal || 0).toLocaleString()}</strong><br>
      本月已還：<strong>${d.Currency} ${paid.toLocaleString()}</strong>（目標 ${target.toLocaleString()}，達成率 ${ratePct}%）
    </div>
    ${pays.length ? pays.map(p => `<div class="list-row"><span>${String(p.Date).slice(0, 10)}</span><strong>本 ${p.Principal} / 息 ${p.Interest}</strong></div>`).join('') : '<div class="muted">尚無還款紀錄</div>'}
  `;
  $('debtEditId').value = d.DebtId;
  $('debtEditName').value = d.Name;
  $('debtEditInitial').value = Number(d.InitialPrincipal || 0);
  $('debtEditRemaining').value = Number(d.RemainingPrincipal || 0);
  $('debtEditTarget').value = target;
  $('debtDetailModal').classList.remove('hidden');
}

function openInvestmentDetail(inv) {
  const market = Number(inv.Shares || 0) * Number(inv.MarketPrice || 0);
  const net = market + Number(inv.TotalDividend || 0) + Number(inv.RealizedPnl || 0) - Number(inv.TotalFee || 0);
  $('itemDetailTitle').textContent = `${inv.Symbol} · ${inv.Name}`;
  $('itemDetailBody').innerHTML = `
    <div class="summary-box">
      持有股數：<strong>${inv.Shares}</strong>｜均價：<strong>${inv.AvgCost}</strong>｜現價：<strong>${inv.MarketPrice}</strong><br>
      投資市值：<strong>${inv.Currency} ${market.toLocaleString()}</strong><br>
      投資淨值：<strong>${inv.Currency} ${net.toLocaleString()}</strong><br>
      累計股息：${inv.TotalDividend || 0}｜已實現損益：${inv.RealizedPnl || 0}｜累計手續費：${inv.TotalFee || 0}
    </div>
  `;
  $('itemDetailModal').classList.remove('hidden');
}

function openInsuranceDetail(ins) {
  const totalP = Number(ins.TotalPeriods || 0);
  const paidP = Number(ins.PaidPeriods || 0);
  const remP = totalP > 0 ? Math.max(0, totalP - paidP) : '未設定';
  $('itemDetailTitle').textContent = `${ins.Name} · 保單詳情`;
  $('itemDetailBody').innerHTML = `
    <div class="summary-box">
      險種：<strong>${ins.Kind}</strong>｜繳費頻率：<strong>${ins.PaymentFreq || '未設定'}</strong><br>
      現金價值：<strong>${ins.Currency} ${Number(ins.CashValue || 0).toLocaleString()}</strong><br>
      單期保費：<strong>${ins.Currency} ${Number(ins.Premium || 0).toLocaleString()}</strong>｜已繳總額：<strong>${Number(ins.PaidTotal || 0).toLocaleString()}</strong><br>
      剩餘期數：<strong>${remP}</strong>｜預估下次扣款：<strong>${ins.NextDueDate || '未填'}</strong>
    </div>
  `;
  $('itemDetailModal').classList.remove('hidden');
}

function renderWorkCalendar() {
  const wc = state.data.workCalendar;
  if (!wc) return;
  const j2 = wc.job2, j3 = wc.job3;
  $('workSummaryBox').innerHTML = `
    <strong>吉豚屋</strong>（${j2.cycleStart} ～ ${j2.cycleEnd}）：<strong>${j2.totalHours} hr</strong>（${j2.qualifiedBonus ? '已達 230 元/時' : '尚差 ' + j2.hoursToBonus + ' hr 跳級，目前 225 元/時'}）｜預估 <strong>${fmtTwd(j2.estimatedPay)}</strong><br>
    <strong>青花驕</strong>（${wc.month}）：C9 ${j3.c9Count} 次、C10 ${j3.c10Count} 次、加班 ${j3.overtimeHours} hr｜預估 <strong>${fmtTwd(j3.estimatedPay)}</strong>
  `;
  const [y, m] = state.month.split('-').map(Number);
  const firstDay = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const j2Map = {}, j3Map = {};
  (j2.entries || []).forEach(e => { j2Map[String(e.Date).slice(0, 10)] = e; });
  (j3.entries || []).forEach(e => { j3Map[String(e.Date).slice(0, 10)] = e; });

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push('<div></div>');
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const e2 = j2Map[ds], e3 = j3Map[ds];
    const has2 = Boolean(e2 && Number(e2.ShiftOrHours) > 0);
    const has3 = Boolean(e3 && (e3.ShiftOrHours || Number(e3.OvertimeHours) > 0));
    const cls = has2 && has3 ? 'has-both' : has2 ? 'has-job2' : has3 ? 'has-job3' : '';
    const tag2 = has2 ? `<div class="cal-tag-job2">豚 ${e2.ShiftOrHours}h</div>` : '';
    const tag3 = has3 ? `<div class="cal-tag-job3">驕 ${e3.ShiftOrHours || ''}${Number(e3.OvertimeHours) ? '+' + e3.OvertimeHours + 'h' : ''}</div>` : '';
    cells.push(`<div class="cal-cell ${cls}" data-date="${ds}"><span>${d}</span><div>${tag2}${tag3}</div></div>`);
  }
  $('calendarGrid').innerHTML = cells.join('');
  document.querySelectorAll('.cal-cell').forEach(el => el.addEventListener('click', () => openWorkModal(el.dataset.date)));
}

function renderReport() {
  const byCat = {};
  (state.data.recentTransactions || []).forEach(tx => {
    if (tx.Type !== 'EXPENSE' || String(tx.Date || '').slice(0, 7) !== state.month) return;
    const k = tx.Category || '未分類';
    byCat[k] = (byCat[k] || 0) + Number(tx.Amount || 0);
  });
  const rows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  $('reportCategories').innerHTML = rows.map(([k, v]) => `<div class="list-row"><span>${k}</span><strong>${fmtTwd(v)}</strong></div>`).join('') || '<div class="muted">本月尚無支出</div>';
  const snaps = state.data.snapshots || [];
  $('reportSnapshots').innerHTML = snaps.map(s => `<div class="list-row"><span>${s.Month} <small class="muted">${s.SnapshotType || ''}</small></span><span>收入 ${fmtTwd(s.IncomeTwd)} / 花費 ${fmtTwd(s.ExpenseTwd)}</span></div>`).join('') || '<div class="muted">尚未儲存快照</div>';
}

function populateTxFormOptions() {
  const accs = state.data.accounts || [];
  const opts = accs.map(a => `<option value="${a.id}">${getDisplayAccountName(a)}</option>`).join('');
  $('txFromAcc').innerHTML = '<option value="">無</option>' + opts;
  $('txToAcc').innerHTML = '<option value="">無</option>' + opts;
  const debts = state.data.debts || [];
  $('txDebt').innerHTML = debts.map(d => `<option value="${d.DebtId}">${d.Name}</option>`).join('');
  let catsObj = {};
  try { catsObj = JSON.parse(state.data.settings.CATEGORIES_JSON || '{}'); } catch (_) {}
  const group = $('txType').value === 'INCOME' ? (catsObj.income || {}) : (catsObj.expense || {});
  const catKeys = Object.keys(group);
  $('txCat').innerHTML = catKeys.map(k => `<option value="${k}">${k}</option>`).join('');
  updateSubCats(group);
}
function updateSubCats(group) {
  const subs = (group && group[$('txCat').value]) || [];
  $('txSubCat').innerHTML = subs.map(s => `<option value="${s}">${s}</option>`).join('');
}
function syncFxRateInput() {
  const cur = $('txCurrency').value;
  const isTwd = cur === 'TWD';
  $('fxRateWrap').classList.toggle('hidden', isTwd);
  $('txFxRate').value = isTwd ? '' : (state.fxRates[cur] || state.data?.usdRate || 32.5);
}
function openWorkModal(dateStr) {
  const wc = state.data.workCalendar || {};
  const e2 = (wc.job2?.entries || []).find(e => String(e.Date).slice(0, 10) === dateStr);
  const e3 = (wc.job3?.entries || []).find(e => String(e.Date).slice(0, 10) === dateStr);
  $('workDate').value = dateStr;
  $('workModalTitle').textContent = `${dateStr} · 排班編輯`;
  $('workJob2Hours').value = e2 ? (e2.ShiftOrHours || '') : '';
  $('workJob3Shift').value = e3 ? (e3.ShiftOrHours || '') : '';
  $('workJob3Ot').value = e3 ? Number(e3.OvertimeHours || 0) : 0;
  $('workNote').value = (e2 && e2.Note) || (e3 && e3.Note) || '';
  $('workModal').classList.remove('hidden');
}

// 事件綁定
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); setLoginMessage('');
  try {
    const data = await apiCall('login', { username: $('loginUser').value.trim(), password: $('loginPass').value });
    state.token = data.token; localStorage.setItem(STORAGE_TOKEN_KEY, data.token); await initApp();
  } catch (err) { setLoginMessage(err.message, false); }
});
$('btnToggleReset').addEventListener('click', () => { $('resetForm').classList.toggle('hidden'); setLoginMessage(''); });
$('resetForm').addEventListener('submit', async (e) => {
  e.preventDefault(); setLoginMessage('');
  try {
    const data = await apiCall('resetCredentials', { resetKey: $('resetKey').value.trim(), newUsername: $('resetUser').value.trim(), newPassword: $('resetPass').value });
    $('resetForm').reset(); $('resetForm').classList.add('hidden'); $('loginUser').value = data.username;
    setLoginMessage('帳密已更新，請輸入新密碼登入', true);
  } catch (err) { setLoginMessage(err.message, false); }
});
$('btnLogout').addEventListener('click', logout);
$('monthPicker').addEventListener('change', async (e) => { state.month = e.target.value; await loadBootstrap(); });
$('btnSnapshot').addEventListener('click', async () => { await apiCall('saveSnapshot', { month: state.month, snapshotType: 'MONTH_END' }); await loadBootstrap(); alert('已儲存本月快照'); });
$('btnSaveDay11').addEventListener('click', async () => { await apiCall('saveSnapshot', { month: state.month, snapshotType: 'DAY_11' }); await loadBootstrap(); alert('已儲存 11 日資產快照'); });
$('btnToggleBanks').addEventListener('click', () => { state.showAllBanks = !state.showAllBanks; $('btnToggleBanks').textContent = state.showAllBanks ? '收合' : '展開全部'; renderHome(); });
$('btnGoCalendar').addEventListener('click', () => switchTab('work'));
$('txSearch').addEventListener('input', renderTransactions);
document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
document.querySelectorAll('#assetTabs .seg-btn').forEach(btn => btn.addEventListener('click', () => switchAssetTab(btn.dataset.atab)));

function switchTab(tab) {
  const titles = { home: '首頁', tx: '明細', assets: '資產與負債', work: '工時月曆試算', report: '報表' };
  $('pageTitle').textContent = titles[tab] || '記帳';
  document.querySelectorAll('.tab-view').forEach(el => el.classList.add('hidden'));
  $('tab-' + tab).classList.remove('hidden');
  document.querySelectorAll('.nav-btn[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
}

$('btnEditBudget').addEventListener('click', () => {
  $('cfgIncomeTarget').value = state.data.home.incomeTargetTwd;
  $('cfgExpenseBudget').value = state.data.home.expenseBudgetTwd;
  $('cfgUsdRate').value = state.data.usdRate || 32.5;
  $('budgetModal').classList.remove('hidden');
});
$('btnCloseBudgetModal').addEventListener('click', () => $('budgetModal').classList.add('hidden'));
$('budgetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  await apiCall('updateBudget', { payload: { incomeTargetTwd: Number($('cfgIncomeTarget').value || 0), expenseBudgetTwd: Number($('cfgExpenseBudget').value || 0), usdRate: Number($('cfgUsdRate').value || 32.5) } });
  $('budgetModal').classList.add('hidden'); await loadBootstrap(); await fetchLatestFxRates();
});

$('btnOpenTxModal').addEventListener('click', () => { $('txDate').value = new Date().toISOString().slice(0, 10); syncFxRateInput(); $('txModal').classList.remove('hidden'); });
$('btnCloseTxModal').addEventListener('click', () => $('txModal').classList.add('hidden'));
$('btnCloseDebtModal').addEventListener('click', () => $('debtDetailModal').classList.add('hidden'));
$('btnCloseTradeModal').addEventListener('click', () => $('tradeModal').classList.add('hidden'));
$('btnCloseItemModal').addEventListener('click', () => $('itemDetailModal').classList.add('hidden'));
$('btnCloseWorkModal').addEventListener('click', () => $('workModal').classList.add('hidden'));

$('txCurrency').addEventListener('change', syncFxRateInput);
$('txType').addEventListener('change', () => {
  const t = $('txType').value;
  $('debtSplitRow').classList.toggle('hidden', t !== 'DEBT_REPAY');
  $('normalAmtRow').classList.toggle('hidden', t === 'DEBT_REPAY');
  $('debtRow').classList.toggle('hidden', t !== 'DEBT_REPAY');
  $('accRow').classList.toggle('hidden', t === 'PREPAID_LOG');
  $('catRow').classList.toggle('hidden', t === 'TRANSFER' || t === 'DEBT_REPAY');
  populateTxFormOptions();
});
$('txCat').addEventListener('change', () => {
  let catsObj = {};
  try { catsObj = JSON.parse(state.data.settings.CATEGORIES_JSON || '{}'); } catch (_) {}
  updateSubCats($('txType').value === 'INCOME' ? (catsObj.income || {}) : (catsObj.expense || {}));
});
$('txForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const cur = $('txCurrency').value;
  await apiCall('addTransaction', {
    payload: {
      type: $('txType').value, date: $('txDate').value, currency: cur,
      amount: Number($('txAmount').value || 0),
      fxRate: cur === 'TWD' ? 1 : Number($('txFxRate').value || state.fxRates[cur] || 32.5),
      principal: Number($('txPrincipal').value || 0), interest: Number($('txInterest').value || 0),
      fromAccountId: $('txFromAcc').value, toAccountId: $('txToAcc').value,
      category: $('txCat').value, subCategory: $('txSubCat').value, debtId: $('txDebt').value,
      tags: $('txTags').value.trim(), note: $('txNote').value.trim()
    }
  });
  $('txModal').classList.add('hidden'); $('txForm').reset(); $('txDate').value = new Date().toISOString().slice(0, 10); $('txCurrency').value = 'TWD'; syncFxRateInput();
  await loadBootstrap();
});

$('debtTargetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const debtId = $('debtEditId').value;
  const orig = (state.data.debts || []).find(d => d.DebtId === debtId) || {};
  await apiCall('upsertDebt', {
    payload: {
      DebtId: debtId, Name: $('debtEditName').value.trim(), Direction: orig.Direction || 'OWE_THEM', Currency: orig.Currency || 'TWD',
      InitialPrincipal: Number($('debtEditInitial').value || 0), RemainingPrincipal: Number($('debtEditRemaining').value || 0),
      MonthlyTarget: Number($('debtEditTarget').value || 0), Note: orig.Note || ''
    }
  });
  $('debtDetailModal').classList.add('hidden'); await loadBootstrap();
});
$('btnCompleteDebt').addEventListener('click', async () => {
  const debtId = $('debtEditId').value;
  if (!debtId || !confirm('確定將此債務標記為已完結並歸零？')) return;
  await apiCall('completeDebt', { debtId });
  $('debtDetailModal').classList.add('hidden'); await loadBootstrap();
});

$('tradeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const cur = $('tradeCurrency').value;
  await apiCall('recordInvestmentTrade', {
    payload: {
      side: $('tradeSide').value, date: $('tradeDate').value,
      symbol: $('tradeSymbol').value.trim().toUpperCase(), name: $('tradeName').value.trim(),
      currency: cur, shares: Number($('tradeShares').value || 0), price: Number($('tradePrice').value || 0),
      fee: Number($('tradeFee').value || 0), dividend: Number($('tradeDividend').value || 0),
      fxRate: cur === 'TWD' ? 1 : (state.fxRates[cur] || state.data?.usdRate || 32.5),
      note: $('tradeNote').value.trim()
    }
  });
  $('tradeModal').classList.add('hidden'); $('tradeForm').reset(); await loadBootstrap();
});

$('workForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const dateStr = $('workDate').value, note = $('workNote').value.trim();
  const h2 = $('workJob2Hours').value, shift3 = $('workJob3Shift').value, ot3 = Number($('workJob3Ot').value || 0);
  const calls = [];
  if (h2 !== '') calls.push(apiCall('saveWorkEntry', { payload: { date: dateStr, job: 'JOB2', shiftOrHours: Number(h2), overtimeHours: 0, note } }));
  if (shift3 !== '' || ot3 > 0) calls.push(apiCall('saveWorkEntry', { payload: { date: dateStr, job: 'JOB3', shiftOrHours: shift3, overtimeHours: ot3, note } }));
  if (calls.length) await Promise.all(calls);
  $('workModal').classList.add('hidden'); await loadBootstrap();
});

if (state.token) initApp().catch(() => logout());
