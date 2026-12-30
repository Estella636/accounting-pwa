// ★ 替換為你部署 GAS Web App 後取得的 /exec 網址
const API_URL = 'https://script.google.com/macros/s/AKfycbwxgb3bAluZd7N1Mg8q4rrE-JfL3sOp7TxDyD44ccLosoQyfXekY5qXRSvMB1ILtWI8fg/exec';

const STORAGE_TOKEN_KEY = 'acct_token_v1';

const DEFAULT_BANK_NAMES = {
  BANK_1: '玉山銀行',
  BANK_2: '中國信託',
  BANK_3: '彰化銀行',
  BANK_4: '永豐大戶',
  BANK_5: '華南銀行',
  BANK_6: '台新銀行',
  BANK_7: '元大銀行',
  BANK_8: '中華郵局'
};

const DEFAULT_PREPAID_NAMES = {
  CARD_T_1: 'TPASS',
  CARD_T_2: 'iCASH',
  CARD_T_3: '會員卡片',
  CARD_T_4: '儲值卡 4'
};

const DEFAULT_JOB_NAMES = {
  JOB1: '樂聚多',
  JOB2: '吉豚屋',
  JOB3: '青花驕'
};

const state = {
  token: localStorage.getItem(STORAGE_TOKEN_KEY) || '',
  month: new Date().toISOString().slice(0, 7),
  data: null,
  showAllBanks: false,
  fxRates: { TWD: 1, USD: 32.5, JPY: 0.21, EUR: 35.0 }
};

const $ = (id) => document.getElementById(id);
const fmtTwd = (n) => 'NT$ ' + Math.round(Number(n || 0)).toLocaleString('zh-Hant');

function getDisplayAccountName(acc) {
  const id = acc.id || acc.AccountId || '';
  if (DEFAULT_BANK_NAMES[id]) return DEFAULT_BANK_NAMES[id];
  if (DEFAULT_PREPAID_NAMES[id]) return DEFAULT_PREPAID_NAMES[id];
  return acc.name || acc.Name || id;
}

function getDisplayJobName(jobId) {
  return DEFAULT_JOB_NAMES[jobId] || jobId;
}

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
  const baseUsd = Number(state.data?.usdRate || 32.5);
  state.fxRates.USD = baseUsd;
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/TWD');
    const json = await res.json();
    if (json && json.result === 'success' && json.rates) {
      if (json.rates.USD) state.fxRates.USD = Number((1 / json.rates.USD).toFixed(2));
      if (json.rates.JPY) state.fxRates.JPY = Number((1 / json.rates.JPY).toFixed(4));
      if (json.rates.EUR) state.fxRates.EUR = Number((1 / json.rates.EUR).toFixed(2));
    }
  } catch (_) {
    // 離線或失敗時保留後端基準匯率
  }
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
  $('snapshotHint').textContent = snaps.length ? `快照 ${snaps.length} 筆` : '尚無快照（可按存快照）';
  $('cmpIncome').textContent = (cmp.incomeDiffTwd >= 0 ? '+' : '') + fmtTwd(cmp.incomeDiffTwd);
  $('cmpExpense').textContent = (cmp.expenseDiffTwd >= 0 ? '+' : '') + fmtTwd(cmp.expenseDiffTwd);
  $('cmpNetWorth').textContent = cmp.netWorthDiffTwd === null
    ? '無快照'
    : (cmp.netWorthDiffTwd >= 0 ? '+' : '') + fmtTwd(cmp.netWorthDiffTwd);

  const banks = state.showAllBanks ? h.banks : h.banks.slice(0, 4);
  $('homeBanksList').innerHTML = banks.map(b => `
    <div class="list-row">
      <div>
        <strong>${getDisplayAccountName(b)}</strong>
        <div class="muted">本期新增 ${b.currentMonthDelta >= 0 ? '+' : ''}${Math.round(b.currentMonthDelta).toLocaleString()}｜前期 ${b.pctVsPrev >= 0 ? '+' : ''}${b.pctVsPrev}%</div>
      </div>
      <strong>${fmtTwd(b.balance)}</strong>
    </div>
  `).join('');

  $('homeTaxJobs').innerHTML = h.taxSalary.jobs.map(j => `
    <div class="list-row">
      <span>${getDisplayJobName(j.id)}（本期 ${fmtTwd(j.currentMonth)}）</span>
      <strong>累計 ${fmtTwd(j.ytd)}</strong>
    </div>
  `).join('');
  $('homeTaxTotal').textContent = fmtTwd(h.taxSalary.totalYtd);

  // 首頁本期大分類開銷累積（含現金/信用卡/轉帳；儲值卡標示僅紀錄）
  const usdRate = Number(state.data.usdRate || 32.5);
  const byCat = {};
  (state.data.recentTransactions || []).forEach(tx => {
    if (String(tx.Date || '').slice(0, 7) !== state.month) return;
    if (tx.Type === 'PREPAID_LOG') return;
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
    const isPrepaid = tx.Type === 'PREPAID_LOG';
    const badge = isPrepaid ? '<span class="badge">僅紀錄不扣款</span>' : '';
    return `
      <div class="list-row">
        <div>
          <strong>${tx.Category || tx.Type}</strong> ${tx.SubCategory ? '· ' + tx.SubCategory : ''} ${badge}
          <div class="muted">${String(tx.Date).slice(0, 10)} ${tx.Tags || ''} ${tx.Note || ''}</div>
        </div>
        <strong>${tx.Currency || 'TWD'} ${Number(tx.Amount || 0).toLocaleString()}</strong>
      </div>
    `;
  }).join('') || '<div class="muted">尚無紀錄</div>';
}

function renderAssets() {
  const accs = state.data.accounts || [];
  $('accountsList').innerHTML = accs.map(a => `
    <div class="list-row">
      <span>${getDisplayAccountName(a)} <small class="muted">(${a.type})</small></span>
      <strong>${a.currency} ${Number(a.balance || 0).toLocaleString()}</strong>
    </div>
  `).join('');

  const debts = state.data.debts || [];
  $('debtsList').innerHTML = debts.map(d => `
    <div class="list-row">
      <span>${d.Name} <small class="muted">(${d.Direction})</small></span>
      <strong>${d.Currency} ${Number(d.RemainingPrincipal || 0).toLocaleString()}</strong>
    </div>
  `).join('');

  const invs = state.data.investments || [];
  const ins = state.data.insurance || [];
  $('investInsList').innerHTML = [
    ...invs.map(i => `<div class="list-row"><span>[投資] ${i.Name}</span><strong>${i.Currency} ${(Number(i.Shares) * Number(i.MarketPrice)).toLocaleString()}</strong></div>`),
    ...ins.map(x => `<div class="list-row"><span>[保險] ${x.Name} (${x.Kind})</span><strong>${x.Currency} ${Number(x.CashValue || 0).toLocaleString()}</strong></div>`)
  ].join('') || '<div class="muted">尚無投資或保單資料</div>';
}

function renderWorkCalendar() {
  const wc = state.data.workCalendar;
  if (!wc) return;

  const j2 = wc.job2;
  const j3 = wc.job3;
  $('workSummaryBox').innerHTML = `
    <strong>吉豚屋</strong>（${j2.cycleStart} ～ ${j2.cycleEnd}）：<strong>${j2.totalHours} hr</strong>（${j2.qualifiedBonus ? '已達 230 元/時' : '尚差 ' + j2.hoursToBonus + ' hr 跳級，目前 225 元/時'}）｜預估 <strong>${fmtTwd(j2.estimatedPay)}</strong><br>
    <strong>青花驕</strong>（${wc.month}）：C9 ${j3.c9Count} 次、C10 ${j3.c10Count} 次、加班 ${j3.overtimeHours} hr｜預估 <strong>${fmtTwd(j3.estimatedPay)}</strong>（皆不列入記帳）
  `;

  const [y, m] = state.month.split('-').map(Number);
  const firstDay = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();

  const j2Map = {};
  (j2.entries || []).forEach(e => { j2Map[String(e.Date).slice(0, 10)] = e; });
  const j3Map = {};
  (j3.entries || []).forEach(e => { j3Map[String(e.Date).slice(0, 10)] = e; });

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push('<div></div>');
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const e2 = j2Map[ds];
    const e3 = j3Map[ds];
    const has2 = Boolean(e2 && Number(e2.ShiftOrHours) > 0);
    const has3 = Boolean(e3 && (e3.ShiftOrHours || Number(e3.OvertimeHours) > 0));

    let cls = '';
    if (has2 && has3) cls = 'has-both';
    else if (has2) cls = 'has-job2';
    else if (has3) cls = 'has-job3';

    const tag2 = has2 ? `<div class="cal-tag-job2">豚 ${e2.ShiftOrHours}h</div>` : '';
    const tag3 = has3
      ? `<div class="cal-tag-job3">驕 ${e3.ShiftOrHours || ''}${Number(e3.OvertimeHours) ? '+' + e3.OvertimeHours + 'h' : ''}</div>`
      : '';

    cells.push(`
      <div class="cal-cell ${cls}" data-date="${ds}">
        <span>${d}</span>
        <div>${tag2}${tag3}</div>
      </div>
    `);
  }
  $('calendarGrid').innerHTML = cells.join('');
  document.querySelectorAll('.cal-cell').forEach(el => {
    el.addEventListener('click', () => openWorkModal(el.dataset.date));
  });
}

function renderReport() {
  const byCat = {};
  (state.data.recentTransactions || []).forEach(tx => {
    if (tx.Type !== 'EXPENSE') return;
    if (String(tx.Date || '').slice(0, 7) !== state.month) return;
    const k = tx.Category || '未分類';
    byCat[k] = (byCat[k] || 0) + Number(tx.Amount || 0);
  });
  const rows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  $('reportCategories').innerHTML = rows.map(([k, v]) => `
    <div class="list-row"><span>${k}</span><strong>${fmtTwd(v)}</strong></div>
  `).join('') || '<div class="muted">本月尚無支出</div>';

  const snaps = state.data.snapshots || [];
  $('reportSnapshots').innerHTML = snaps.map(s => `
    <div class="list-row"><span>${s.Month}</span><span>收入 ${fmtTwd(s.IncomeTwd)} / 花費 ${fmtTwd(s.ExpenseTwd)}</span></div>
  `).join('') || '<div class="muted">尚未儲存快照</div>';
}

function populateTxFormOptions() {
  const accs = state.data.accounts || [];
  const opts = accs.map(a => `<option value="${a.id}">${getDisplayAccountName(a)}</option>`).join('');
  $('txFromAcc').innerHTML = '<option value="">無</option>' + opts;
  $('txToAcc').innerHTML = '<option value="">無</option>' + opts;

  const debts = state.data.debts || [];
  $('txDebt').innerHTML = debts.map(d => `<option value="${d.DebtId}">${d.Name}</option>`).join('');

  let catsObj = {};
  try {
    catsObj = JSON.parse(state.data.settings.CATEGORIES_JSON || '{}');
  } catch (_) {}
  const txType = $('txType').value;
  const group = txType === 'INCOME' ? (catsObj.income || {}) : (catsObj.expense || {});
  const catKeys = Object.keys(group);
  $('txCat').innerHTML = catKeys.map(k => `<option value="${k}">${k}</option>`).join('');
  updateSubCats(group);
}

function updateSubCats(group) {
  const cat = $('txCat').value;
  const subs = (group && group[cat]) || [];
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

// 登入與忘記帳密
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  setLoginMessage('');
  try {
    const data = await apiCall('login', {
      username: $('loginUser').value.trim(),
      password: $('loginPass').value
    });
    state.token = data.token;
    localStorage.setItem(STORAGE_TOKEN_KEY, data.token);
    await initApp();
  } catch (err) {
    setLoginMessage(err.message, false);
  }
});

$('btnToggleReset').addEventListener('click', () => {
  $('resetForm').classList.toggle('hidden');
  setLoginMessage('');
});

$('resetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  setLoginMessage('');
  try {
    const data = await apiCall('resetCredentials', {
      resetKey: $('resetKey').value.trim(),
      newUsername: $('resetUser').value.trim(),
      newPassword: $('resetPass').value
    });
    $('resetForm').reset();
    $('resetForm').classList.add('hidden');
    $('loginUser').value = data.username;
    setLoginMessage('帳密已更新，請輸入新密碼登入', true);
  } catch (err) {
    setLoginMessage(err.message, false);
  }
});

// 頂部與導覽
$('btnLogout').addEventListener('click', logout);
$('monthPicker').addEventListener('change', async (e) => {
  state.month = e.target.value;
  await loadBootstrap();
});
$('btnSnapshot').addEventListener('click', async () => {
  await apiCall('saveSnapshot', { month: state.month });
  await loadBootstrap();
  alert('已儲存本月快照');
});
$('btnToggleBanks').addEventListener('click', () => {
  state.showAllBanks = !state.showAllBanks;
  $('btnToggleBanks').textContent = state.showAllBanks ? '收合' : '展開全部';
  renderHome();
});
$('btnGoCalendar').addEventListener('click', () => switchTab('work'));
$('txSearch').addEventListener('input', renderTransactions);

document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function switchTab(tab) {
  const titles = { home: '首頁', tx: '明細', assets: '資產與負債', work: '工時月曆試算', report: '報表' };
  $('pageTitle').textContent = titles[tab] || '記帳';
  document.querySelectorAll('.tab-view').forEach(el => el.classList.add('hidden'));
  $('tab-' + tab).classList.remove('hidden');
  document.querySelectorAll('.nav-btn[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
}

// 目標與預算編輯
$('btnEditBudget').addEventListener('click', () => {
  const h = state.data.home;
  $('cfgIncomeTarget').value = h.incomeTargetTwd;
  $('cfgExpenseBudget').value = h.expenseBudgetTwd;
  $('cfgUsdRate').value = state.data.usdRate || 32.5;
  $('budgetModal').classList.remove('hidden');
});
$('btnCloseBudgetModal').addEventListener('click', () => $('budgetModal').classList.add('hidden'));

$('budgetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  await apiCall('updateBudget', {
    payload: {
      incomeTargetTwd: Number($('cfgIncomeTarget').value || 0),
      expenseBudgetTwd: Number($('cfgExpenseBudget').value || 0),
      usdRate: Number($('cfgUsdRate').value || 32.5)
    }
  });
  $('budgetModal').classList.add('hidden');
  await loadBootstrap();
  await fetchLatestFxRates();
});

// 記帳抽屜
$('btnOpenTxModal').addEventListener('click', () => {
  $('txDate').value = new Date().toISOString().slice(0, 10);
  syncFxRateInput();
  $('txModal').classList.remove('hidden');
});
$('btnCloseTxModal').addEventListener('click', () => $('txModal').classList.add('hidden'));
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
  const group = $('txType').value === 'INCOME' ? (catsObj.income || {}) : (catsObj.expense || {});
  updateSubCats(group);
});

$('txForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const cur = $('txCurrency').value;
  const payload = {
    type: $('txType').value,
    date: $('txDate').value,
    currency: cur,
    amount: Number($('txAmount').value || 0),
    fxRate: cur === 'TWD' ? 1 : Number($('txFxRate').value || state.fxRates[cur] || 32.5),
    principal: Number($('txPrincipal').value || 0),
    interest: Number($('txInterest').value || 0),
    fromAccountId: $('txFromAcc').value,
    toAccountId: $('txToAcc').value,
    category: $('txCat').value,
    subCategory: $('txSubCat').value,
    debtId: $('txDebt').value,
    tags: $('txTags').value.trim(),
    note: $('txNote').value.trim()
  };
  await apiCall('addTransaction', { payload });
  $('txModal').classList.add('hidden');
  $('txForm').reset();
  $('txDate').value = new Date().toISOString().slice(0, 10);
  $('txCurrency').value = 'TWD';
  syncFxRateInput();
  await loadBootstrap();
});

// 工時合併儲存（立即重繪，不卡住）
$('workForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const dateStr = $('workDate').value;
  const note = $('workNote').value.trim();
  const h2 = $('workJob2Hours').value;
  const shift3 = $('workJob3Shift').value;
  const ot3 = Number($('workJob3Ot').value || 0);

  const calls = [];
  if (h2 !== '') {
    calls.push(apiCall('saveWorkEntry', {
      payload: { date: dateStr, job: 'JOB2', shiftOrHours: Number(h2), overtimeHours: 0, note }
    }));
  }
  if (shift3 !== '' || ot3 > 0) {
    calls.push(apiCall('saveWorkEntry', {
      payload: { date: dateStr, job: 'JOB3', shiftOrHours: shift3, overtimeHours: ot3, note }
    }));
  }

  if (calls.length > 0) {
    await Promise.all(calls);
  }
  $('workModal').classList.add('hidden');
  await loadBootstrap();
});

if (state.token) {
  initApp().catch(() => logout());
}
