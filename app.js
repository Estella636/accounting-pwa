// ★ 替換為你部署 GAS Web App 後取得的 /exec 網址
const API_URL = 'https://script.google.com/macros/s/AKfycbwxgb3bAluZd7N1Mg8q4rrE-JfL3sOp7TxDyD44ccLosoQyfXekY5qXRSvMB1ILtWI8fg/exec';

const STORAGE_TOKEN_KEY = 'acct_token_v1';
const state = {
  token: localStorage.getItem(STORAGE_TOKEN_KEY) || '',
  month: new Date().toISOString().slice(0, 7),
  data: null,
  showAllBanks: false,
  activeJob: 'JOB2'
};

const $ = (id) => document.getElementById(id);
const fmtTwd = (n) => 'NT$ ' + Math.round(Number(n || 0)).toLocaleString('zh-Hant');

async function apiCall(action, payload = {}) {
  const body = Object.assign({ action, token: state.token }, payload);
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  const json = await res.json();
  if (!json.ok) {
    if (json.code === 401) {
      logout();
    }
    throw new Error(json.error || 'API 請求失敗');
  }
  return json.data;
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
  $('cmpIncome').textContent = (cmp.incomeDiffTwd >= 0 ? '+' : '') + fmtTwd(cmp.incomeDiffTwd);
  $('cmpExpense').textContent = (cmp.expenseDiffTwd >= 0 ? '+' : '') + fmtTwd(cmp.expenseDiffTwd);
  $('cmpNetWorth').textContent = cmp.netWorthDiffTwd === null
    ? '無快照'
    : (cmp.netWorthDiffTwd >= 0 ? '+' : '') + fmtTwd(cmp.netWorthDiffTwd);

  const banks = state.showAllBanks ? h.banks : h.banks.slice(0, 4);
  $('homeBanksList').innerHTML = banks.map(b => `
    <div class="list-row">
      <div>
        <strong>${b.name}</strong>
        <div class="muted">本期新增 ${b.currentMonthDelta >= 0 ? '+' : ''}${Math.round(b.currentMonthDelta).toLocaleString()}｜前期 ${b.pctVsPrev >= 0 ? '+' : ''}${b.pctVsPrev}%</div>
      </div>
      <strong>${fmtTwd(b.balance)}</strong>
    </div>
  `).join('');

  $('homeTaxJobs').innerHTML = h.taxSalary.jobs.map(j => `
    <div class="list-row">
      <span>${j.name}（本期 ${fmtTwd(j.currentMonth)}）</span>
      <strong>累計 ${fmtTwd(j.ytd)}</strong>
    </div>
  `).join('');
  $('homeTaxTotal').textContent = fmtTwd(h.taxSalary.totalYtd);
}

function renderTransactions() {
  const q = ($('txSearch').value || '').trim().toLowerCase();
  const list = (state.data.recentTransactions || []).filter(tx => {
    if (!q) return true;
    return [tx.Category, tx.SubCategory, tx.Tags, tx.Note, tx.Type].join(' ').toLowerCase().includes(q);
  });

  $('txList').innerHTML = list.map(tx => `
    <div class="list-row">
      <div>
        <strong>${tx.Category || tx.Type}</strong> ${tx.SubCategory ? '· ' + tx.SubCategory : ''}
        <div class="muted">${String(tx.Date).slice(0, 10)} ${tx.Tags || ''} ${tx.Note || ''}</div>
      </div>
      <strong>${tx.Currency || 'TWD'} ${Number(tx.Amount || 0).toLocaleString()}</strong>
    </div>
  `).join('') || '<div class="muted">尚無紀錄</div>';
}

function renderAssets() {
  const accs = state.data.accounts || [];
  $('accountsList').innerHTML = accs.map(a => `
    <div class="list-row">
      <span>${a.name} <small class="muted">(${a.type})</small></span>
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

  if (state.activeJob === 'JOB2') {
    const j2 = wc.job2;
    $('workSummaryBox').innerHTML = `
      週期：${j2.cycleStart} ～ ${j2.cycleEnd}<br>
      累計時數：<strong>${j2.totalHours} hr</strong>（門檻 ${j2.thresholdHours} hr，${j2.qualifiedBonus ? '已達 230 元/時' : '尚差 ' + j2.hoursToBonus + ' hr 跳級，目前 225 元/時'}）<br>
      預估薪資：<strong>${fmtTwd(j2.estimatedPay)}</strong>（不列入記帳）
    `;
  } else {
    const j3 = wc.job3;
    $('workSummaryBox').innerHTML = `
      月份：${wc.month}（C9: ${j3.c9Count} 次、C10: ${j3.c10Count} 次、加班: ${j3.overtimeHours} hr）<br>
      預估薪資：<strong>${fmtTwd(j3.estimatedPay)}</strong>（不列入記帳）
    `;
  }

  const [y, m] = state.month.split('-').map(Number);
  const firstDay = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const entryMap = {};
  (state.activeJob === 'JOB2' ? wc.job2.entries : wc.job3.entries).forEach(e => {
    entryMap[String(e.Date).slice(0, 10)] = e;
  });

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push('<div></div>');
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isCycle = state.activeJob === 'JOB2' && d <= 25;
    const e = entryMap[ds];
    let tag = '';
    if (e) {
      tag = state.activeJob === 'JOB2'
        ? `${e.ShiftOrHours}h`
        : `${e.ShiftOrHours || ''}${Number(e.OvertimeHours) ? '+' + e.OvertimeHours + 'h' : ''}`;
    }
    cells.push(`
      <div class="cal-cell ${isCycle ? 'cycle' : ''}" data-date="${ds}">
        <span>${d}</span>
        <span class="cal-tag">${tag}</span>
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
    if (String(tx.Date).slice(0, 7) !== state.month) return;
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
  const opts = accs.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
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

function openWorkModal(dateStr) {
  $('workDate').value = dateStr;
  $('workJob').value = state.activeJob;
  $('workModalTitle').textContent = `${dateStr} · ${state.activeJob === 'JOB2' ? '工作 2' : '工作 3'}`;
  $('workJob2Fields').classList.toggle('hidden', state.activeJob !== 'JOB2');
  $('workJob3Fields').classList.toggle('hidden', state.activeJob !== 'JOB3');
  $('workModal').classList.remove('hidden');
}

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

$('btnOpenTxModal').addEventListener('click', () => $('txModal').classList.remove('hidden'));
$('btnCloseTxModal').addEventListener('click', () => $('txModal').classList.add('hidden'));
$('btnCloseWorkModal').addEventListener('click', () => $('workModal').classList.add('hidden'));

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
  const payload = {
    type: $('txType').value,
    date: $('txDate').value,
    currency: $('txCurrency').value,
    amount: Number($('txAmount').value || 0),
    fxRate: Number($('txFxRate').value || 32.5),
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
  await loadBootstrap();
});

document.querySelectorAll('.seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.activeJob = btn.dataset.job;
    renderWorkCalendar();
  });
});

$('workForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const job = $('workJob').value;
  const payload = {
    date: $('workDate').value,
    job: job,
    shiftOrHours: job === 'JOB2' ? $('workHours').value : $('workShift').value,
    overtimeHours: job === 'JOB3' ? Number($('workOt').value || 0) : 0,
    note: $('workNote').value.trim()
  };
  await apiCall('saveWorkEntry', { payload });
  $('workModal').classList.add('hidden');
  await loadBootstrap();
});

if (state.token) {
  initApp().catch(() => logout());
}
