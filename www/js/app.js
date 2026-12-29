document.getElementById('pinPad').addEventListener('click', async (e)=>{
  const btn=e.target.closest('.pin-btn');if(!btn)return;
  if(btn.dataset.num)handlePinInput(btn.dataset.num);
  else if(btn.dataset.action==='delete'){pinBuffer=pinBuffer.slice(0,-1);updatePinDots();}
else if(btn.dataset.action==='biometric'){
  if(!state.settings.biometricEnabled){
    toast('Biometric is disabled in Settings');
    return;
  }
  (async()=>{
    try{
      const cap = window.Capacitor;
        if(!cap){ toast('Capacitor not ready'); return; }
        const Bio = (cap.Plugins && cap.Plugins.NativeBiometric) || null;
        if(!Bio){ toast('Bio plugin missing'); return; }
        const avail = await Bio.isAvailable();
        if(!avail.isAvailable){
          toast('No fingerprint enrolled: ' + (avail.errorCode || 'unknown'));
          return;
        }
        await Bio.verifyIdentity({
          reason: 'Unlock Kwacha',
          title: 'Unlock Kwacha',
          subtitle: 'Confirm your identity',
          description: '',
          negativeButtonText: 'Cancel',
          maxAttempts: 3
        });
        document.getElementById('lockScreen').classList.add('hidden');
        document.getElementById('homeScreen').classList.add('active');
        renderAll();
      }catch(err){
        const em = (err && (err.message || err.code || err.errorMessage)) || 'Unknown';
        toast('Bio: ' + em);
      }
    })();
  }
});

const MOBILE_MONEY_CATS = [
  { id: 'airtime', name: 'Airtime/Data', emoji: '📶', color: '#a855f7' },
  { id: 'agent', name: 'Agent Deposit', emoji: '🏪', color: '#3b82f6' },
  { id: 'mobile_transfer', name: 'Mobile Transfer', emoji: '📱', color: '#14b8a6' },
];

const DEFAULT_EXPENSE_CATS=[
  {id:'food',name:'Food',emoji:'🍔',color:'#f97316'},
  {id:'transport',name:'Transport',emoji:'🚗',color:'#3b82f6'},
  {id:'bills',name:'Bills',emoji:'💡',color:'#a855f7'},
  {id:'shopping',name:'Shopping',emoji:'🛍️',color:'#ec4899'},
  {id:'health',name:'Health',emoji:'💊',color:'#ef4444'},
  {id:'fun',name:'Entertainment',emoji:'🎬',color:'#14b8a6'},
  {id:'education',name:'Education',emoji:'📚',color:'#6366f1'},
  {id:'rent',name:'Rent',emoji:'🏠',color:'#92400e'},
    {id:'other_e',name:'Other',emoji:'📦',color:'#6b7280'},
  ...MOBILE_MONEY_CATS
];
const DEFAULT_INCOME_CATS=[
  {id:'salary',name:'Salary',emoji:'💼',color:'#22c55e'},
  {id:'business',name:'Business',emoji:'📈',color:'#10b981'},
  {id:'gift',name:'Gift',emoji:'🎁',color:'#ec4899'},
  {id:'investment',name:'Investment',emoji:'💎',color:'#3b82f6'},
  {id:'other_i',name:'Other',emoji:'💰',color:'#6b7280'},
  ...MOBILE_MONEY_CATS
];
function getAllExpenseCats(){return [...DEFAULT_EXPENSE_CATS,...(state.settings.customExpenseCats||[])];}
function getAllIncomeCats(){return [...DEFAULT_INCOME_CATS,...(state.settings.customIncomeCats||[])];}
function getCat(id){return [...getAllExpenseCats(),...getAllIncomeCats()].find(c=>c.id===id)||DEFAULT_EXPENSE_CATS[8];}

/* ===== AVATAR COLORS ===== */
const AVATAR_COLORS=['#ef4444','#f97316','#f59e0b','#84cc16','#22c55e','#14b8a6','#06b6d4','#3b82f6','#6366f1','#8b5cf6','#a855f7','#ec4899','#f43f5e','#6b7280'];
function avatarColor(name){let h=0;for(let i=0;i<name.length;i++)h=((h<<5)-h)+name.charCodeAt(i);return AVATAR_COLORS[Math.abs(h)%AVATAR_COLORS.length];}

/* ===== STATE ===== */
const STORAGE_KEY='kwacha_data_v2';
const PIN_KEY='kwacha_pin_v1';
const RECOVERY_KEY='kwacha_recovery_v1';
let state={
  settings:{walletBalance:0,walletStartBalance:0,theme:'system',accent:'#4CAF50',budgets:{},customExpenseCats:[],customIncomeCats:[],sortMode:'recent',themeScheduleStart:18,themeScheduleEnd:6,firedBudgetAlerts:{},biometricEnabled:false,walletInitialized:false,userName:'',firedBillReminders:{},lastOverdueReminderDate:null,lastBudgetProcessedMonth:null,budgetRollover:{},budgetHistory:[],lastBackupReminderDate:null},
  people:[],transactions:[],entries:[],goals:[],bills:[],recurringTemplates:[],
savingsContributions:[],walletLedger:[],netWorthHistory:[],smsLog:[],challenges:[],
  debts:[],nextDebtId:1,nextPaymentId:1,recurringAuditLog:[],
  nextPersonId:1,nextTxnId:1,nextEntryId:1,nextGoalId:1,nextBillId:1,nextTemplateId:1,nextChallengeId:1
};
let pinAttempts=0;
let pinLockoutUntil=0;
let currentFilter={status:'active',mode:''};
let currentEntryFilter='';
let currentGoalFilter='active';
  let statsRange = 'month';
let statsCustomStart = null;
let statsCustomEnd = null;
let historyDateFilter='all';
let historyTypeFilter='';
let historyQuery='';
let currentDetailId=null;
let pinBuffer='';
let storedPin=null;
let storedRecoveryHash=null;
let searchQuery='';
let selectionMode=false;
let selectedIds=new Set();
/* ===== DEBT MIGRATION ===== */
function migrateDebts(){
  if(!state.debts) state.debts = [];
  if(!state.nextDebtId) state.nextDebtId = 1;
  if(!state.nextPaymentId) state.nextPaymentId = 1;
  (state.people || []).forEach(p => {
    let debt = state.debts.find(d => d.personId === p.id);
    if(!debt){
      debt = {
        id: state.nextDebtId++,
        personId: p.id,
        direction: p.mode || 'owes_me',
        originalAmount: Math.abs(p.balance || 0),
        remainingAmount: Math.abs(p.balance || 0),
        createdDate: p.createdAt || new Date().toISOString(),
        dueDate: p.dueDate || null,
        status: p.status === 'settled' ? 'settled' : 'active',
        payments: [],
        notes: p.notes || '',
        createdAt: p.createdAt || new Date().toISOString(),
        updatedAt: p.updatedAt || new Date().toISOString()
      };
      const legacy = (state.transactions || []).filter(t => (t.personId || t.agentId) === p.id);
      legacy.forEach(t => {
        debt.payments.push({
          id: state.nextPaymentId++,
          amount: Math.abs(t.amount),
          cashDirection: t.amount >= 0 ? 'in' : 'out',
          date: t.date,
          note: t.note || 'Initial',
          reversed: false,
          reversalOf: null,
          reversedAt: null
        });
      });
      // Ensure at least one payment record exists so history is never empty
      if(debt.payments.length === 0 && p.balance !== 0){
        debt.payments.push({
          id: state.nextPaymentId++,
          amount: Math.abs(p.balance),
          cashDirection: p.mode === 'owes_me' ? 'out' : 'in',
          date: debt.createdDate,
          note: 'Initial',
          reversed: false,
          reversalOf: null,
          reversedAt: null
        });
      }
      state.debts.push(debt);
    }
  });
  // Recompute counter safety: ensure next IDs exceed existing max
  const maxDebt = state.debts.reduce((m,d)=>Math.max(m,d.id||0),0);
  if(state.nextDebtId <= maxDebt) state.nextDebtId = maxDebt + 1;
  const maxPay = state.debts.reduce((m,d)=>Math.max(m, ...d.payments.map(x=>x.id||0), 0), 0);
  if(state.nextPaymentId <= maxPay) state.nextPaymentId = maxPay + 1;
}

  /* ===== COUNTER REPAIR (defensive) ===== */
function repairCounters(){
  const fix = (counterName, arr) => {
    const max = (arr || []).reduce((m, r) => Math.max(m, r.id || 0), 0);
    if(!state[counterName] || state[counterName] <= max){
      state[counterName] = max + 1;
    }
  };
  fix('nextPersonId', state.people);
  fix('nextEntryId', state.entries);
  fix('nextTxnId', state.transactions);
  fix('nextGoalId', state.goals);
  fix('nextBillId', state.bills);
  fix('nextTemplateId', state.recurringTemplates);
  fix('nextDebtId', state.debts);
  fix('nextChallengeId', state.challenges);
  let maxPay = 0;
  (state.debts || []).forEach(d => (d.payments || []).forEach(p => { if((p.id || 0) > maxPay) maxPay = p.id; }));
  if(!state.nextPaymentId || state.nextPaymentId <= maxPay){
    state.nextPaymentId = maxPay + 1;
  }
}

/* ===== REPAIR ACTIONS ===== */
function repairWalletLedger(){
  const start = typeof state.settings.walletStartBalance === 'number' ? state.settings.walletStartBalance : 0;
  const ledgerSum = (state.walletLedger || []).reduce((s, l) => s + (l.delta || 0), 0);
  const expected = start + ledgerSum;
  const actual = state.settings.walletBalance || 0;
  const drift = actual - expected;
  // Rebase: set walletStartBalance so that start + ledgerSum === actual
  state.settings.walletStartBalance = actual - ledgerSum;
  saveState();
  return drift;
}

function removeDuplicatePeople(){
  const seen = new Set();
  const kept = [];
  const removedIds = [];
  (state.people || []).forEach(p => {
    if(seen.has(p.id)){
      removedIds.push(p.id);
    } else {
      seen.add(p.id);
      kept.push(p);
    }
  });
  state.people = kept;
  // Clean orphaned debts (debts pointing to removed or non-existent people)
  const validPersonIds = new Set(kept.map(p => p.id));
  state.debts = (state.debts || []).filter(d => validPersonIds.has(d.personId));
  // Clean orphaned transactions
  state.transactions = (state.transactions || []).filter(t => {
    const pid = t.personId || t.agentId;
    return !pid || validPersonIds.has(pid);
  });
  // Re-run migrations to ensure debts are consistent
  migrateDebts();
  repairCounters();
  saveState();
  return removedIds.length;
    }

/* ===== DEBT HELPERS ===== */
function getDebt(personId){
  if(!state.debts) state.debts = [];
  return state.debts.find(d => d.personId === personId) || null;
}
function recalcDebt(personId){
  const debt = getDebt(personId);
  const person = state.people.find(p => p.id === personId);
  if(!debt || !person) return;
  // remaining = sum of active (non-reversed) payments, minus reversals
  const activePayments = debt.payments.filter(p => !p.reversed);
  const totalAmount = activePayments.reduce((s,p) => s + p.amount, 0);
  debt.remainingAmount = Math.abs(person.balance);
debt.direction = person.mode;
if (person.balance === 0) {
  debt.status = 'settled'; 
} else {
  debt.status = person.status === 'settled' ? 'settled' : 'active';
}
debt.updatedAt = new Date().toISOString();
  }
/* ===== SAVINGS CHALLENGES ===== */
const CHALLENGE_TEMPLATES = [
  {
    id: '52week',
    name: '52-Week Challenge',
    icon: '📅',
    color: '#3b82f6',
    description: 'Save a growing amount each week. Week 1 = K10, Week 52 = K520.',
    type: 'incremental',
    period: 'weekly',
    startAmount: 10,
    increment: 10,
    periods: 52,
    target: 13780
  },
  {
    id: 'k100day',
    name: 'K100 a Day',
    icon: '⚡',
    color: '#f59e0b',
    description: 'Save K100 every day for 100 days. Small daily wins.',
    type: 'fixed',
    period: 'daily',
    amount: 100,
    periods: 100,
    target: 10000
  },
  {
    id: 'weekly5k',
    name: 'K5,000 Weekly',
    icon: '🎯',
    color: '#22c55e',
    description: 'Save K5,000 every week for 12 weeks.',
    type: 'fixed',
    period: 'weekly',
    amount: 5000,
    periods: 12,
    target: 60000
  },
  {
    id: 'monthly10',
    name: 'K10,000 Monthly',
    icon: '🌟',
    color: '#a855f7',
    description: 'Save K10,000 every month for 6 months.',
    type: 'fixed',
    period: 'monthly',
    amount: 10000,
    periods: 6,
    target: 60000
  },
  {
    id: 'monthly20',
    name: 'K20,000 Monthly',
    icon: '💎',
    color: '#ec4899',
    description: 'Save K20,000 every month for 12 months.',
    type: 'fixed',
    period: 'monthly',
    amount: 20000,
    periods: 12,
    target: 240000
  },
  {
    id: 'custom',
    name: 'Custom Challenge',
    icon: '✨',
    color: '#14b8a6',
    description: 'Set your own amount and frequency.',
    type: 'fixed',
    period: 'weekly',
    amount: 0,
    periods: 12,
    target: 0
  }
];

function computeChallengeProgress(ch){
  if(!ch) return { pct: 0, current: 0, target: ch.target, remaining: ch.target, periodsDone: 0, nextMilestone: 0 };
  const current = ch.current || 0;
  const target = ch.target || 0;
  const pct = target > 0 ? Math.min(100, (current / target) * 100) : 0;
  const remaining = Math.max(target - current, 0);
  const periodsDone = (ch.entries || []).length;
  const periodsTotal = ch.periods || 0;
  return { pct, current, target, remaining, periodsDone, periodsTotal, nextMilestone: Math.min(periodsDone + 1, periodsTotal) };
}

function computeChallengeStreak(ch){
  if(!ch || !ch.entries || ch.entries.length === 0) return 0;
  // Sort entries by date desc
  const dates = ch.entries.map(e => new Date(e.date).toISOString().slice(0,10)).sort().reverse();
  const uniqueDates = [...new Set(dates)];
  const period = ch.period || 'weekly';
  let streak = 0;
  let cursor = new Date();
  const periodMs = period === 'daily' ? 86400000 : period === 'weekly' ? 7*86400000 : 30*86400000;

  // Check backwards from now
  for(let i = 0; i < 60; i++){
    const key = cursor.toISOString().slice(0,10);
    // Check if any entry is within this period
    const hasEntry = uniqueDates.some(d => {
      const dd = new Date(d).getTime();
      const cd = new Date(key).getTime();
      return Math.abs(dd - cd) < periodMs;
    });
    if(hasEntry) streak++;
    else if(i > 0) break; // allow first period to be empty without breaking
    cursor = new Date(cursor.getTime() - periodMs);
  }
  return streak;
}

function computeChallengeSuggestedAmount(ch){
  if(!ch) return 0;
  if(ch.type === 'incremental'){
    const done = (ch.entries || []).length;
    return (ch.startAmount || 0) + done * (ch.increment || 0);
  }
  return ch.amount || 0;
}

function startChallenge(template){
  if(!template) return null;
  const now = new Date().toISOString();
  const goalId = state.nextGoalId++;
  const challengeId = state.nextChallengeId++;

  // Create hidden linked goal
  state.goals.push({
    id: goalId,
    name: template.name,
    target: template.target || 0,
    current: 0,
    emoji: template.icon || '🏆',
    color: template.color || '#4CAF50',
    dueDate: null,
    reminder: 'weekly',
    lastDepositAt: now,
    lastReminderAt: null,
    createdAt: now,
    isChallenge: true,
    challengeId: challengeId
  });

  const ch = {
    id: challengeId,
    templateId: template.id,
    name: template.name,
    icon: template.icon,
    color: template.color,
    type: template.type,
    period: template.period,
    startAmount: template.startAmount || 0,
    increment: template.increment || 0,
    amount: template.amount || 0,
    periods: template.periods || 12,
    target: template.target || 0,
    current: 0,
    goalId: goalId,
    entries: [],
    active: true,
    completed: false,
    completedAt: null,
    startedAt: now,
    createdAt: now
  };
  state.challenges.push(ch);
  saveState();
  return ch;
}

/* ===== CASH FLOW FORECAST ===== */
function computeDailyAverages(daysBack){
  daysBack = daysBack || 30;
  const cutoff = Date.now() - daysBack * 86400000;
  const recent = (state.entries || []).filter(e => new Date(e.date).getTime() >= cutoff);
  const income = recent.filter(e => e.type === 'income').reduce((s,e) => s + e.amount, 0);
  const expense = recent.filter(e => e.type === 'expense').reduce((s,e) => s + e.amount, 0);
  // Use unique days of activity to avoid dilution
  const uniqueDays = new Set(recent.map(e => new Date(e.date).toISOString().slice(0,10))).size;
  const span = Math.max(daysBack, uniqueDays, 1);
  return {
    dailyIncome: income / span,
    dailyExpense: expense / span,
    netPerDay: (income - expense) / span,
    daysAnalyzed: span,
    sampleSize: recent.length
  };
}

function projectForecast(days){
  days = days || 90;
  const start = new Date(); start.setHours(0,0,0,0);
  const avg = computeDailyAverages(30);
  const startBalance = state.settings.walletBalance || 0;

  // Collect all scheduled events for the window
  const events = {};

  // Recurring templates
  (state.recurringTemplates || []).filter(t => t.active).forEach(t => {
    let next = new Date(t.nextDate);
    const end = new Date(start.getTime() + days * 86400000);
    let safety = 0;
    while(next <= end && safety < 500){
      if(next >= start){
        const key = next.toISOString().slice(0,10);
        if(!events[key]) events[key] = [];
        events[key].push({ type: t.type, amount: t.amount, note: t.note || 'Recurring' });
      }
      if(t.frequency === 'weekly') next = new Date(next.getTime() + 7 * 86400000);
      else if(t.frequency === 'monthly'){ next = new Date(next); next.setMonth(next.getMonth() + 1); }
      else if(t.frequency === 'yearly'){ next = new Date(next); next.setFullYear(next.getFullYear() + 1); }
      else break;
      safety++;
    }
  });

  // Upcoming bills (unpaid)
  (state.bills || []).filter(b => !b.paid).forEach(b => {
    const due = new Date(b.dueDate); due.setHours(0,0,0,0);
    if(due >= start && due <= new Date(start.getTime() + days * 86400000)){
      const key = due.toISOString().slice(0,10);
      if(!events[key]) events[key] = [];
      events[key].push({ type: 'expense', amount: b.amount, note: b.name || 'Bill' });
    }
  });

  // People due dates
  (state.people || []).filter(p => p.status === 'active' && p.dueDate && Math.abs(p.balance) > 0.01).forEach(p => {
    const due = new Date(p.dueDate); due.setHours(0,0,0,0);
    if(due >= start && due <= new Date(start.getTime() + days * 86400000)){
      const key = due.toISOString().slice(0,10);
      if(!events[key]) events[key] = [];
      if(p.mode === 'i_owe' && p.balance < 0){
        events[key].push({ type: 'expense', amount: Math.abs(p.balance), note: `${p.name} (debt)` });
      } else if(p.mode === 'owes_me' && p.balance > 0){
        events[key].push({ type: 'income', amount: p.balance, note: `${p.name} (collect)` });
      }
    }
  });

  // Build day-by-day projection
  const series = [];
  let balance = startBalance;
  let firstNegativeDay = null;
  let projectedAt30 = null, projectedAt60 = null, projectedAt90 = null;

  for(let d = 0; d <= days; d++){
    const date = new Date(start.getTime() + d * 86400000);
    const key = date.toISOString().slice(0,10);

    // Scheduled events for today (skip day 0 — today is already counted)
    if(d > 0 && events[key]){
      events[key].forEach(ev => {
        if(ev.type === 'income') balance += ev.amount;
        else balance -= ev.amount;
      });
    }

    // Drift from daily averages (skip day 0)
    if(d > 0){
      balance += avg.netPerDay;
    }

    series.push({ day: d, date: key, balance });

    if(!firstNegativeDay && balance < 0 && d > 0){
      firstNegativeDay = { day: d, date: key, balance };
    }
    if(d === 30) projectedAt30 = balance;
    if(d === 60) projectedAt60 = balance;
    if(d === 90) projectedAt90 = balance;
  }

  return {
    series, startBalance,
    projectedAt30, projectedAt60, projectedAt90,
    firstNegativeDay,
    avg,
    totalScheduledIncome: Object.values(events).flat().filter(e => e.type === 'income').reduce((s,e) => s + e.amount, 0),
    totalScheduledExpense: Object.values(events).flat().filter(e => e.type === 'expense').reduce((s,e) => s + e.amount, 0),
    events
  };
}

/* ===== AI-STYLE INSIGHTS ===== */
function generateInsights(){
  const insights = [];
  const now = new Date();
  const last30 = now.getTime() - 30 * 86400000;
  const last60 = now.getTime() - 60 * 86400000;

  const entries30 = (state.entries || []).filter(e => new Date(e.date).getTime() >= last30);
  const entries60 = (state.entries || []).filter(e => new Date(e.date).getTime() >= last60);

  const exp30 = entries30.filter(e => e.type === 'expense');
  const exp60 = entries60.filter(e => e.type === 'expense');
  const inc30 = entries30.filter(e => e.type === 'income');

  if(entries30.length < 5){
    insights.push({ icon: '📊', tone: 'info', title: 'Not enough data yet', body: 'Log a few more entries to unlock insights. We analyze the last 30 days of activity.' });
    return insights;
  }

  // 1. Weekend vs weekday spend
  const weekend = exp30.filter(e => { const d = new Date(e.date).getDay(); return d === 0 || d === 6; });
  const weekday = exp30.filter(e => { const d = new Date(e.date).getDay(); return d !== 0 && d !== 6; });
  const weekendAvg = weekend.length > 0 ? weekend.reduce((s,e) => s + e.amount, 0) / weekend.length : 0;
  const weekdayAvg = weekday.length > 0 ? weekday.reduce((s,e) => s + e.amount, 0) / weekday.length : 0;
  if(weekendAvg > 0 && weekdayAvg > 0){
    const ratio = (weekendAvg - weekdayAvg) / weekdayAvg;
    if(ratio > 0.25){
      insights.push({ icon: '🎉', tone: 'warn', title: `Weekends cost ${Math.round(ratio * 100)}% more`, body: `You average ${fmt(weekendAvg)} per weekend entry vs ${fmt(weekdayAvg)} on weekdays.` });
    } else if(ratio < -0.25){
      insights.push({ icon: '💼', tone: 'good', title: 'Disciplined weekends', body: `Your weekend entries average ${fmt(weekendAvg)} — ${Math.round(-ratio * 100)}% below weekday spending.` });
    }
  }

  // 2. Top category this 30d
  const catTotals = {};
  exp30.forEach(e => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
  const topCat = Object.entries(catTotals).sort((a,b) => b[1] - a[1])[0];
  const totalExp30 = exp30.reduce((s,e) => s + e.amount, 0);
  if(topCat && totalExp30 > 0){
    const pct = (topCat[1] / totalExp30) * 100;
    const cat = getCat(topCat[0]);
    if(pct >= 35){
      insights.push({ icon: cat.emoji, tone: 'warn', title: `${cat.name} dominates your spending`, body: `${Math.round(pct)}% of your last 30 days went to ${cat.name} (${fmt(topCat[1])}). Consider a budget cap.` });
    }
  }

  // 3. Biggest single expense
  const biggest = exp30.slice().sort((a,b) => b.amount - a.amount)[0];
  if(biggest && biggest.amount > 0){
    const cat = getCat(biggest.category);
    insights.push({ icon: '💥', tone: 'info', title: 'Biggest expense', body: `${cat.emoji} ${cat.name} — ${fmt(biggest.amount)} on ${fmtDate(biggest.date)}${biggest.note ? ' (' + escapeHtml(biggest.note) + ')' : ''}.` });
  }

  // 4. Income vs expense trend
  const inc30Total = inc30.reduce((s,e) => s + e.amount, 0);
  const inc60Total = entries60.filter(e => e.type === 'income').reduce((s,e) => s + e.amount, 0);
  const exp60Total = exp60.reduce((s,e) => s + e.amount, 0);
  const prevIncome = inc60Total - inc30Total;
  const prevExpense = exp60Total - totalExp30;

  if(prevExpense > 0){
    const expChange = (totalExp30 - prevExpense) / prevExpense * 100;
    if(expChange > 15){
      insights.push({ icon: '📈', tone: 'warn', title: `Spending up ${Math.round(expChange)}% vs previous month`, body: `You spent ${fmt(totalExp30)} in the last 30 days vs ${fmt(prevExpense)} the period before.` });
    } else if(expChange < -15){
      insights.push({ icon: '📉', tone: 'good', title: `Spending down ${Math.round(-expChange)}% vs previous month`, body: `Nice work — ${fmt(prevExpense - totalExp30)} saved vs last period.` });
    }
  }

  // 5. Savings rate trend
  const savings30 = (state.savingsContributions || []).filter(c => new Date(c.date).getTime() >= last30).reduce((s,c) => s + c.amount, 0);
  if(inc30Total > 0 && savings30 > 0){
    const rate = (savings30 / inc30Total) * 100;
    if(rate >= 20){
      insights.push({ icon: '🏆', tone: 'good', title: `Strong savings rate: ${Math.round(rate)}%`, body: `You saved ${fmt(savings30)} of ${fmt(inc30Total)} income. Above the 20% benchmark.` });
    } else if(rate < 5){
      insights.push({ icon: '🎯', tone: 'warn', title: 'Low savings this month', body: `Only ${Math.round(rate)}% of income saved. Even 10% (${fmt(inc30Total * 0.1)}) would be a great start.` });
    }
  }

  // 6. Bill burden
  const billTotal30 = (state.bills || []).filter(b => {
    const d = new Date(b.dueDate).getTime();
    return d >= last30 && d <= now.getTime() + 86400000;
  }).reduce((s,b) => s + (b.amount || 0), 0);
  if(billTotal30 > 0 && inc30Total > 0){
    const pct = (billTotal30 / inc30Total) * 100;
    if(pct > 50){
      insights.push({ icon: '🧾', tone: 'warn', title: `Bills eat ${Math.round(pct)}% of income`, body: `You have ${fmt(billTotal30)} in bills against ${fmt(inc30Total)} income. Bills above 50% leaves little flexibility.` });
    }
  }

  // 7. Transaction frequency
  const daysActive = new Set(exp30.map(e => new Date(e.date).toISOString().slice(0,10))).size;
  if(daysActive < 10){
    insights.push({ icon: '📝', tone: 'info', title: 'Log more often', body: `You logged expenses on only ${daysActive} of the last 30 days. More entries = sharper insights.` });
  } else if(daysActive >= 25){
    insights.push({ icon: '🔥', tone: 'good', title: 'Rock-solid logging habit', body: `${daysActive}/30 days had entries. That consistency is what makes Kwacha smart.` });
  }

  // 8. Recurring load
  const recurringMonthly = (state.recurringTemplates || []).filter(t => t.active).reduce((s,t) => {
    if(t.frequency === 'weekly') return s + t.amount * 4.33;
    if(t.frequency === 'monthly') return s + t.amount;
    if(t.frequency === 'yearly') return s + t.amount / 12;
    return s;
  }, 0);
  if(recurringMonthly > 0){
    insights.push({ icon: '🔁', tone: 'info', title: 'Recurring load', body: `Your recurring templates total ~${fmt(recurringMonthly)}/month. That's ${inc30Total > 0 ? Math.round(recurringMonthly / inc30Total * 100) : 0}% of last month's income.` });
  }

  return insights.slice(0, 6);
}
/* ===== SMS PARSER (Mobile Money + Bank) ===== */
function detectProvider(text){
  const l = text.toLowerCase();
  if(/\bairtel\b/.test(l)) return 'Airtel Money';
  if(/\bmpamba\b|\btnm\b/.test(l)) return 'TNM Mpamba';
  if(/national bank|\bnbs\b/.test(l)) return 'National Bank';
  if(/standard bank/.test(l)) return 'Standard Bank';
  if(/\bfdh\b/.test(l)) return 'FDH Bank';
  if(/mybucks|opportunity bank/.test(l)) return 'MyBucks';
  if(/ecobank/.test(l)) return 'Ecobank';
  if(/centenary/.test(l)) return 'Centenary Bank';
  return 'Unknown';
}

function detectDirection(text){
  const l = text.toLowerCase();
  // CR / DR suffix (bank alerts) — must check BEFORE other keywords
  if(/[\d.]\s*CR\b/.test(text)) return 'in';
  if(/[\d.]\s*DR\b/.test(text)) return 'out';
  // Inbound
  if(/\b(received|credited|credit|deposited|cash\s*in|you have got|payment received|inflow|has deposited|funds received|refund|refunded)\b/.test(l)) return 'in';
  // Outbound
  if(/\b(sent|paid|withdrew|withdrawn|debited|debit|purchased|bought|transferred to|deducted|you have sent|payment to|payment of|payment success|has been debited|cash\s*out|paygo)\b/.test(l)) return 'out';
  return null;
}

function extractAmount(text){
  // Cut at balance markers to avoid grabbing balance as amount
  const beforeBalance = text.split(/your (?:new )?balance|available balance|avail bal|bal[:\s]/i)[0];

  // Explicitly labelled amounts first (Amt/Amount) — most reliable
  const labelled = beforeBalance.match(/(?:amt|amount)\s*[:\s]\s*(?:mwk|mk|kwacha|k)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if(labelled){
    const n = parseFloat(labelled[1].replace(/,/g, ''));
    if(!isNaN(n) && n > 0) return n;
  }

  // Standard "MWK X" or "X MWK"
  const patterns = [
    /(?:mwk|mk|kwacha|k)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:mwk|mk|kwacha)\b/i,
  ];
  for(const p of patterns){
    const m = beforeBalance.match(p);
    if(m){
      const n = parseFloat(m[1].replace(/,/g, ''));
      if(!isNaN(n) && n > 0) return n;
    }
  }
  return null;
}

function extractBalance(text){
  const patterns = [
    /(?:new balance|balance is|available balance|avail bal|bal)[:\s]*(?:mwk|mk|k)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ];
  for(const p of patterns){
    const m = text.match(p);
    if(m){
      const n = parseFloat(m[1].replace(/,/g, ''));
      if(!isNaN(n)) return n;
    }
  }
  return null;
}

function extractCounterparty(text){
  // Phone (Malawi) — 088/089/099/098/097/096
  const phoneMatch = text.match(/(?:\+?265|0)\s*(?:88|89|99|98|97|96)\s*\d{3}\s*\d{4}/);
  const phone = phoneMatch ? phoneMatch[0].replace(/\s+/g, '') : null;

  // Name patterns — ordered by reliability
  const namePatterns = [
    // "from 217751-RODRICK CHAUNGA" (Mpamba style: id-number prefix)
    /\bfrom\s+\d+[-]?\s*([A-Z][A-Za-z'.-]+(?:\s+[A-Z][A-Za-z'.-]+){0,3})/,
    // "from NAME" / "to NAME" / "by NAME" (standard)
    /\bfrom\s+([A-Z][A-Za-z'.-]+(?:\s+[A-Z][A-Za-z'.-]+){0,2})/,
    /\bto\s+([A-Z][A-Za-z'.-]+(?:\s+[A-Z][A-Za-z'.-]+){0,2})/,
    // ", MARTIN GOMANI" (comma-separated name after phone)
    /,\s*([A-Z][A-Z'.-]{2,}(?:\s+[A-Z][A-Z'.-]{2,}){0,2})\b/,
    // "RODRICKCHAUNGA has deposited..." (name at start, all-caps)
    /\b([A-Z][A-Z'.-]{4,}(?:\s+[A-Z][A-Z'.-]{4,})?)\s+has\b/,
  ];

  const blacklist = /^(your|the|agent|airtel|mpamba|tnm|mwk|mk|bal|fee|levy|amount|amt|ref|tid|txn|confirm|cash|sent|paid|from|to|by|on|date|time|token|paygo|id|number|till|standard|national|fdh|bank|yellow|solar|databundle|kutchova|airtime|escom|units|payment|success|received|deposited|cashback|bonus|reward|from\b|mobile\b|money\b)/i;

  let name = null;
  for(const p of namePatterns){
    const m = text.match(p);
    if(m){
      const candidate = m[1].trim();
      if(blacklist.test(candidate)) continue;
      if(candidate.length < 3) continue;
      name = candidate; break;
    }
  }
  return { name, phone };
}
function extractTxnId(text){
  const patterns = [
    /(?:transaction id|txn id|txn|ref(?:erence)?(?:\s*(?:no|number))?|confirm(?:ation)? code)[:\s#]*([A-Z0-9]{6,})/i,
  ];
  for(const p of patterns){
    const m = text.match(p);
    if(m) return m[1];
  }
  return null;
}

function suggestMobileCategory(text, direction){
  const l = text.toLowerCase();
  if(/airtime|bundle|data|voice/.test(l)) return direction === 'in' ? 'other_i' : 'bills';
  if(/electricity|water|dstv|gotv|escom|tick|bill/.test(l)) return direction === 'in' ? 'other_i' : 'bills';
  if(/agent|deposit|withdraw/.test(l)) return direction === 'in' ? 'other_i' : 'other_e';
  if(/loan|repay|interest/.test(l)) return direction === 'in' ? 'other_i' : 'other_e';
  if(/salary|payment from|credited from employer/.test(l)) return direction === 'in' ? 'salary' : 'other_e';
  return direction === 'in' ? 'other_i' : 'other_e';
}

function parseMoneySMS(raw){
  if(!raw || typeof raw !== 'string') return { ok: false, error: 'Empty message' };
  const text = raw.replace(/\s+/g, ' ').trim();
  if(text.length < 15) return { ok: false, error: 'Message too short' };

  const provider = detectProvider(text);
  const direction = detectDirection(text);
  const amount = extractAmount(text);
  const balanceAfter = extractBalance(text);
  const { name, phone } = extractCounterparty(text);
  const txnId = extractTxnId(text);
  const category = suggestMobileCategory(text, direction);

  // Confidence scoring
  let confidence = 0;
  if(amount !== null) confidence += 40;
  if(direction) confidence += 30;
  if(name || phone) confidence += 15;
  if(provider !== 'Unknown') confidence += 10;
  if(txnId) confidence += 5;

// Build suggested note — prefer name, then phone, then provider, then generic
const parts = [];
if(name) parts.push(name);
else if(phone) parts.push(phone);
else if(/agent/i.test(text)) parts.push('Agent');
if(provider !== 'Unknown') parts.push(provider);
const note = parts.join(' · ') || 'Mobile money';

  return {
    ok: amount !== null && direction !== null,
    provider, direction, amount, balanceAfter, category,
    counterpartyName: name, counterpartyPhone: phone, txnId,
    suggestedNote: note,
    confidence: Math.min(confidence, 100),
    raw: text,
    parsedAt: new Date().toISOString()
  };
}
  /* ===== NET WORTH ===== */
function computeNetWorth(){
  const wallet = state.settings.walletBalance || 0;
  const savings = (state.goals || []).reduce((s, g) => s + Math.max(g.current || 0, 0), 0);
  const owedToMe = (state.people || [])
    .filter(p => p.status === 'active' && p.mode === 'owes_me' && p.balance > 0)
    .reduce((s, p) => s + p.balance, 0);
  const assets = wallet + savings + owedToMe;

  const iOwe = (state.people || [])
    .filter(p => p.status === 'active' && p.mode === 'i_owe' && p.balance < 0)
    .reduce((s, p) => s + Math.abs(p.balance), 0);
  const unpaidBills = (state.bills || [])
    .filter(b => !b.paid)
    .reduce((s, b) => s + (b.amount || 0), 0);
  const liabilities = iOwe + unpaidBills;

  return {
    wallet, savings, owedToMe, assets,
    iOwe, unpaidBills, liabilities,
    net: assets - liabilities
  };
}

function getPreviousNetWorth(){
  const h = state.netWorthHistory || [];
  return h.length > 0 ? h[h.length - 1].net : null;
}
/* ===== HAPTIC HELPERS (safe fallbacks — work with or without native plugin) ===== */
const _Hap = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics) || null;
async function _tryHaptic(method, opts){
  try{ if(_Hap && _Hap[method]) return await _Hap[method](opts || {}); }catch(_){}
  try{ if(navigator.vibrate) navigator.vibrate(opts && opts.duration ? opts.duration : 20); }catch(_){}
}
async function hapticTap(){ return _tryHaptic('impact', { style: 'LIGHT' }); }
async function hapticHeavy(){ return _tryHaptic('impact', { style: 'MEDIUM', duration: 30 }); }
async function hapticSuccess(){ return _tryHaptic('notification', { type: 'SUCCESS' }); }
async function hapticWarning(){ return _tryHaptic('notification', { type: 'WARNING' }); }
async function hapticError(){ return _tryHaptic('notification', { type: 'ERROR' }); }

/* ===== DATA SAFETY ===== */
const SAFETY_KEY='kwacha_safety_copy_v1';
const DAMAGED_KEY='kwacha_damaged_copy_v1';
let loadFailed=false;
let saveWarned=false;
function saveState(){
  if(loadFailed) return false; // never overwrite records we could not read
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
    saveWarned=false;
    return true;
  }catch(e){
    console.error(e);
    if(!saveWarned){ saveWarned=true; alert('Kwacha could NOT save your last change. Export a backup now and free some phone storage.'); }
    return false;
  }
}
// Copy the stored records before anything replaces them
function makeSafetyCopy(){
  try{
    const raw=localStorage.getItem(STORAGE_KEY);
    if(raw) localStorage.setItem(SAFETY_KEY,raw);
    return true;
  }catch(e){ console.error(e); return false; }
}
// Returns a problem description, or '' if the data looks like a Kwacha backup
function checkBackup(d){
  const isObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  if(!isObj(d)) return 'Not a Kwacha backup.';
  if(!Array.isArray(d.entries)&&!Array.isArray(d.people)&&!Array.isArray(d.agents)) return 'No Kwacha records found in this file.';
  for(const k of ['people','agents','entries','transactions','goals','bills','debts','recurringTemplates','savingsContributions','walletLedger']){
    if(d[k]!==undefined&&(!Array.isArray(d[k])||!d[k].every(isObj))) return 'Damaged section: '+k;
  }
  if((d.entries||[]).some(x=>!Number.isFinite(Number(x.amount)))) return 'An entry has an invalid amount.';
  if(d.settings!==undefined&&!isObj(d.settings)) return 'Damaged settings.';
  return '';
}
function loadState(){
  try{
    const raw=localStorage.getItem(STORAGE_KEY);
    if(raw){
      const p=JSON.parse(raw);
      // Migrate old agents → people
      if(p.agents&&!p.people){p.people=p.agents;delete p.agents;}
      state=Object.assign(state,p);
      state.settings=Object.assign({walletBalance:0,walletStartBalance:0,theme:'system',accent:'#4CAF50',budgets:{},customExpenseCats:[],customIncomeCats:[],sortMode:'recent',themeScheduleStart:18,themeScheduleEnd:6,firedBudgetAlerts:{},biometricEnabled:false,walletInitialized:false,userName:'',firedBillReminders:{},lastOverdueReminderDate:null,lastBudgetProcessedMonth:null,budgetRollover:{},budgetHistory:[],lastBackupReminderDate:null},p.settings||{});
       state.people=state.people||[];
  state.entries=state.entries||[];
  state.goals=state.goals||[];
  state.bills=state.bills||[];
  state.recurringTemplates=state.recurringTemplates||[];
state.nextPersonId=state.nextPersonId||(p.nextAgentId||1);
state.nextEntryId=state.nextEntryId||1;
state.nextGoalId=state.nextGoalId||1;
state.nextBillId=state.nextBillId||1;
state.nextTemplateId=state.nextTemplateId||1;
state.debts=state.debts||[];
state.recurringAuditLog=state.recurringAuditLog||[];
state.nextDebtId=state.nextDebtId||1;
state.nextPaymentId=state.nextPaymentId||1;
migrateDebts();
repairCounters();
}
storedPin=localStorage.getItem(PIN_KEY);
storedRecoveryHash=localStorage.getItem(RECOVERY_KEY);
pinAttempts=parseInt(localStorage.getItem('pin_attempts')||'0');
pinLockoutUntil=parseInt(localStorage.getItem('pin_lockout_until')||'0');
// Auto-mark goals as completed if they hit target
(state.goals||[]).forEach(g=>{
  if(!g.completed && g.current >= g.target && g.target > 0){
    g.completed = true;
    g.completedAt = new Date().toISOString();
  }
});
  }catch(e){
    console.error(e);
    loadFailed=true;
    try{ const raw=localStorage.getItem(STORAGE_KEY); if(raw) localStorage.setItem(DAMAGED_KEY,raw); }catch(_){}
    storedPin=localStorage.getItem(PIN_KEY);
    storedRecoveryHash=localStorage.getItem(RECOVERY_KEY);
    setTimeout(()=>alert('Kwacha could not read your records. Nothing will be overwritten, and new entries will NOT be saved. Restore a backup.'),500);
  }
}

/* ===== HELPERS ===== */
function fmt(n){if(state.settings.hideBalances)return 'K••••';const val=Number(n)||0;const sign=val<0?'-':'';return sign+'K'+Math.abs(val).toLocaleString('en-US',{maximumFractionDigits:0});}
function fmtDate(iso){const d=new Date(iso);return d.toLocaleDateString('en-US',{day:'2-digit',month:'short',year:'numeric'});}
function fmtDayShort(d){return d.toLocaleDateString('en-US',{weekday:'short'});}
function simpleHash(str){let h=0;for(let i=0;i<str.length;i++){h=((h<<5)-h)+str.charCodeAt(i);h|=0;}return 'h'+Math.abs(h).toString(36)+str.length;}
function escapeHtml(s){const d=document.createElement('div');d.textContent=s;return d.innerHTML;}
/* ===== UNDO DELETE ===== */
let _undoStack = [];
function pushUndo(label, restoreFn){
  const id = Date.now();
  _undoStack.push({ id, label, restoreFn });
  setTimeout(() => { _undoStack = _undoStack.filter(u => u.id !== id); }, 7000);
  showUndoToast(label, id);
}
function showUndoToast(label, id){
  const old = document.getElementById('undoToast');
  if(old) old.remove();
  const el = document.createElement('div');
  el.id = 'undoToast';
  el.style.cssText = 'position:fixed;bottom:calc(var(--nav-h) + 20px);left:50%;transform:translateX(-50%);background:var(--text);color:var(--bg);padding:12px 16px;border-radius:24px;font-size:14px;font-weight:500;display:flex;align-items:center;gap:14px;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:92%;';
  el.innerHTML = `<span style="flex:1;">${escapeHtml(label)}</span><button id="undoBtn" style="background:var(--accent);color:#fff;border:none;padding:6px 14px;border-radius:16px;font-size:13px;font-weight:700;cursor:pointer;">UNDO</button>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => { el.style.transition = 'opacity .2s'; el.style.opacity = '1'; });

  let _undoing = false; // Guard flag — only fire once
  const undoBtn = el.querySelector('#undoBtn');
  undoBtn.addEventListener('click', () => {
    if(_undoing) return;          // Already handled — ignore extra taps
    _undoing = true;

    // 1. IMMEDIATELY disable the button and hide the toast
    undoBtn.disabled = true;
    undoBtn.textContent = '✓';
    undoBtn.style.opacity = '0.6';
    undoBtn.style.pointerEvents = 'none';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';

    // 2. Remove from stack BEFORE running restore (prevents double-fire)
    const found = _undoStack.find(u => u.id === id);
    _undoStack = _undoStack.filter(u => u.id !== id);

    // 3. Run restore exactly once
    if(found){
      try{
        found.restoreFn();
        hapticSuccess();
        toast('Restored');
      }catch(err){
        console.error('Undo failed:', err);
        toast('Undo failed');
      }
    }

    // 4. Physically remove the toast
    setTimeout(() => { if(el.parentNode) el.remove(); }, 150);
  });

  setTimeout(() => { if(el.parentNode) el.remove(); }, 7000);
}
/* ===== EMPTY STATE HELPERS ===== */
function emptyState(opts){
  const { icon = '📭', title = 'Nothing here yet', sub = '', action = null } = opts || {};
  const btn = action
    ? `<button class="btn btn-primary" id="emptyActionBtn" style="margin-top:20px;max-width:240px;margin-left:auto;margin-right:auto;display:block;">${action.label}</button>`
    : '';
  const html = `
    <div class="empty-state" style="text-align:center;padding:56px 24px;">
      <div style="font-size:64px;line-height:1;margin-bottom:16px;opacity:.9;">${icon}</div>
      <div style="font-size:17px;font-weight:700;color:var(--text);margin-bottom:6px;">${title}</div>
      ${sub?`<div style="font-size:13px;color:var(--text-2);line-height:1.5;max-width:280px;margin:0 auto;">${sub}</div>`:''}
      ${btn}
    </div>`;
  if(action){
    setTimeout(() => {
      const b = document.getElementById('emptyActionBtn');
      if(b) b.addEventListener('click', action.onClick);
    }, 50);
  }
  return html;
}
  function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('show');clearTimeout(t._tid);t._tid=setTimeout(()=>t.classList.remove('show'),2200);}
function utf8ToBase64(str){
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for(let i=0;i<bytes.length;i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
function base64ToUtf8(b64){
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
  }
function fireNativeNotification(title, body){
  try{
    const cap = window.Capacitor;
    const LN = cap && cap.Plugins && cap.Plugins.LocalNotifications;
    if(LN && LN.schedule){
      LN.schedule({
        notifications: [{
          id: Math.floor(Math.random()*100000),
          title: title,
          body: body,
          smallIcon: 'ic_stat_icon_config_sample',
          schedule: { at: new Date(Date.now() + 1500) }
        }]
      });
      return true;
    }
  }catch(_){}
  // Fallback to browser API if available (PWA)
  try{
    if(window.Notification && Notification.permission === 'granted'){
      new Notification(title, { body });
      return true;
    }
  }catch(_){}
  return false;
  }

  function clearBudgetAlertsFor(category){
  if(!category) return;
  const now = new Date();
  const mk = now.getFullYear()+'-'+(now.getMonth()+1);
  const fired = state.settings.firedBudgetAlerts || {};
  delete fired['warn:'+category+':'+mk];
  delete fired[category+':'+mk];
  state.settings.firedBudgetAlerts = fired;
  }

  async function initNotificationChannel(){
  try{
    const cap = window.Capacitor;
    const LN = cap && cap.Plugins && cap.Plugins.LocalNotifications;
    if(!LN || !LN.createChannel) return;
    await LN.createChannel({
      id: 'kwacha_default',
      name: 'Kwacha Notifications',
      description: 'Budget alerts, goal reminders, and important updates',
      importance: 4,
      visibility: 1,
      vibration: true,
      lights: true
    });
  }catch(_){}
  }
function requirePin(message, onSuccess){
  if(!storedPin){ onSuccess(); return; }
  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">🔒 Confirm with PIN</div>
      <div class="sheet-info">${escapeHtml(message||'Enter your PIN to continue')}</div>
      <div style="text-align:center;margin:16px 0;">
        <input type="password" id="delPinInput" inputmode="numeric" maxlength="4"
          style="width:180px;text-align:center;font-size:26px;letter-spacing:14px;padding:14px 14px 14px 26px;" autofocus>
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="delPinCancel">Cancel</button>
        <button class="btn btn-primary" id="delPinOk">Confirm</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const input = sheet.querySelector('#delPinInput');
  const okBtn = sheet.querySelector('#delPinOk');
  const cancelBtn = sheet.querySelector('#delPinCancel');
  function attempt(){
  if(Date.now()<pinLockoutUntil){
    const s=Math.ceil((pinLockoutUntil-Date.now())/1000);
    toast(`🔒 Locked. Try again in ${s}s`);
    return;
  }
  const v = input.value.trim();
  if(pinMatches(v,storedPin)){
    upgradePin(v);
    pinAttempts=0;pinLockoutUntil=0;
    localStorage.removeItem('pin_attempts');
    localStorage.removeItem('pin_lockout_until');
    sheet.remove();
    onSuccess();
  } else {
    pinAttempts++;
    localStorage.setItem('pin_attempts',pinAttempts);
    if(pinAttempts>=10){
      pinLockoutUntil=Date.now()+5*60*1000;
      localStorage.setItem('pin_lockout_until',pinLockoutUntil);
      toast('🔒 Locked 5 minutes');
    } else if(pinAttempts>=5){
      pinLockoutUntil=Date.now()+30*1000;
      localStorage.setItem('pin_lockout_until',pinLockoutUntil);
      toast('🔒 Locked 30 seconds');
    } else {
      toast('Wrong PIN');
    }
    input.value = '';
    input.focus();
  }
  }
  cancelBtn.addEventListener('click', ()=>sheet.remove());
  okBtn.addEventListener('click', attempt);
  input.addEventListener('keydown', (e)=>{ if(e.key==='Enter') attempt(); });
  sheet.addEventListener('click', (e)=>{ if(e.target===sheet) sheet.remove(); });
  setTimeout(()=>input.focus(), 120);
  }
function isSameDay(a,b){return a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate();}
function startOfDay(d){const x=new Date(d);x.setHours(0,0,0,0);return x;}
function endOfDay(d){const x=new Date(d);x.setHours(23,59,59,999);return x;}
function startOfMonth(d){return new Date(d.getFullYear(),d.getMonth(),1);}
function endOfMonth(d){return new Date(d.getFullYear(),d.getMonth()+1,0,23,59,59);}
function startOfWeek(d){const x=startOfDay(d);const day=x.getDay();x.setDate(x.getDate()-day);return x;}
function endOfWeek(d){const x=endOfDay(d);const day=x.getDay();x.setDate(x.getDate()+(6-day));return x;}
function adjustWallet(amount, reason, refId){
  const before=state.settings.walletBalance, low=state.settings.lowWallet;
  state.settings.walletBalance += amount;
  if(low && before>=low && state.settings.walletBalance<low) setTimeout(()=>toast('⚠️ Wallet is below '+fmt(low)),1800);
  if(!state.walletLedger) state.walletLedger = [];
  state.walletLedger.push({
    delta: amount,
    reason: reason || 'manual',
    refId: refId || null,
    date: new Date().toISOString()
  });
  }

/* ===== CONFETTI ===== */
function fireConfetti(){
  const c=document.createElement('div');
  c.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden';
  document.body.appendChild(c);
  for(let i=0;i<60;i++){
    const p=document.createElement('div');
    const color=AVATAR_COLORS[Math.floor(Math.random()*AVATAR_COLORS.length)];
    const left=30+Math.random()*40;
    p.style.cssText=`position:absolute;left:${left}%;top:55%;width:${6+Math.random()*6}px;height:${10+Math.random()*8}px;background:${color};border-radius:2px;`;
    const dx=(Math.random()-.5)*400;
    const dy=-100-Math.random()*250;
    const rot=Math.random()*720-360;
    p.animate([
      {transform:'translate(0,0) rotate(0deg)',opacity:1},
      {transform:`translate(${dx}px,${dy}px) rotate(${rot}deg)`,opacity:1,offset:.6},
      {transform:`translate(${dx*1.2}px,${dy+500}px) rotate(${rot*1.5}deg)`,opacity:0}
    ],{duration:1600+Math.random()*800,easing:'cubic-bezier(.2,.8,.4,1)',fill:'forwards'});
    c.appendChild(p);
  }
  setTimeout(()=>c.remove(),3000);
}

/* ===== THEME ===== */
function applyTheme(){
  const t=state.settings.theme;
  const h=new Date().getHours();
  const s=state.settings.themeScheduleStart||18;
  const e2=state.settings.themeScheduleEnd||6;
  const inSchedule=s<=e2?(h>=s||h<e2):(h>=s||h<e2);
  const isDark=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches)||(t==='auto'&&inSchedule);
  document.documentElement.setAttribute('data-theme',isDark?'dark':'light');
  document.documentElement.style.setProperty('--accent',state.settings.accent);
  document.querySelector('meta[name="theme-color"]').setAttribute('content',state.settings.accent);
  const ts=document.getElementById('themeSub');if(ts)ts.textContent=t==='auto'?'Auto (6PM–6AM)':t.charAt(0).toUpperCase()+t.slice(1);
  const sel=document.getElementById('themeSelect');if(sel)sel.value=t;
  document.querySelectorAll('.swatch').forEach(s=>s.classList.toggle('active',s.dataset.color.toLowerCase()===state.settings.accent.toLowerCase()));
}
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(state.settings.theme==='system'){applyTheme();renderStats();}});
const warnSel = document.getElementById('warnSelect');
if(warnSel){
  warnSel.value = String(state.settings.budgetWarnThreshold || 80);
  const ws = document.getElementById('warnSub'); if(ws) ws.textContent = (state.settings.budgetWarnThreshold||80)+'%';
  warnSel.addEventListener('change', (e) => {
    state.settings.budgetWarnThreshold = parseInt(e.target.value) || 80;
    const s = document.getElementById('warnSub'); if(s) s.textContent = state.settings.budgetWarnThreshold+'%';
    saveState();
  });
}
/* ===== AUTH ===== */
function checkLock(){
  const ls=document.getElementById('lockScreen');
  const hs=document.getElementById('homeScreen');
  if(!ls){console.warn('checkLock: #lockScreen missing');return;}
  if(storedPin){
    ls.classList.remove('hidden');
    if(hs)hs.classList.remove('active');
  } else {
    ls.classList.add('hidden');
  }
}
function updatePinDots(){document.querySelectorAll('#pinDots .pin-dot').forEach((d,i)=>d.classList.toggle('filled',i<pinBuffer.length));}
function handlePinInput(num){
  if(Date.now()<pinLockoutUntil){
    const s=Math.ceil((pinLockoutUntil-Date.now())/1000);
    toast(`🔒 Locked. Try again in ${s}s`);
    return;
  }
  if(pinBuffer.length<4){
    pinBuffer+=num;updatePinDots();
    if(pinBuffer.length===4){
      setTimeout(()=>{
if(pinMatches(pinBuffer,storedPin)){
  upgradePin(pinBuffer);
  pinAttempts=0;pinLockoutUntil=0;
  localStorage.removeItem('pin_attempts');
  localStorage.removeItem('pin_lockout_until');
  const ls=document.getElementById('lockScreen');
  const hs=document.getElementById('homeScreen');
  if(ls)ls.classList.add('hidden');
  if(hs)hs.classList.add('active');
  renderAll();
}else{
          pinAttempts++;
          localStorage.setItem('pin_attempts',pinAttempts);
          if(pinAttempts>=10){
            pinLockoutUntil=Date.now()+5*60*1000;
            localStorage.setItem('pin_lockout_until',pinLockoutUntil);
            toast('🔒 10 wrong attempts. Locked 5 minutes.');
          }else if(pinAttempts>=5){
            pinLockoutUntil=Date.now()+30*1000;
            localStorage.setItem('pin_lockout_until',pinLockoutUntil);
            toast('🔒 5 wrong attempts. Locked 30 seconds.');
          }else{
            toast(`Wrong PIN (${pinAttempts}/5)`);
          }
        }
        pinBuffer='';updatePinDots();
      },150);
    }
  }
}

/* ===== NAV ===== */
function switchScreen(id){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.screen===id));
  window.scrollTo(0,0);
  if(id==='statsScreen')renderStats();
  if(id==='txnScreen')renderEntries();
  if(id==='goalsScreen')renderGoals();
  if(id==='peopleScreen')renderAgents();
  if(id==='homeScreen')renderHomeDashboard();
if(id==='settingsScreen'){renderBudgetsList();renderCustomCatsList();renderRecurringList();renderSMSLogList();renderSummary();}
}
document.getElementById('bottomNav').addEventListener('click',(e)=>{
  const item=e.target.closest('.nav-item');if(!item)return;
  exitSelectionMode();
  switchScreen(item.dataset.screen);
});

/* ===== SUMMARY ===== */
function renderSummary(){
  const active = state.people.filter(a => a.status === 'active');
  const owed = active.filter(a => a.mode === 'owes_me' && a.balance > 0).reduce((s, a) => s + a.balance, 0);
  const owe = Math.abs(active.filter(a => a.mode === 'i_owe' && a.balance < 0).reduce((s, a) => s + a.balance, 0));
  const net = owed - owe;

  const now = new Date();
  const overdueCount = active.filter(a => a.dueDate && new Date(a.dueDate) < now && a.balance !== 0).length;

  const dotm = document.getElementById('debtOwedToMe');
  if(dotm) dotm.textContent = fmt(owed);
  const dio = document.getElementById('debtIOwe');
  if(dio) dio.textContent = owe > 0 ? '-' + fmt(owe) : 'K0';
  const dn = document.getElementById('debtNet');
  if(dn) dn.textContent = (net >= 0 ? '+' : '') + fmt(net);
  const dov = document.getElementById('debtOverdue');
  if(dov) dov.textContent = overdueCount;

  const sw = document.getElementById('sumWallet');
  if(sw) sw.textContent = fmt(state.settings.walletBalance);
  const wsb = document.getElementById('walletSub');
  if(wsb) wsb.textContent = fmt(state.settings.walletBalance);


  const ewb2 = document.getElementById('editWalletBtn');
  if(ewb2){
    if(state.settings.walletInitialized){
      ewb2.textContent = '🔒 Locked';
      ewb2.disabled = true;
      ewb2.style.opacity = '0.5';
      ewb2.style.cursor = 'not-allowed';
    } else {
      ewb2.textContent = 'Set Starting Cash';
      ewb2.disabled = false;
      ewb2.style.opacity = '1';
      ewb2.style.cursor = 'pointer';
    }
  }
  const hint = document.getElementById('walletLockHint');
  if(hint) hint.style.display = state.settings.walletInitialized ? 'block' : 'none';
  }
  
/* ===== HOME STATS ===== */
// "1500+750-200" -> 2050; anything else is invalid
function sumAmount(v){
  const t=String(v).replace(/[\s,]/g,'');
  if(!/^\d+(\.\d+)?([+-]\d+(\.\d+)?)*$/.test(t)) return NaN;
  return t.match(/[+-]?[\d.]+/g).reduce((a,n)=>a+Number(n),0);
}
// Reminder message and statement for one person
function addShareButtons(a,payments){
  const body=document.getElementById('detailBody');
  if(!body||body.querySelector('#shareRow')) return;
  const money=n=>'K'+Math.abs(Number(n)||0).toLocaleString('en-US',{maximumFractionDigits:2});
  const send=async text=>{
    try{
      const sh=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.Share;
      if(sh){await sh.share({text});return;}
      if(navigator.share){await navigator.share({text});return;}
      await navigator.clipboard.writeText(text);toast('Copied');
    }catch(e){console.log('Share closed',e);}
  };
  const row=document.createElement('div');row.id='shareRow';
  row.style.cssText='display:flex;gap:8px;margin-bottom:14px;';
  const add=(label,make)=>{
    const b=document.createElement('button');b.type='button';b.className='btn btn-secondary';b.style.flex='1';b.textContent=label;
    b.addEventListener('click',()=>send(make()));row.append(b);
  };
  const owesMe=a.mode==='owes_me'&&a.balance>0;
  if(owesMe) add('💬 Remind',()=>'Hi '+a.name+', just a friendly reminder about the '+money(a.balance)+(a.dueDate?' due on '+fmtDate(a.dueDate):'')+'. Thank you.');
  add('🧾 Statement',()=>{
    const lines=payments.filter(p=>!p.reversed&&p.reversalOf==null).reverse()
      .map(p=>fmtDate(p.date)+'  '+(p.cashDirection==='in'?'received ':'gave ')+money(p.amount));
    const flip=a.balance<0;
    const who=Math.abs(a.balance)<0.01?'Settled':((a.mode==='owes_me')!==flip?a.name+' owes: ':'I owe '+a.name+': ')+money(a.balance);
    return 'Statement for '+a.name+'\n'+lines.join('\n')+'\n'+who;
  });
  if(owesMe&&a.status!=='settled'){
    const f=document.createElement('button');f.type='button';f.className='btn btn-secondary';f.style.flex='1';f.textContent='🤝 Forgive';
    f.addEventListener('click',()=>forgiveDebt(a.id));row.append(f);
  }
  body.querySelector('.detail-actions').after(row);
  if(a.status!=='settled'&&a.balance){
    const age=document.createElement('div');age.style.cssText='font-size:12px;color:var(--text-2);margin-bottom:12px;';
    age.textContent='Debt age: '+debtAge(a)+' day(s)';row.after(age);
  }
}

// Hide/show balances from the green wallet card
function addEyeButton(){
  const card=document.getElementById('homeWalletCard');
  if(!card) return;
  let b=document.getElementById('hideBal');
  if(!b){
    b=document.createElement('button');b.type='button';b.id='hideBal';
    b.style.cssText='position:absolute;top:14px;right:14px;z-index:5;min-width:44px;height:44px;padding:0 12px;border:none;border-radius:22px;background:rgba(255,255,255,.22);color:#fff;font-size:15px;font-weight:700;';
    b.addEventListener('click',e=>{
      e.stopPropagation();
      const flip=()=>{state.settings.hideBalances=!state.settings.hideBalances;saveState();renderAll();renderHomeDashboard();};
      if(state.settings.hideBalances) requirePin('Enter your PIN to show balances',flip); else flip();
    });
    card.appendChild(b);
  }
  b.textContent=state.settings.hideBalances?'👁 Show':'🙈 Hide';
}

function debtAge(a){
  const d=(state.debts||[]).find(x=>x.personId===a.id);
  const from=new Date((d&&d.createdDate)||a.createdAt);
  return Math.max(0,Math.floor((Date.now()-from)/86400000))||0;
}
// Close a debt owed to me without adding any money to the wallet
function forgiveDebt(personId){
  const a=state.people.find(x=>x.id===personId);
  if(!a||a.mode!=='owes_me'||!(a.balance>0)) return;
  if(!confirm('Forgive '+fmt(a.balance)+' owed by '+a.name+'? Your wallet will not change.')) return;
  const debt=getDebt(personId), now=new Date().toISOString();
  if(debt){debt.forgivenAmount=a.balance;debt.forgivenDate=now;debt.status='settled';debt.remainingAmount=0;debt.updatedAt=now;}
  a.status='settled';a.balance=0;a.updatedAt=now;
  saveState();closeDetail();renderAll();renderHomeDashboard();toast('Debt forgiven');
}
function addDebtAndWalletInfo(box,backupNote){
  const open=(state.people||[]).filter(a=>a.status!=='settled'&&a.balance);
  const today=new Date();today.setHours(0,0,0,0);
  const week=new Date(today);week.setDate(week.getDate()+7);
  const due=open.filter(a=>a.dueDate&&new Date(a.dueDate)<week);
  const sum=mode=>due.filter(a=>a.mode===mode).reduce((t,a)=>t+Math.abs(a.balance),0);
  const low=state.settings.lowWallet||0;
  const div=document.createElement('div');div.style.cssText='font-size:13px;margin-bottom:14px;';
  let h='';
  if(low&&state.settings.walletBalance<low) h+='<div style="color:var(--red);font-weight:700;margin-bottom:6px;">⚠️ Wallet is below '+fmt(low)+'</div>';
  if(open.length){
    h+='<div style="font-weight:700;">Debts</div><div>Due within 7 days or overdue: to me '+fmt(sum('owes_me'))+', from me '+fmt(sum('i_owe'))+'</div>';
    h+=open.map(a=>({a,n:debtAge(a)})).sort((x,y)=>y.n-x.n).slice(0,3)
      .map(x=>'<div style="color:var(--text-2);">'+escapeHtml(x.a.name)+(x.a.mode==='owes_me'?' owes me ':': I owe ')+fmt(Math.abs(x.a.balance))+' · '+x.n+' day(s)</div>').join('');
  }
  div.innerHTML=h+'<button type="button" style="background:none;border:none;padding:4px 0;color:var(--accent);font-size:12px;">'+(low?'Low-wallet warning: '+fmt(low):'Set a low-wallet warning')+' · change</button>';
  div.querySelector('button').addEventListener('click',()=>{
    formSheet('Low-wallet warning',[{id:'n',label:'Warn me below (0 = off)',num:true,value:low}],v=>{
      state.settings.lowWallet=v.n;saveState();renderHomeDashboard();
    });
  });
  const setting=div.querySelector('button');
  placeCard('secSettings','settingsScreen',[backupNote,setting]);
  if(!div.textContent.trim()) return;
  box.children[0].after(div);
}

// Year view, debt payoff, wishlist, event budgets, reminders
function renderPlanCard(){
  const box=document.createElement('div');
  const st=state.settings, y=new Date().getFullYear();
  const title=t=>'<div style="font-weight:700;margin:14px 0 6px;">'+t+'</div>';
  const line=(l,r)=>'<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:3px 0;"><span>'+l+'</span><span style="white-space:nowrap;">'+r+'</span></div>';
  const button=(act,t,n)=>'<button type="button" data-act="'+act+'" data-n="'+(n??'')+'" style="background:none;border:none;padding:4px 6px 4px 0;color:var(--accent);font-size:13px;">'+t+'</button>';
  // 21: month by month
  const months=Array(12).fill(0);
  state.entries.forEach(e=>{const d=new Date(e.date);if(e.type==='expense'&&d.getFullYear()===y)months[d.getMonth()]+=e.amount;});
  const max=Math.max(...months);
  let h='<div data-sec="year"><div style="font-weight:700;margin-bottom:6px;">Spending in '+y+' · '+fmt(months.reduce((a,b)=>a+b,0))+'</div>';
  h+=months.map((v,i)=>v?line(new Date(y,i,1).toLocaleString('en',{month:'short'})+(v===max?' 🔺':''),fmt(v)):'').join('');
  // 41: payoff planner
  const owe=(state.people||[]).filter(a=>a.status!=='settled'&&a.mode==='i_owe'&&a.balance<0).reduce((t,a)=>t-a.balance,0);
  h+='</div><div data-sec="payoff">';
  h+=title('Debt payoff plan');
  if(owe){
    const pay=st.monthlyPay||0;
    h+=line('I owe',fmt(owe))+(pay?line('Paying '+fmt(pay)+' a month',Math.ceil(owe/pay)+' month(s)'):'')+button('pay','Set monthly payment');
  }else h+='<div style="font-size:12px;">You owe nothing 🎉</div>';
  // 45: wishlist
  h+='</div><div data-sec="goals">';
  h+=title('Wishlist');
  h+=(st.wishlist||[]).map((w,n)=>line((n+1)+'. '+escapeHtml(w.name),fmt(w.cost)+' '+(n?button('up','↑',n):'')+button('delWish','✕',n))).join('')+button('wish','+ Add wish');
  // 62: event budgets (tracking only)
  h+=title('Event budgets');
  h+=(st.events||[]).map((v,n)=>line(escapeHtml(v.name)+(v.spent>v.budget?' ⚠️':''),fmt(v.spent)+' of '+fmt(v.budget))+button('spent','+ Spent',n)+button('delEvent','Remove',n)).join('')+button('event','+ Add event');
  // 51: evening reminder
  h+='</div><div data-sec="remind">';
  h+=title('Reminders')+button('remind',st.reminderHour!=null?'Evening reminder at '+String(st.reminderHour).padStart(2,'0')+':'+String(st.reminderMinute||0).padStart(2,'0')+' · change':'Turn on evening reminder');
  box.innerHTML=h+'</div>';
  const done=()=>{saveState();renderAll();renderHomeDashboard();};
  box.querySelectorAll('[data-act]').forEach(b=>b.addEventListener('click',()=>{
    const act=b.dataset.act, n=Number(b.dataset.n);
    if(act==='pay') return formSheet('Debt payoff',[{id:'v',label:'What can you pay each month?',num:true,value:st.monthlyPay||''}],v=>{st.monthlyPay=v.v;done();});
    if(act==='wish') return formSheet('New wish',[{id:'name',label:'What do you wish to buy?'},{id:'v',label:'Price',num:true}],v=>{(st.wishlist||(st.wishlist=[])).push({name:v.name,cost:v.v});done();});
    if(act==='event') return formSheet('New event',[{id:'name',label:'Event name'},{id:'v',label:'Budget',num:true}],v=>{(st.events||(st.events=[])).push({name:v.name,budget:v.v,spent:0});done();});
    if(act==='spent') return formSheet('Spent on '+st.events[n].name,[{id:'v',label:'Amount (planning only, wallet unchanged)',num:true}],v=>{st.events[n].spent+=v.v;done();});
    if(act==='remind') return formSheet('Evening reminder',[{id:'t',label:'Time (leave empty to turn off)',type:'time',optional:true,value:st.reminderHour!=null?String(st.reminderHour).padStart(2,'0')+':00':'20:00'}],v=>{
      st.reminderHour=v.t?Number(v.t.split(':')[0]):null;st.reminderMinute=v.t?Number(v.t.split(':')[1]):0;
      const LN=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.LocalNotifications;
      if(v.t&&LN)LN.requestPermissions().then(scheduleReminders).catch(()=>{});
      done();
    });
    if(act==='up')[st.wishlist[n-1],st.wishlist[n]]=[st.wishlist[n],st.wishlist[n-1]];
    if(act==='delWish')st.wishlist.splice(n,1);
    if(act==='delEvent'){if(!confirm('Remove this event?'))return;st.events.splice(n,1);}
    done();
  }));
  const sec=n=>box.querySelector('[data-sec="'+n+'"]');
  placeCard('secYear','toolHolder',[sec('year')]);
  placeCard('secPayoff','toolHolder',[sec('payoff')]);
  placeCard('secWish','toolHolder',[sec('goals')]);
  placeCard('secRemind','settingsScreen',[sec('remind')]);
}
// 37 and 51: phone notifications
let reminderQueue=Promise.resolve();
function scheduleReminders(){
  reminderQueue=reminderQueue.then(async()=>{
    const LN=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.LocalNotifications;
    if(!LN) return;
    const old=JSON.parse(localStorage.getItem('kwacha_reminder_ids')||'[]');
    if(old.length) await LN.cancel({notifications:old.map(id=>({id}))});
    const list=[], base={channelId:'kwacha_default',title:'Kwacha'};
    const hr=state.settings.reminderHour;
    if(hr!=null) list.push({...base,id:900001,body:'Record what you spent today.',schedule:{on:{hour:hr,minute:state.settings.reminderMinute||0},allowWhileIdle:true}});
    (state.people||[]).filter(a=>a.status!=='settled'&&a.balance&&a.dueDate).forEach(a=>{
      [1,0].forEach(before=>{
        const at=new Date(a.dueDate);at.setDate(at.getDate()-before);at.setHours(9,0,0,0);
        if(at>new Date()) list.push({...base,id:1000000+Number(a.id)*2+before,body:(a.mode==='owes_me'?a.name+' is due to pay you ':'Your payment to '+a.name+' is due ')+(before?'tomorrow.':'today.'),schedule:{at,allowWhileIdle:true}});
      });
    });
    if(list.length) await LN.schedule({notifications:list});
    localStorage.setItem('kwacha_reminder_ids',JSON.stringify(list.map(x=>x.id)));
  }).catch(e=>console.log('Reminders',e));
  return reminderQueue;
}

// Month changes, daily limit, unusual spending, cash count, shopping list
function renderToolsCard(){
  const anchor=document.getElementById('homeWhereCard');
  if(!anchor) return;
  let box=document.getElementById('homeToolsCard');
  if(!box){
    box=document.createElement('div');
  }
  const now=new Date(), y=now.getFullYear(), m=now.getMonth(), day=now.getDate();
  const spent=(from,to)=>state.entries.filter(e=>e.type==='expense'&&new Date(e.date)>=from&&new Date(e.date)<to)
    .reduce((t,e)=>{t[e.category]=(t[e.category]||0)+e.amount;return t;},{});
  const sum=o=>Object.values(o).reduce((t,v)=>t+v,0);
  const name=id=>{const c=getCat(id);return c.emoji+' '+escapeHtml(c.name);};
  const title=t=>'<div style="font-weight:700;margin:14px 0 6px;">'+t+'</div>';
  const line=(l,r)=>'<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:3px 0;"><span>'+l+'</span><span style="white-space:nowrap;">'+r+'</span></div>';
  const button=(act,t)=>'<button type="button" data-act="'+act+'" style="background:none;border:none;padding:6px 0;color:var(--accent);font-size:13px;">'+t+'</button>';

  // 15: daily limit
  const limit=state.settings.dailyLimit||0;
  const today=sum(spent(new Date(y,m,day),new Date(y,m,day+1)));
  let h='<div data-sec="money"><div style="font-weight:700;">Spent today: '+fmt(today)+'</div>';
  if(limit) h+='<div style="font-size:12px;color:'+(today>limit?'var(--red)':'var(--text-2)')+';">'+(today>limit?'⚠️ Over your limit by '+fmt(today-limit):fmt(limit-today)+' left of '+fmt(limit))+'</div>';
  h+=button('limit',limit?'Change daily limit':'Set a daily limit');

  // 11: this month against the same days last month
  const end=Math.min(day,new Date(y,m,0).getDate());
  const cur=spent(new Date(y,m,1),new Date(y,m,day+1)), prev=spent(new Date(y,m-1,1),new Date(y,m-1,end+1));
  const changes=[...new Set([...Object.keys(cur),...Object.keys(prev)])]
    .map(id=>[id,(cur[id]||0)-(prev[id]||0)]).filter(x=>x[1]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,5);
  h+='</div><div data-sec="changes">';
  h+=title('Changes from last month');
  h+=changes.length?changes.map(([id,d])=>line(name(id),(d>0?'▲ ':'▼ ')+fmt(Math.abs(d)))).join(''):'<div style="font-size:12px;">No changes to show yet</div>';

  // 19: last 7 days at least double the usual week (4 weeks before)
  const week=spent(new Date(y,m,day-6),new Date(y,m,day+1)), before=spent(new Date(y,m,day-34),new Date(y,m,day-6));
  const odd=Object.keys(week).filter(id=>before[id]&&week[id]>=1000&&week[id]>=2*before[id]/4);
  if(odd.length) h+=title('⚠️ Unusual spending this week')+odd.map(id=>line(name(id),fmt(week[id])+' (usual '+fmt(Math.round(before[id]/4))+')')).join('');

  // 33 and 34: count cash
  h+='</div><div data-sec="money2">';
  h+=title('Cash check')+button('count','Count my cash');
  h+=(state.settings.cashChecks||[]).slice(-3).reverse().map(c=>line(fmtDate(c.date)+' · '+escapeHtml(c.reason),(c.diff<0?'−':'+')+fmt(Math.abs(c.diff)))).join('');

  // 61: shopping list
  const list=state.settings.shopping||[];
  const total=list.reduce((t,i)=>t+i.cost,0);
  h+=title('Shopping list'+(list.length?' · '+fmt(total):''));
  h+=list.map((i,n)=>line(escapeHtml(i.name),fmt(i.cost)+' <button type="button" data-act="del" data-n="'+n+'" style="border:none;background:none;color:var(--red);padding:0 8px;">✕</button>')).join('');
  if(total>state.settings.walletBalance) h+='<div style="font-size:12px;color:var(--red);">This is more than your wallet.</div>';
  h+=button('add','+ Add item');
  box.innerHTML=h+'</div>';
  renderPlanCard();scheduleReminders();

  const done=()=>{saveState();renderAll();renderHomeDashboard();};
  box.querySelectorAll('[data-act]').forEach(b=>b.addEventListener('click',()=>{
    const act=b.dataset.act;
    if(act==='del'){state.settings.shopping.splice(Number(b.dataset.n),1);done();return;}
    if(act==='add') return formSheet('Add to shopping list',[{id:'name',label:'Item'},{id:'cost',label:'Estimated cost',num:true}],v=>{
      (state.settings.shopping||(state.settings.shopping=[])).push({name:v.name,cost:v.cost});done();
    });
    if(act==='limit') return formSheet('Daily spending limit',[{id:'n',label:'Limit (0 = off)',num:true,value:limit}],v=>{state.settings.dailyLimit=v.n;done();});
    formSheet('Count my cash',[{id:'n',label:'Cash you have right now',num:true},{id:'reason',label:'If it differs, what happened?',optional:true}],v=>{
      const diff=Math.round((v.n-state.settings.walletBalance)*100)/100;
      if(!diff){toast('Your cash matches ✓');return;}
      if(!confirm((diff<0?'Missing ':'Extra ')+fmt(Math.abs(diff))+'. Update your wallet?')) return false;
      (state.settings.cashChecks||(state.settings.cashChecks=[])).push({date:new Date().toISOString(),diff,reason:v.reason||'Not sure'});
      adjustWallet(diff,'cash_count');done();toast('Wallet updated');
    });
  }));
  const sec=n=>box.querySelector('[data-sec="'+n+'"]');
  placeCard('secMoney','toolHolder',[sec('money'),sec('money2')]);
  placeCard('secChanges','toolHolder',[sec('changes')]);
}

/* ===== WHERE YOUR KWACHA GOES ===== */
// Entry form in the same style as the rest of the app
function formSheet(title,fields,onSave){
  const o=document.createElement('div');o.className='overlay';
  o.innerHTML='<div class="sheet"><div class="sheet-handle"></div><div class="sheet-title"></div>'+
    fields.map(f=>'<div class="form-group"><label class="form-label"></label><input data-f="'+f.id+'" type="'+(f.type||'text')+'"'+(f.num?' inputmode="tel" placeholder="0"':'')+(f.type==='password'?' inputmode="numeric" maxlength="4" autocomplete="off"':'')+'></div>').join('')+
    '<div class="btn-row"><button type="button" class="btn btn-secondary">Cancel</button><button type="button" class="btn btn-primary">Save</button></div></div>';
  o.querySelector('.sheet-title').textContent=title;
  fields.forEach((f,i)=>{if(f.type==='secret')o.querySelector('[data-f="'+f.id+'"]').type='password';o.querySelectorAll('.form-label')[i].textContent=f.label;o.querySelector('[data-f="'+f.id+'"]').value=f.value??'';});
  const [cancel,save]=o.querySelectorAll('.btn-row button');
  cancel.addEventListener('click',()=>o.remove());
  save.addEventListener('click',()=>{
    const out={};
    for(const f of fields){
      const raw=o.querySelector('[data-f="'+f.id+'"]').value.trim();
      if(!raw&&!f.optional){toast('Please fill in: '+f.label);return;}
      out[f.id]=f.num?sumAmount(raw):raw;
      if(f.num&&!(out[f.id]>=0)){toast('Enter a valid number');return;}
    }
    if(onSave(out)!==false) o.remove();
  });
  document.body.appendChild(o);
}
// Tool buttons and Settings in the top bar
(function setupTopBar(){
  setTimeout(()=>{
    const holder=document.createElement('div');holder.id='toolHolder';holder.style.display='none';document.body.appendChild(holder);
    const open=(title,ids)=>{
      renderHomeDashboard();
      setTimeout(()=>{
        const o=document.createElement('div');o.className='overlay';
        o.innerHTML='<div class="sheet" style="max-height:85vh;overflow-y:auto;"><div class="sheet-handle"></div><div class="sheet-title">'+title+'</div></div>';
        const sheet=o.firstChild;
        ids.forEach(id=>{const c=document.getElementById(id);if(c){c.style.margin='0 0 12px';sheet.appendChild(c);}});
        const close=document.createElement('button');close.type='button';close.className='btn btn-secondary';close.style.width='100%';close.textContent='Close';
        close.addEventListener('click',()=>{ids.forEach(id=>{const c=document.getElementById(id);if(c)holder.appendChild(c);});o.remove();});
        sheet.appendChild(close);document.body.appendChild(o);
      },30);
    };
    const nav=document.querySelector('.nav-item[data-screen="settingsScreen"]');
    const tools={txnScreen:['🧰','Money tools',['secMoney']],peopleScreen:['🧮','Debt payoff',['secPayoff']],goalsScreen:['🎁','Wishes and events',['secWish']],statsScreen:['📈','Trends',['secChanges','secYear']]};
    ['homeScreen','peopleScreen','txnScreen','goalsScreen','statsScreen'].forEach(id=>{
      const header=document.querySelector('#'+id+' .app-header');
      if(!header) return;
      let bar=header.querySelector('.header-actions');
      if(!bar){bar=document.createElement('div');bar.className='header-actions';header.appendChild(bar);}
      const add=(icon,label,fn)=>{const b=document.createElement('button');b.type='button';b.className='icon-btn';b.title=label;b.setAttribute('aria-label',label);b.textContent=icon;b.addEventListener('click',fn);bar.appendChild(b);};
      if(tools[id]) add(tools[id][0],tools[id][1],()=>open(tools[id][1],tools[id][2]));
      if(nav) add('⚙️','Settings',()=>nav.click());
    });
    if(nav) nav.style.display='none';
    renderHomeDashboard();
  },0);
})();
function placeCard(id,screenId,nodes){
  const screen=document.getElementById(screenId);
  if(!screen) return;
  let card=document.getElementById(id);
  if(!card){
    card=document.createElement('div');card.id=id;
    card.style.cssText='margin:16px 20px;background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:16px;box-shadow:var(--shadow);';
    screen.appendChild(card);
  }
  card.replaceChildren(...nodes);
}
function renderWhereCard(){
  const anchor=document.getElementById('homeInsightCard');
  if(!anchor) return;
  let box=document.getElementById('homeWhereCard');
  if(!box){
    box=document.createElement('div');box.id='homeWhereCard';
    box.style.cssText='margin:0 20px 16px;background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:16px;box-shadow:var(--shadow);';
    anchor.after(box);
  }
  const now=new Date(), y=now.getFullYear(), m=now.getMonth(), day=now.getDate();
  const today=new Date(y,m,day);
  const last=(yy,mm)=>new Date(yy,mm+1,0).getDate();
  const spending=state.entries.filter(e=>e.type==='expense');
  const between=(from,to)=>spending.filter(e=>{const d=new Date(e.date);return d>=from&&d<to;});
  const thisMonth=between(new Date(y,m,1),new Date(y,m,day+1));
  // same days of last month, so the comparison is fair
  const lastMonth=between(new Date(y,m-1,1),new Date(y,m-1,Math.min(day,last(y,m-1))+1));
  const total=list=>list.reduce((t,e)=>{t[e.category]=(t[e.category]||0)+e.amount;return t;},{});
  const cur=total(thisMonth), prev=total(lastMonth);

  // Safe to spend today
  const payday=state.settings.payday||1;
  const payIn=mm=>new Date(y,mm,Math.min(payday,last(y,mm)));
  const next=payIn(m)>today?payIn(m):payIn(m+1);
  const days=Math.max(1,Math.round((next-today)/86400000));
  const bills=(state.bills||[]).filter(b=>!b.paid&&new Date(b.dueDate)<next).reduce((t,b)=>t+(Number(b.amount)||0),0);
  const free=(Number(state.settings.walletBalance)||0)-bills;

  const title=t=>'<div style="font-weight:700;margin:14px 0 6px;">'+t+'</div>';
  const row=(l,r)=>'<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:3px 0;"><span>'+l+'</span><span style="white-space:nowrap;">'+r+'</span></div>';
  const small=t=>'<div style="font-size:12px;color:var(--text-2);">'+t+'</div>';

  let html='<div style="font-weight:700;">Safe to spend per day</div>'+
    '<div style="font-size:26px;font-weight:800;">'+fmt(Math.max(0,Math.floor(free/days)))+'</div>'+
    small(days+' day(s) to payday · '+fmt(bills)+' kept for bills')+
    (free<0?small('Your bills are '+fmt(-free)+' more than your wallet.'):'')+
    '<button type="button" id="setPayday" style="background:none;border:none;padding:4px 0;color:var(--accent);font-size:12px;">Payday: day '+payday+' · change</button>';

  html+=title('Top money eaters this month');
  const top=Object.entries(cur).sort((a,b)=>b[1]-a[1]).slice(0,5);
  html+=top.length?top.map(([id,v],i)=>{
    const c=getCat(id), p=prev[id];
    const change=!p?'new':v===p?'same':(v>p?'▲':'▼')+Math.round(Math.abs(v-p)/p*100)+'%';
    return row((i+1)+'. '+c.emoji+' '+escapeHtml(c.name), fmt(v)+' <small>'+change+'</small>');
  }).join('')+small('Compared with the same days last month'):small('No expenses yet');

  const groups={};
  thisMonth.filter(e=>e.amount<=1000).forEach(e=>{
    const name=(e.note||'').trim()||getCat(e.category).name, k=name.toLowerCase();
    (groups[k]=groups[k]||{name,n:0,sum:0});groups[k].n++;groups[k].sum+=e.amount;
  });
  const leaks=Object.values(groups).filter(g=>g.n>=3).sort((a,b)=>b.sum-a.sum).slice(0,3);
  html+=title('Small leaks (K1,000 or less, 3+ times)')+
    (leaks.length?leaks.map(g=>row(escapeHtml(g.name)+', '+g.n+' times',fmt(g.sum))).join(''):small('None found this month'));

  const at=Number(localStorage.getItem('kwacha_last_backup'))||0;
  const age=at?Math.floor((Date.now()-at)/86400000):null;
  const note=age===null?'No backup recorded yet.':age===0?'Last backup: today.':'Last backup was '+age+' day(s) ago.';
  setTimeout(renderToolsCard,0);
  box.innerHTML='<div></div>'+html;
  const backupNote=document.createElement('div');
  backupNote.style.cssText='font-size:13px;margin-bottom:6px;color:'+(age===null||age>=7?'var(--red)':'var(--text-2)')+';';
  backupNote.textContent=note;
  addEyeButton();
  addDebtAndWalletInfo(box,backupNote);
  box.querySelector('#setPayday').addEventListener('click',()=>{
    formSheet('Payday',[{id:'d',label:'Day of the month you get paid (1-31)',num:true,value:payday}],v=>{
      if(!Number.isInteger(v.d)||v.d<1||v.d>31){toast('Enter a day from 1 to 31');return false;}
      state.settings.payday=v.d;saveState();renderWhereCard();
    });
  });
}

function renderHomeDashboard(){
  renderWhereCard();
  const now = new Date();
  const ms = startOfMonth(now), me = endOfMonth(now);
  const monthEntries = state.entries.filter(e=>{const d=new Date(e.date);return d>=ms&&d<=me;});
  const monthIncome = monthEntries.filter(e=>e.type==='income').reduce((s,e)=>s+e.amount,0);
  const monthExpense = monthEntries.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amount,0);
  const netMonth = monthIncome - monthExpense;

  // === Wallet hero ===
  const wv = document.getElementById('homeWalletValue');
  if(wv) wv.textContent = fmt(state.settings.walletBalance);
  const wd = document.getElementById('homeWalletDelta');
  if(wd){
    if(netMonth > 0) wd.innerHTML = `<span style="font-weight:600;">↑ +${fmt(netMonth)}</span> this month`;
    else if(netMonth < 0) wd.innerHTML = `<span style="font-weight:600;">↓ ${fmt(netMonth)}</span> this month`;
    else wd.textContent = 'No change this month';
  }

  // === Insight card: income vs expense ===
  const insight = document.getElementById('homeInsightCard');
  if(insight){
    // Top expense category this month
    const catTotals = {};
    monthEntries.filter(e=>e.type==='expense').forEach(e=>{catTotals[e.category]=(catTotals[e.category]||0)+e.amount;});
    const topCatEntry = Object.entries(catTotals).sort((a,b)=>b[1]-a[1])[0];
    const topCat = topCatEntry ? {cat:getCat(topCatEntry[0]), total:topCatEntry[1]} : null;

    let headline, headlineColor, subline, icon;
    if(monthIncome === 0 && monthExpense === 0){
      icon = '📊';
      headline = 'No activity yet this month';
      headlineColor = 'var(--text-2)';
      subline = 'Log income or expenses to see insights';
    } else if(monthIncome > monthExpense){
      icon = '✅';
      headline = `Income ahead by ${fmt(monthIncome-monthExpense)}`;
      headlineColor = 'var(--green)';
      subline = `${fmt(monthIncome)} in · ${fmt(monthExpense)} out`;
    } else if(monthExpense > monthIncome){
      icon = '⚠️';
      headline = `Spending exceeds income by ${fmt(monthExpense-monthIncome)}`;
      headlineColor = 'var(--red)';
      subline = `${fmt(monthIncome)} in · ${fmt(monthExpense)} out`;
    } else {
      icon = '⚖️';
      headline = 'Breaking even this month';
      headlineColor = 'var(--text)';
      subline = `${fmt(monthIncome)} in · ${fmt(monthExpense)} out`;
    }

    const topHtml = topCat
      ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;color:var(--text-2);">Biggest spend</span>
          <span style="font-size:13px;font-weight:600;">${topCat.cat.emoji} ${topCat.cat.name} · ${fmt(topCat.total)}</span>
        </div>`
      : '';

    insight.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;">
        <div style="font-size:28px;">${icon}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:15px;font-weight:700;color:${headlineColor};line-height:1.3;">${headline}</div>
          <div style="font-size:12px;color:var(--text-2);margin-top:3px;">${subline}</div>
        </div>
      </div>
      ${topHtml}`;
  }

  // === This month snapshot (reuses homeStatsGrid) ===
  const grid = document.getElementById('homeStatsGrid');
  if(grid){
    grid.innerHTML = `
      <div class="home-stat"><div class="home-stat-label">Income</div><div class="home-stat-value value-green">${fmt(monthIncome)}</div></div>
      <div class="home-stat"><div class="home-stat-label">Expense</div><div class="home-stat-value value-red">${fmt(monthExpense)}</div></div>
      <div class="home-stat"><div class="home-stat-label">Net</div><div class="home-stat-value ${netMonth>=0?'value-green':'value-red'}">${netMonth>=0?'+':''}${fmt(netMonth)}</div></div>`;
  }
// === Greeting ===
renderGreeting();

// === Phase 5 nudges ===
renderHomeNudges();
// === Budgets summary ===
renderHomeBudgets();

  // === Goals summary ===
  const goalsCard = document.getElementById('homeGoalsCard');
  if(goalsCard){
    const activeGoals = (state.goals||[]).filter(g=>!g.completed);
    const top2 = activeGoals.slice(0,2);
    let goalRows = '';
    top2.forEach(g=>{
      const pct = Math.min(100, g.current/g.target*100);
      goalRows += `
        <div style="margin-top:10px;">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px;">
            <span style="font-weight:600;">${g.emoji||'🎯'} ${escapeHtml(g.name)}</span>
            <span style="color:var(--text-2);">${pct.toFixed(0)}%</span>
          </div>
          <div class="budget-bar"><div class="budget-fill" style="width:${pct}%;background:${g.color||'var(--accent)'};"></div></div>
        </div>`;
    });
    goalsCard.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">Goals</div>
        <div style="font-size:12px;color:var(--accent);font-weight:600;">${activeGoals.length} active →</div>
      </div>
      ${activeGoals.length===0 ? '<div style="margin-top:12px;font-size:13px;color:var(--text-2);text-align:center;padding:8px;">No active goals. Tap to add one.</div>' : goalRows}
    `;
  }

  // === People summary ===
  const peopleCard = document.getElementById('homePeopleCard');
  if(peopleCard){
    const active = state.people.filter(a=>a.status==='active');
    const owed = active.filter(a=>a.mode==='owes_me'&&a.balance>0).reduce((s,a)=>s+a.balance,0);
    const owe = Math.abs(active.filter(a=>a.mode==='i_owe'&&a.balance<0).reduce((s,a)=>s+a.balance,0));
    peopleCard.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">People</div>
        <div style="font-size:12px;color:var(--accent);font-weight:600;">${active.length} active →</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:11px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Owed to me</div>
          <div style="font-size:16px;font-weight:700;color:var(--green);margin-top:3px;">${fmt(owed)}</div>
        </div>
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:11px;color:var(--text-2);text-transform:uppercase;font-weight:600;">I owe</div>
          <div style="font-size:16px;font-weight:700;color:var(--red);margin-top:3px;">${owed===0&&owe===0?'K0':'-'+fmt(owe)}</div>
        </div>
      </div>
    `;
  }
}
/* ===== ONBOARDING ===== */
let _onbStep = 0;
let _onbData = { name: '', startingCash: 0, goalName: '', goalTarget: 0 };

function shouldShowOnboarding(){
  return !state.settings.onboarded;
}

function showOnboarding(){
  _onbStep = 0;
  _onbData = { name: state.settings.userName || '', startingCash: 0, goalName: '', goalTarget: 0 };
  document.getElementById('onboarding').classList.remove('hidden');
  renderOnboardingStep();
}

function hideOnboarding(){
  document.getElementById('onboarding').classList.add('hidden');
}

function finishOnboarding(){
  state.settings.onboarded = true;
  if(_onbData.name) state.settings.userName = _onbData.name;
  if(_onbData.startingCash > 0 && !state.settings.walletInitialized){
    state.settings.walletBalance = _onbData.startingCash;
    state.settings.walletStartBalance = _onbData.startingCash;
    state.settings.walletInitialized = true;
    state.walletLedger = [];
  }
  if(_onbData.goalName && _onbData.goalTarget > 0){
    const now = new Date().toISOString();
    const gid = state.nextGoalId++;
    state.goals.push({
      id: gid, name: _onbData.goalName, target: _onbData.goalTarget, current: 0,
      emoji: '🎯', color: '#4CAF50', dueDate: null, reminder: 'weekly',
      lastDepositAt: now, lastReminderAt: null, createdAt: now
    });
  }
  saveState();
  hideOnboarding();
  renderAll();
  hapticSuccess();
  toast('Welcome to Kwacha!');
}

function _bindOnboardingButtons(){
  const nextBtn = document.getElementById('onbNextBtn');
  const skipBtn = document.getElementById('onbSkipBtn');
  if(nextBtn && !nextBtn._bound){
    nextBtn._bound = true;
    nextBtn.addEventListener('click', () => {
      const step = _onbSteps[_onbStep];
      if(!step.validate()) return;
      hapticTap();
      if(_onbStep === _onbSteps.length - 1){ finishOnboarding(); }
      else { _onbStep++; renderOnboardingStep(); }
    });
  }
  if(skipBtn && !skipBtn._bound){
    skipBtn._bound = true;
    skipBtn.addEventListener('click', () => {
      if(_onbStep === 0){ state.settings.onboarded = true; saveState(); hideOnboarding(); renderAll(); }
      else finishOnboarding();
    });
  }
}
if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', _bindOnboardingButtons);
} else {
  _bindOnboardingButtons();
}

const _onbSteps = [
  {
    render: () => `
      <div style="text-align:center;">
        <div style="font-size:72px;margin-bottom:16px;">💚</div>
        <h1 style="font-size:32px;font-weight:800;margin-bottom:8px;letter-spacing:-0.5px;">Kwacha</h1>
        <p style="font-size:15px;opacity:.85;line-height:1.5;max-width:340px;margin:0 auto;">Track your money, control your goals, and watch your progress grow.</p>
      </div>`,
    validate: () => true
  },
  {
    render: () => `
      <div>
        <div style="font-size:44px;margin-bottom:12px;">👋</div>
        <h2 style="font-size:24px;font-weight:800;margin-bottom:8px;">What should we call you?</h2>
        <p style="font-size:14px;opacity:.8;margin-bottom:24px;">We'll use your name to personalize your dashboard.</p>
        <input type="text" id="onbName" placeholder="Your name" value="${escapeHtml(_onbData.name)}" style="background:rgba(255,255,255,.15);border:1.5px solid rgba(255,255,255,.3);color:#fff;padding:16px;font-size:16px;border-radius:14px;">
      </div>`,
    validate: () => {
      const v = document.getElementById('onbName').value.trim();
      _onbData.name = v;
      return v.length > 0;
    }
  },
  {
    render: () => `
      <div>
        <div style="font-size:44px;margin-bottom:12px;">💵</div>
        <h2 style="font-size:24px;font-weight:800;margin-bottom:8px;">How much cash do you have?</h2>
        <p style="font-size:14px;opacity:.8;margin-bottom:24px;">Starting balance. You can set this later if unsure.</p>
        <input type="number" id="onbCash" placeholder="0" inputmode="decimal" value="${_onbData.startingCash||''}" style="background:rgba(255,255,255,.15);border:1.5px solid rgba(255,255,255,.3);color:#fff;padding:16px;font-size:22px;font-weight:700;border-radius:14px;">
      </div>`,
    validate: () => {
      const v = parseFloat(document.getElementById('onbCash').value) || 0;
      _onbData.startingCash = v;
      return true;
    }
  },
  {
    render: () => `
      <div>
        <div style="font-size:44px;margin-bottom:12px;">🎯</div>
        <h2 style="font-size:24px;font-weight:800;margin-bottom:8px;">First savings goal</h2>
        <p style="font-size:14px;opacity:.8;margin-bottom:24px;">Optional. Skip if you don't have one yet.</p>
        <input type="text" id="onbGoalName" placeholder="e.g. Emergency fund" value="${escapeHtml(_onbData.goalName)}" style="background:rgba(255,255,255,.15);border:1.5px solid rgba(255,255,255,.3);color:#fff;padding:14px;font-size:15px;border-radius:14px;margin-bottom:12px;">
        <input type="number" id="onbGoalTarget" placeholder="Target amount" inputmode="decimal" value="${_onbData.goalTarget||''}" style="background:rgba(255,255,255,.15);border:1.5px solid rgba(255,255,255,.3);color:#fff;padding:14px;font-size:15px;border-radius:14px;">
      </div>`,
    validate: () => {
      const n = document.getElementById('onbGoalName').value.trim();
      const t = parseFloat(document.getElementById('onbGoalTarget').value) || 0;
      _onbData.goalName = n;
      _onbData.goalTarget = t;
      return true;
    }
  },
  {
    render: () => `
      <div style="text-align:center;">
        <div style="font-size:72px;margin-bottom:12px;">🚀</div>
        <h2 style="font-size:26px;font-weight:800;margin-bottom:12px;">You're all set${_onbData.name?`, ${escapeHtml(_onbData.name)}`:''}!</h2>
        <p style="font-size:14px;opacity:.85;line-height:1.6;max-width:340px;margin:0 auto;">Kwacha will help you stay on top of every kwacha. Add your first entry to get started.</p>
      </div>`,
    validate: () => true
  }
];

function renderOnboardingStep(){
  const content = document.getElementById('onbStepContent');
  const dots = document.getElementById('onbDots');
  const nextBtn = document.getElementById('onbNextBtn');
  if(!content) return;
  content.innerHTML = _onbSteps[_onbStep].render();
  dots.innerHTML = _onbSteps.map((_, i) => `<div style="width:8px;height:8px;border-radius:50%;background:${i===_onbStep?'#fff':'rgba(255,255,255,.3)'};transition:all .2s;"></div>`).join('');
  nextBtn.textContent = _onbStep === _onbSteps.length - 1 ? 'Get Started' : 'Continue';

  // Attach data-bound inputs
  setTimeout(() => {
    const nameEl = document.getElementById('onbName');
    if(nameEl){ nameEl.focus(); nameEl.addEventListener('input', () => { _onbData.name = nameEl.value; }); }
    const cashEl = document.getElementById('onbCash');
    if(cashEl){ cashEl.focus(); cashEl.addEventListener('input', () => { _onbData.startingCash = parseFloat(cashEl.value) || 0; }); }
    const gnEl = document.getElementById('onbGoalName');
    if(gnEl){ gnEl.addEventListener('input', () => { _onbData.goalName = gnEl.value; }); }
    const gtEl = document.getElementById('onbGoalTarget');
    if(gtEl){ gtEl.addEventListener('input', () => { _onbData.goalTarget = parseFloat(gtEl.value) || 0; }); }
  }, 50);
}

  let _lastGreetSub = null;
function renderGreeting(){
const wrap = document.getElementById('homeGreeting');
const greetText = document.getElementById('greetText');
const greetSub = document.getElementById('greetSub');
if(!wrap || !greetText || !greetSub) return;

const hour = new Date().getHours();
const name = (state.settings.userName || '').trim();
const namePart = name ? `, ${name}` : '';

// Time-based pools
const morning = {
  greeting: 'Good morning',
  icon: '☀️',
  subs: [
    'Let\'s make today count',
    'Fresh start, fresh goals',
    'Rise and grind',
    'A new day, a new chance',
    'Today\'s a good day to win',
    'Small steps, big wins',
    'Own this morning',
    'Coffee up, mindset on',
    'Start strong, finish stronger',
    'Every kwacha counts today',
    'Build momentum now',
    'Your future self says thanks',
    'Plant today, harvest later',
    'One entry at a time',
    'Ready when you are'
  ],
  gradient: 'linear-gradient(135deg, #FFF9C4 0%, #FFECB3 50%, #FFE0B2 100%)',
  textColor: '#3E2723',
  subColor: '#5D4037'
};
const afternoon = {
  greeting: 'Good afternoon',
  icon: '🌤️',
  subs: [
    'Keep the momentum',
    'You\'re doing great',
    'Halfway there, keep pushing',
    'Stay on track',
    'Momentum looks good on you',
    'Consistency pays off',
    'The grind never stops',
    'Every entry is progress',
    'Build the habit, brick by brick',
    'Discipline today, freedom tomorrow',
    'Small moves, big results',
    'Stay locked in',
    'You\'ve got this',
    'Focus on the next step',
    'Progress over perfection'
  ],
  gradient: 'linear-gradient(135deg, #B2DFDB 0%, #B3E5FC 50%, #E1F5FE 100%)',
  textColor: '#1A237E',
  subColor: '#283593'
};
const evening = {
  greeting: 'Good evening',
  icon: '🌆',
  subs: [
    'Time to reflect',
    'Well done today',
    'Wind down and review',
    'How was your day?',
    'Log it, learn from it',
    'Every day adds up',
    'Tomorrow starts tonight',
    'Reflect, adjust, grow',
    'End the day with clarity',
    'Count your small wins',
    'Review the day, plan tomorrow',
    'Good habits compound',
    'A calm review beats a rushed one',
    'Check in with your goals',
    'Close the day strong'
  ],
  gradient: 'linear-gradient(135deg, #FFCCBC 0%, #F8BBD0 50%, #E1BEE7 100%)',
  textColor: '#4A148C',
  subColor: '#6A1B9A'
};
const night = {
  greeting: 'Good night',
  icon: '🌙',
  subs: [
    'Rest well, dream big',
    'Tomorrow is a new day',
    'Sweet dreams',
    'Recharge for tomorrow',
    'Sleep is part of the plan',
    'Peace and quiet',
    'Let tomorrow handle itself',
    'You did enough today',
    'Rest is productive too',
    'Dreams need sleep',
    'Close the day with gratitude',
    'Your goals will wait for you',
    'Switch off, sleep deep',
    'Tomorrow: fresh canvas',
    'Goodnight, builder'
  ],
  gradient: 'linear-gradient(135deg, #1A237E 0%, #311B92 50%, #4A148C 100%)',
  textColor: '#FFFFFF',
  subColor: 'rgba(255,255,255,0.8)'
};

let slot;
if(hour >= 5 && hour < 12) slot = morning;
else if(hour >= 12 && hour < 17) slot = afternoon;
else if(hour >= 17 && hour < 21) slot = evening;
else slot = night;

// Pick a fresh random sub — avoid repeating the same one twice in a row
let subMsg;
if(slot.subs.length === 1){
  subMsg = slot.subs[0];
} else {
  let attempts = 0;
  do {
    subMsg = slot.subs[Math.floor(Math.random() * slot.subs.length)];
    attempts++;
  } while(subMsg === _lastGreetSub && attempts < 5);
  _lastGreetSub = subMsg;
}

wrap.style.background = slot.gradient;
greetText.textContent = `${slot.greeting}${namePart} ${slot.icon}`.trim();
greetText.style.color = slot.textColor;
greetSub.textContent = subMsg;
greetSub.style.color = slot.subColor;
}
/* ===== HOME NUDGE CARDS ===== */
function computeSavingsStreak(){
  // Count consecutive weeks (up to 52) that have at least one savings contribution
  const contribs = state.savingsContributions || [];
  if(contribs.length === 0) return 0;

  const weekKey = (d) => {
    const start = startOfWeek(d);
    return start.toISOString().slice(0,10);
  };
  const weeksWithSavings = new Set(contribs.map(c => weekKey(new Date(c.date))));

  let streak = 0;
  let cursor = new Date();
  for(let i = 0; i < 52; i++){
    const key = weekKey(cursor);
    if(weeksWithSavings.has(key)) streak++;
    else if(i > 0) break; // allow current week to be empty without breaking streak
    cursor = new Date(cursor.getTime() - 7*86400000);
  }
  return streak;
}

function computeDaysSinceLastEntry(){
  if(!state.entries || state.entries.length === 0) return null;
  const latest = state.entries.reduce((max, e) => {
    const t = new Date(e.date).getTime();
    return t > max ? t : max;
  }, 0);
  const days = Math.floor((Date.now() - latest) / 86400000);
  return days;
}

function computeWeeklyDigest(){
  const now = new Date();
  const ws = startOfWeek(now), we = endOfWeek(now);
  const entries = (state.entries || []).filter(e => {
    const d = new Date(e.date);
    return d >= ws && d <= we;
  });
  const inc = entries.filter(e => e.type === 'income').reduce((s,e) => s + e.amount, 0);
  const exp = entries.filter(e => e.type === 'expense').reduce((s,e) => s + e.amount, 0);
  const dayIdx = now.getDay(); // 0 = Sunday
  // Only show from Friday (5) to Sunday (0) — the "week wrap-up" window
  const inWindow = dayIdx === 0 || dayIdx === 5 || dayIdx === 6;
  return { inc, exp, net: inc - exp, count: entries.length, inWindow, dayIdx };
}

function renderHomeNudges(){
  const zone = document.getElementById('homeNudgeZone');
  if(!zone) return;
  const cards = [];

  // Streak card
  const streak = computeSavingsStreak();
  if(streak >= 2){
    const emoji = streak >= 8 ? '🔥' : streak >= 4 ? '⚡' : '💪';
    cards.push(`
      <div style="background:linear-gradient(135deg,#f97316,#dc2626);color:#fff;border-radius:18px;padding:16px;box-shadow:0 6px 20px rgba(220,38,38,.25);">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:11px;opacity:.9;text-transform:uppercase;font-weight:700;letter-spacing:1px;">Savings streak</div>
            <div style="font-size:22px;font-weight:800;margin-top:2px;">${emoji} ${streak} week${streak===1?'':'s'}</div>
            <div style="font-size:12px;opacity:.9;margin-top:2px;">Keep contributing to goals</div>
          </div>
          <div style="font-size:36px;">${emoji}</div>
        </div>
      </div>`);
  }

  // Weekly digest (Fri–Sun only)
  const digest = computeWeeklyDigest();
  if(digest.inWindow && digest.count > 0){
    const netColor = digest.net >= 0 ? '#22c55e' : '#ef4444';
    cards.push(`
      <div style="background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:16px;box-shadow:var(--shadow);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">📊 This Week</div>
          <div style="font-size:11px;color:var(--text-2);">${digest.count} entries</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
          <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">In</div><div style="font-size:14px;font-weight:700;color:var(--green);margin-top:3px;">+${fmt(digest.inc)}</div></div>
          <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Out</div><div style="font-size:14px;font-weight:700;color:var(--red);margin-top:3px;">-${fmt(digest.exp)}</div></div>
          <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Net</div><div style="font-size:14px;font-weight:700;color:${netColor};margin-top:3px;">${digest.net>=0?'+':''}${fmt(digest.net)}</div></div>
        </div>
      </div>`);
  }

  // Active challenge streak card
const activeChallenge = (state.challenges || []).find(c => c.active && !c.completed && computeChallengeStreak(c) >= 3);
if(activeChallenge){
  const streak = computeChallengeStreak(activeChallenge);
  const periodLabel = activeChallenge.period === 'daily' ? 'day' : activeChallenge.period === 'weekly' ? 'week' : 'month';
  cards.push(`
    <div style="background:linear-gradient(135deg,${activeChallenge.color},color-mix(in srgb,${activeChallenge.color} 50%,#000));color:#fff;border-radius:18px;padding:16px;box-shadow:0 6px 20px ${activeChallenge.color}40;cursor:pointer;" onclick="openChallengesScreen()">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div style="flex:1;min-width:0;">
          <div style="font-size:11px;opacity:.9;text-transform:uppercase;font-weight:700;letter-spacing:1px;">🔥 ${streak} ${periodLabel}${streak===1?'':'s'} streak</div>
          <div style="font-size:17px;font-weight:800;margin-top:3px;">${activeChallenge.icon} ${escapeHtml(activeChallenge.name)}</div>
          <div style="font-size:12px;opacity:.9;margin-top:3px;">${fmt(activeChallenge.current)} / ${fmt(activeChallenge.target)}</div>
        </div>
        <div style="font-size:32px;">🔥</div>
      </div>
    </div>`);
}

  // Inactivity nudge
  const days = computeDaysSinceLastEntry();
  if(days !== null && days >= 3){
    cards.push(`
      <div style="background:var(--surface);border:1px solid var(--border);border-left:4px solid var(--amber);border-radius:14px;padding:14px 16px;box-shadow:var(--shadow);">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="font-size:22px;">📝</div>
          <div style="flex:1;">
            <div style="font-size:14px;font-weight:600;">It's been ${days} days since your last entry</div>
            <div style="font-size:12px;color:var(--text-2);margin-top:2px;">Tap + New on the Money tab to catch up</div>
          </div>
        </div>
      </div>`);
  }

  zone.innerHTML = cards.join('');
  }
  
  function renderHomeBudgets(){
  const card = document.getElementById('homeBudgetsCard');
  if(!card) return;
  const budgets = state.settings.budgets || {};
  const keys = Object.keys(budgets);

if(keys.length === 0){
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">Budgets</div>
      <div style="font-size:12px;color:var(--accent);font-weight:600;">Set up →</div>
    </div>
    <div style="margin-top:12px;font-size:13px;color:var(--text-2);text-align:center;padding:8px;">No budgets yet. Tap Settings to add one.</div>`;
  if(!card._emptyTapBound){
    card.addEventListener('click', () => switchScreen('settingsScreen'));
    card._emptyTapBound = true;
  }
  return;
}
  // Calculate spent per category this month
  const now = new Date();
  const ms = startOfMonth(now), me = endOfMonth(now);
  const spentByCat = {};
  state.entries.filter(e=>{
    const d = new Date(e.date);
    return e.type==='expense' && d>=ms && d<=me;
  }).forEach(e=>{
    spentByCat[e.category] = (spentByCat[e.category]||0) + e.amount;
  });

  // Build rows, sorted by % used (descending)
  const rows = keys.map(k=>{
  const cat = getCat(k);
  const spent = spentByCat[k] || 0;
  const base = getBaseBudget(k);
  const roll = getRolloverAmount(k);
  const limit = base + roll;
  const pct = limit > 0 ? Math.min(100, (spent/limit)*100) : 0;
  const remaining = Math.max(limit - spent, 0);
  const over = spent > limit;
  return { k, cat, spent, limit, roll, pct, remaining, over };
}).sort((a,b)=>b.pct - a.pct);

  const top3 = rows.slice(0,3);
  const totalLimit = rows.reduce((s,r)=>s+r.limit,0);
  const totalSpent = rows.reduce((s,r)=>s+r.spent,0);
  const totalRemaining = Math.max(totalLimit - totalSpent, 0);

  const rowHtml = top3.map(r=>{
const color = r.over ? 'var(--red)' : (r.pct >= (state.settings.budgetWarnThreshold||80) ? 'var(--amber)' : 'var(--green)');
  const rollChip = r.roll > 0 ? `<span style="font-size:9px;background:color-mix(in srgb,var(--accent) 20%,transparent);color:var(--accent);padding:1px 5px;border-radius:4px;margin-left:4px;font-weight:700;">+${fmt(r.roll)}</span>` : '';
  return `
    <div style="margin-top:12px;">
      <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px;">
        <span style="font-weight:600;">${r.cat.emoji} ${escapeHtml(r.cat.name)}${rollChip}</span>
        <span style="color:var(--text-2);">${r.pct.toFixed(0)}% used</span>
      </div>
      <div class="budget-bar"><div class="budget-fill" style="width:${r.pct}%;background:${color};"></div></div>
      <div style="display:flex;justify-content:space-between;font-size:11px;margin-top:4px;color:var(--text-2);">
        <span>${fmt(r.spent)} of ${fmt(r.limit)}</span>
        <span style="color:${r.over?'var(--red)':'var(--text-2)'};font-weight:${r.over?'600':'400'};">${r.over?'Over by '+fmt(r.spent-r.limit):fmt(r.remaining)+' left'}</span>
      </div>
    </div>`;
}).join('');

  const moreText = rows.length > 3 ? `<div style="margin-top:12px;text-align:center;font-size:12px;color:var(--accent);font-weight:600;">+${rows.length-3} more categories →</div>` : '';

  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">Budgets</div>
      <div style="font-size:12px;color:var(--accent);font-weight:600;">${fmt(totalRemaining)} left →</div>
    </div>
    ${rowHtml}
    ${moreText}`;

  // Ensure tap listener is only attached once
  if(!card._tapBound){
    card.addEventListener('click', () => switchScreen('statsScreen'));
    card._tapBound = true;
  }
      }
  
function renderTodayCard(){
  // Legacy — today's summary now lives in the Money tab.
}
  
function renderHomeStats(){
  // Legacy — Home dashboard handles the month snapshot now.
  // Kept as no-op for backward compatibility with older calls.
}
const vsLink = document.getElementById('viewStatsLink');
if(vsLink) vsLink.addEventListener('click',()=>switchScreen('statsScreen'));

/* ===== SEARCH & SORT ===== */
document.getElementById('searchInput').addEventListener('input',(e)=>{searchQuery=e.target.value.toLowerCase().trim();renderAgents();});
document.getElementById('sortBtn').addEventListener('click',()=>{
  const modes=['recent','name','balance','oldest'];
  const labels={recent:'Recent',name:'A-Z',balance:'Balance',oldest:'Oldest'};
  const idx=(modes.indexOf(state.settings.sortMode)+1)%modes.length;
  state.settings.sortMode=modes[idx];
  document.getElementById('sortLabel').textContent=labels[state.settings.sortMode];
  saveState();renderAgents();
});

/* ===== PEOPLE LIST ===== */
function renderAgents(){
  const list=document.getElementById('agentList');
  let items=state.people.filter(a=>{
    if(a.status!==currentFilter.status)return false;
    if(currentFilter.mode&&a.mode!==currentFilter.mode)return false;
    if(searchQuery&&!a.name.toLowerCase().includes(searchQuery))return false;
    return true;
  });
  const sort=state.settings.sortMode;
  if(sort==='recent')items.sort((a,b)=>new Date(b.updatedAt)-new Date(a.updatedAt));
  else if(sort==='oldest')items.sort((a,b)=>new Date(a.updatedAt)-new Date(b.updatedAt));
  else if(sort==='name')items.sort((a,b)=>a.name.localeCompare(b.name));
  else if(sort==='balance')items.sort((a,b)=>Math.abs(b.balance)-Math.abs(a.balance));

if(items.length===0){
  const isSettled=currentFilter.status==='settled';
  const isSearch=!!searchQuery;
  if(isSearch){
    list.innerHTML = emptyState({ icon: '🔍', title: 'No matches', sub: `Nothing found for "${searchQuery}"` });
  } else if(isSettled){
    list.innerHTML = emptyState({ icon: '✅', title: 'No settled people', sub: 'Settled accounts will appear here.' });
  } else {
    list.innerHTML = emptyState({
      icon: '👥',
      title: 'No people yet',
      sub: 'Track who owes you — or who you owe. Keep it clean and clear.',
      action: { label: '+ Add your first person', onClick: () => openQuickAddPerson() }
    });
  }
  return;
}

  const isSettledView=currentFilter.status==='settled';
  list.innerHTML=items.map(a=>{
    const overdue=a.dueDate&&new Date(a.dueDate)<new Date()&&a.balance!==0&&a.status==='active';
const isEven = Math.abs(a.balance) < 0.01;
const modeText = isEven ? 'Even' : (a.mode==='owes_me'?'Owes you':'You owe');
    let balClass;
    if(a.mode==='owes_me')balClass=a.balance>0?'value-green':'value-red';
    else balClass=a.balance<0?'value-red':'value-green';
    const bg=avatarColor(a.name);
    const isSelected=selectedIds.has(a.id);
    return `
      <div class="person-wrap" data-id="${a.id}">
        <div class="swipe-bg">
          <div class="swipe-right-action">✓ Settle</div>
          <div class="swipe-left-action">🗑 Delete</div>
        </div>
        <div class="agent-card" data-id="${a.id}">
          ${selectionMode?`<div class="selected-check ${isSelected?'on':''}">${isSelected?'✓':''}</div>`:''}
          <div class="agent-avatar" style="background:${bg};">${(a.name[0]||'?').toUpperCase()}</div>
          <div class="agent-info">
            <div class="agent-name">${escapeHtml(a.name)}</div>
            <div class="agent-mode ${overdue?'overdue':''}">${modeText}${overdue?' • Overdue':''}${isSettledView?' • Settled':''}</div>
          </div>
          <div class="agent-right">
            <div>
              <div class="agent-balance ${balClass}">${fmt(a.balance)}</div>
              ${a.dueDate?`<div class="agent-due">${fmtDate(a.dueDate)}</div>`:''}
            </div>
            ${isSettledView&&!selectionMode?`<button class="agent-delete" data-del-person="${a.id}" title="Delete permanently">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>`:''}
          </div>
        </div>
      </div>`;
  }).join('');

  // Card interaction
  list.querySelectorAll('.agent-card').forEach(card=>{
    const id=Number(card.dataset.id);
    let pressTimer=null,startX=0,startY=0,dx=0,dragging=false,longPressed=false,moved=false;

function startSwipe(e){
  const t=e.touches?e.touches[0]:e;
  startX=t.clientX;startY=t.clientY;dx=0;dragging=false;longPressed=false;moved=false;
  pressTimer=setTimeout(()=>{
    longPressed=true;
    if(!selectionMode)enterSelectionMode(id);
    else toggleSelect(id);
    if(navigator.vibrate)navigator.vibrate(30);
  },550);
}
function moveSwipe(e){
  if(longPressed)return;
  const t=e.touches?e.touches[0]:e;
  const x=t.clientX-startX;
  const y=t.clientY-startY;
  // Cancel tap if user moved more than 8px in ANY direction (scroll detection)
  if(Math.abs(x)>8||Math.abs(y)>8){
    moved=true;
    if(pressTimer){clearTimeout(pressTimer);pressTimer=null;}
  }
  // Only treat as horizontal swipe if X clearly dominates Y
  if(Math.abs(x)>12&&Math.abs(x)>Math.abs(y)*1.5){
    dragging=true;
    dx=x;
    if(dx>90)dx=90;
    if(dx<-90)dx=-90;
    card.style.transform=`translateX(${dx}px)`;
  }
}
function endSwipe(){
  if(pressTimer){clearTimeout(pressTimer);pressTimer=null;}
  card.style.transition='transform .2s';
  if(dx>60){card.style.transform='';handleSwipe(id,'settle');}
  else if(dx<-60){card.style.transform='';handleSwipe(id,'delete');}
  else{card.style.transform='';}
  setTimeout(()=>{card.style.transition='';},250);
  // Only open detail if user did NOT move and did NOT long-press
  if(!moved&&!longPressed)handleTap(id);
  dragging=false;
}
    function handleTap(id){
      if(selectionMode){toggleSelect(id);return;}
      const el=document.activeElement;if(el&&el.blur)el.blur();
      openDetail(id);
    }
    card.addEventListener('touchstart',startSwipe,{passive:true});
    card.addEventListener('touchmove',moveSwipe,{passive:true});
    card.addEventListener('touchend',endSwipe);
    card.addEventListener('touchcancel',endSwipe);
    // Desktop fallback
    card.addEventListener('mousedown',startSwipe);
    card.addEventListener('mousemove',moveSwipe);
    card.addEventListener('mouseup',endSwipe);
    card.addEventListener('mouseleave',()=>{if(pressTimer){clearTimeout(pressTimer);pressTimer=null;}});
  });

  // Delete buttons for settled
  list.querySelectorAll('[data-del-person]').forEach(btn=>{
    btn.addEventListener('click',(e)=>{
      e.stopPropagation();
      const id=Number(btn.dataset.delPerson);
      const a=state.people.find(x=>x.id===id);if(!a)return;
      requirePin(`Permanently delete "${a.name}" from history?`, () => {
  state.people=state.people.filter(x=>x.id!==id);
  state.transactions=state.transactions.filter(t=>t.personId!==id&&t.agentId!==id);
  saveState();renderAll();
  toast('Deleted');
});
    });
  });
}
  function renderOverdueBadge(){
  const now=new Date();
  const count=state.people.filter(a=>a.status==='active'&&a.dueDate&&new Date(a.dueDate)<now&&a.balance!==0).length;
  const b=document.getElementById('overdueBadge');
  if(b){b.textContent=count;b.classList.toggle('empty',count===0);}
}

function handleSwipe(id,action){
  const a=state.people.find(x=>x.id===id);if(!a)return;
  if(action==='settle'){
    if(a.status!=='active'){toast('Already settled');return;}
    settlePerson(id);
  }
  else if(action==='delete'){
    if(a.status==='active'){
      toast('🔒 Settle the loan first before deleting');
      return;
    }
    requirePin(`Delete "${a.name}"?`, () => {
  state.people=state.people.filter(x=>x.id!==id);
  state.transactions=state.transactions.filter(t=>t.personId!==id&&t.agentId!==id);
  saveState();renderAll();
  toast('Deleted');
});
  }
  }

/* ===== SELECTION MODE ===== */
function enterSelectionMode(id){
  selectionMode=true;selectedIds.clear();selectedIds.add(id);
  document.getElementById('bulkBar').classList.remove('hidden');
  updateBulkBar();renderAgents();
}
function toggleSelect(id){
  if(selectedIds.has(id))selectedIds.delete(id);
  else selectedIds.add(id);
  if(selectedIds.size===0){exitSelectionMode();return;}
  updateBulkBar();renderAgents();
}
function exitSelectionMode(){
  selectionMode=false;selectedIds.clear();
  document.getElementById('bulkBar').classList.add('hidden');
  renderAgents();
}
function updateBulkBar(){document.getElementById('bulkCount').textContent=selectedIds.size;}
document.getElementById('bulkCancel').addEventListener('click',exitSelectionMode);
document.getElementById('bulkDelete').addEventListener('click',()=>{
  if(selectedIds.size===0)return;
requirePin(`Delete ${selectedIds.size} selected?`, () => {
  state.people=state.people.filter(a=>!selectedIds.has(a.id));
  state.transactions=state.transactions.filter(t=>!selectedIds.has(t.personId)&&!selectedIds.has(t.agentId));
  saveState();exitSelectionMode();renderAll();
  toast('Deleted');
});
});

/* ===== FILTER CHIPS ===== */
document.getElementById('chips').addEventListener('click',(e)=>{
  const chip=e.target.closest('.chip');if(!chip)return;
  if(chip.id==='sortBtn')return;
  if(chip.dataset.status===undefined)return;
  document.querySelectorAll('#chips .chip').forEach(c=>{if(c.id!=='sortBtn')c.classList.remove('active');});
  chip.classList.add('active');
  currentFilter.status=chip.dataset.status;currentFilter.mode=chip.dataset.mode;
  renderAgents();
});

  /* ===== RECURRING ===== */
function processRecurring(){
  const now = new Date();
  let created = 0;
  (state.recurringTemplates || []).forEach(t => {
    if(!t.active) return;
    if(!t.nextDate) return;
    // Guard: prevent runaway loops if nextDate was corrupted
    let safety = 0;
    let next = new Date(t.nextDate);
    while(next <= now && safety < 500){
      // Duplicate prevention: check if an entry already exists for this template at this date
      const fingerprint = t.id + '|' + next.toISOString().slice(0,10);
      const alreadyExists = (state.entries || []).some(e =>
        e.recurringTemplateId === t.id &&
        new Date(e.date).toISOString().slice(0,10) === next.toISOString().slice(0,10)
      );
      if(alreadyExists){
        // Skip — advance cursor without duplicating
        if(t.frequency === 'weekly') next.setDate(next.getDate() + 7);
        else if(t.frequency === 'monthly') next.setMonth(next.getMonth() + 1);
        else if(t.frequency === 'yearly') next.setFullYear(next.getFullYear() + 1);
        t.nextDate = next.toISOString();
        safety++;
        continue;
      }

      const e = {
        id: state.nextEntryId++,
        type: t.type,
        amount: t.amount,
        category: t.category,
        note: (t.note ? t.note + ' · ' : '') + 'Auto',
        date: next.toISOString(),
        createdAt: new Date().toISOString(),
        recurringTemplateId: t.id
      };
      state.entries.push(e);
if(t.type === 'income') adjustWallet(+t.amount, 'recurring', t.id);
else adjustWallet(-t.amount, 'recurring', t.id);
// Audit log
if(!state.recurringAuditLog) state.recurringAuditLog = [];
state.recurringAuditLog.unshift({
  id: e.id,
  templateId: t.id,
  type: t.type,
  amount: t.amount,
  category: t.category,
  note: t.note || '',
  scheduledDate: next.toISOString(),
  firedAt: new Date().toISOString()
});
// Cap at 200 entries
if(state.recurringAuditLog.length > 200) state.recurringAuditLog.length = 200;
created++;

      // Advance to next occurrence
      if(t.frequency === 'weekly') next.setDate(next.getDate() + 7);
      else if(t.frequency === 'monthly') next.setMonth(next.getMonth() + 1);
      else if(t.frequency === 'yearly') next.setFullYear(next.getFullYear() + 1);
      t.nextDate = next.toISOString();
      safety++;
    }
  });
  if(created > 0){
    saveState();
    setTimeout(() => toast(`🔁 ${created} recurring transaction(s) added`), 400);
  }
}

  /* ===== BUDGET MONTHLY RESET + ROLLOVER ===== */
function processBudgetRollover(){
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  if(state.settings.lastBudgetProcessedMonth === thisMonth) return;

  const budgets = state.settings.budgets || {};
  const rollover = state.settings.budgetRollover || {};
  const history = state.settings.budgetHistory || [];

  // Compute what was spent LAST month per category
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lmStart = startOfMonth(lastMonthDate);
  const lmEnd = endOfMonth(lastMonthDate);
  const prevMonthLabel = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth()+1).padStart(2,'0')}`;

  const spentByCat = {};
  (state.entries || []).forEach(e => {
    if(e.type !== 'expense') return;
    const d = new Date(e.date);
    if(d >= lmStart && d <= lmEnd){
      spentByCat[e.category] = (spentByCat[e.category] || 0) + e.amount;
    }
  });

  const newRollover = {};
  const archivedBudgets = {};
  Object.keys(budgets).forEach(catId => {
    const limit = budgets[catId];
    const spent = spentByCat[catId] || 0;
    const leftover = Math.max(limit - spent, 0);
    newRollover[catId] = leftover;
    archivedBudgets[catId] = limit;
  });

  // Only archive if there was actually a previous month
  if(state.settings.lastBudgetProcessedMonth){
    history.unshift({
      month: state.settings.lastBudgetProcessedMonth,
      budgets: archivedBudgets,
      spentByCategory: spentByCat,
      rollover: newRollover
    });
    if(history.length > 12) history.length = 12;
  }

  state.settings.budgetRollover = newRollover;
  state.settings.budgetHistory = history;
  state.settings.lastBudgetProcessedMonth = thisMonth;
  saveState();

  const rolledCount = Object.values(newRollover).filter(v => v > 0).length;
  if(rolledCount > 0){
    setTimeout(() => toast(`📊 ${rolledCount} budget(s) rolled over`), 900);
  }
}

function getEffectiveBudget(catId){
  const base = (state.settings.budgets || {})[catId] || 0;
  const roll = (state.settings.budgetRollover || {})[catId] || 0;
  return base + roll;
}

function getBaseBudget(catId){
  return (state.settings.budgets || {})[catId] || 0;
}

function getRolloverAmount(catId){
  return (state.settings.budgetRollover || {})[catId] || 0;
  }
  
/* ===== BILL & OVERDUE REMINDERS ===== */
function checkBillReminders(){
  const now = new Date();
  const today = now.toISOString().slice(0,10);
  const in24h = new Date(now.getTime() + 24*3600*1000);
  const fired = state.settings.firedBillReminders || {};
  let fired_count = 0;

  (state.bills || []).filter(b => !b.paid).forEach(b => {
    const due = new Date(b.dueDate);
    if(due <= in24h && due >= new Date(now.getTime() - 24*3600*1000)){
      // Fire once per day per bill
      if(fired[b.id] !== today){
        fired[b.id] = today;
        fired_count++;
        const overdue = due < now;
        fireNativeNotification(
          overdue ? '⚠️ Bill overdue' : '🔔 Bill due soon',
          `${b.name}: ${fmt(b.amount)} — ${overdue ? 'overdue' : 'due within 24 hours'}`
        );
      }
    }
  });

  if(fired_count > 0){
    state.settings.firedBillReminders = fired;
    saveState();
    setTimeout(() => toast(`🔔 ${fired_count} bill reminder(s)`), 600);
  }
}

function checkOverdueReminders(){
  const now = new Date();
  const today = now.toISOString().slice(0,10);
  if(state.settings.lastOverdueReminderDate === today) return;

  const overdue = (state.people || []).filter(p =>
    p.status === 'active' && p.dueDate && new Date(p.dueDate) < now && Math.abs(p.balance) >= 0.01
  );
  if(overdue.length === 0) return;

  state.settings.lastOverdueReminderDate = today;
  saveState();

  const names = overdue.slice(0,3).map(p => p.name).join(', ');
  const extra = overdue.length > 3 ? ` +${overdue.length-3} more` : '';
  fireNativeNotification(
    '💸 Overdue accounts',
    `${overdue.length} overdue: ${names}${extra}`
  );
  setTimeout(() => toast(`💸 ${overdue.length} overdue account(s)`), 700);
}
/* ===== GOAL REMINDERS ===== */
function processGoalReminders(){
  const now = new Date();
  const dayMs = 86400000;
  let fired = 0;
  (state.goals||[]).forEach(g => {
    if(!g.reminder || g.reminder === 'none') return;
    if(g.current >= g.target) return;
    const lastDep = g.lastDepositAt ? new Date(g.lastDepositAt) : new Date(g.createdAt || now);
    const lastRem = g.lastReminderAt ? new Date(g.lastReminderAt) : null;
    let interval = 0, label = '';
    if(g.reminder === 'daily'){ interval = dayMs; label = 'today'; }
    else if(g.reminder === 'weekly'){ interval = dayMs*7; label = 'this week'; }
    else if(g.reminder === 'monthly'){ interval = dayMs*30; label = 'this month'; }
    if(interval === 0) return;
    const sinceDeposit = now - lastDep;
    const sinceRem = lastRem ? (now - lastRem) : Infinity;
    if(sinceDeposit >= interval && sinceRem >= interval){
      g.lastReminderAt = now.toISOString();
      fired++;
      const remainTxt = fmt(Math.max(g.target - g.current, 0));
fireNativeNotification(
  'Kwacha goal reminder',
  `${g.emoji || '🎯'} ${g.name}: no deposit ${label}. ${remainTxt} to go.`
);
    }
  });
  if(fired > 0){ saveState(); setTimeout(()=>toast(`🔔 ${fired} goal reminder(s)`), 500); }
  }

/* ===== ENTRIES ===== */
function renderEntries(){
  // Money tab now shows TODAY ONLY
  const now = new Date();
  const container=document.getElementById('entryList');
  let entries=state.entries.filter(e=>isSameDay(new Date(e.date), now));
  entries.sort((a,b)=>new Date(b.date)-new Date(a.date));
  // Update today summary
  const inc = entries.filter(e=>e.type==='income').reduce((s,e)=>s+e.amount,0);
  const exp = entries.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amount,0);
  const ti = document.getElementById('todayIn');  if(ti) ti.textContent = fmt(inc);
  const to = document.getElementById('todayOut'); if(to) to.textContent = fmt(exp);
  const tn = document.getElementById('todayNet');
  if(tn){ tn.textContent = (inc-exp>=0?'+':'')+fmt(inc-exp); tn.style.color = inc-exp>=0 ? 'var(--green)' : 'var(--red)'; }
if(entries.length===0){
  container.innerHTML = emptyState({
    icon: '💸',
    title: 'No transactions today',
    sub: 'Record your income and expenses as they happen. Small entries add up.',
    action: { label: '+ Add your first entry', onClick: () => openAddEntrySheet() }
  });
  return;
}
  const groups={};
  entries.forEach(e=>{const k=startOfDay(new Date(e.date)).toISOString();if(!groups[k])groups[k]=[];groups[k].push(e);});
  const keys=Object.keys(groups).sort((a,b)=>new Date(b)-new Date(a));
  container.innerHTML=keys.map(k=>{
    const day=groups[k];
    const inc=day.filter(e=>e.type==='income').reduce((s,e)=>s+e.amount,0);
    const exp=day.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amount,0);
    const d=new Date(k);
    const label=isSameDay(d,new Date())?'Today':(isSameDay(d,new Date(Date.now()-86400000))?'Yesterday':d.toLocaleDateString('en-US',{weekday:'long',day:'2-digit',month:'short'}));
    return `
      <div class="day-group">
        <div class="day-header">
          <span>${label}</span>
          <span class="day-total">
            ${inc>0?`<span class="value-green">+${fmt(inc)}</span>`:''}
            ${inc>0&&exp>0?' · ':''}
            ${exp>0?`<span class="value-red">-${fmt(exp)}</span>`:''}
          </span>
        </div>
        ${day.map(e=>{
          const cat=getCat(e.category);
          const isInc=e.type==='income';
          return `
            <div class="entry-card" data-id="${e.id}">
              <div class="entry-icon" style="background:${cat.color}20;color:${cat.color};">${cat.emoji}</div>
              <div class="entry-info">
                <div class="entry-cat">${cat.name}</div>
                <div class="entry-note">${e.note?escapeHtml(e.note):(isInc?'Income':'Expense')}</div>
              </div>
              <div class="entry-amount ${isInc?'value-green':'value-red'}">${isInc?'+':'-'}${fmt(e.amount)}</div>
              <button class="entry-del" data-del="${e.id}" title="Delete">×</button>
            </div>`;
        }).join('')}
      </div>`;
  }).join('');
  container.querySelectorAll('.entry-card').forEach(card=>{
    card.addEventListener('click',(e)=>{
      if(e.target.closest('[data-del]'))return;
      openEditEntry(Number(card.dataset.id));
    });
  });
  container.querySelectorAll('[data-del]').forEach(btn=>{
    btn.addEventListener('click',(ev)=>{
      ev.stopPropagation();
      const id=Number(btn.dataset.del);
      const entry=state.entries.find(e=>e.id===id);if(!entry)return;
requirePin(`Delete this ${entry.type} of ${fmt(entry.amount)}?`, () => {
  const snapshot = JSON.parse(JSON.stringify(entry));
  if(entry.type==='income')adjustWallet(-entry.amount, 'undo_entry_del', entry.id);
  else adjustWallet(entry.amount, 'undo_entry_del', entry.id);
  state.entries=state.entries.filter(e=>e.id!==id);
  if(entry.type==='expense') clearBudgetAlertsFor(entry.category);
  saveState();renderEntries();renderSummary();
  pushUndo('Entry deleted', () => {
    state.entries.push(snapshot);
    if(snapshot.type==='income')adjustWallet(snapshot.amount, 'undo_restore', snapshot.id);
    else adjustWallet(-snapshot.amount, 'undo_restore', snapshot.id);
    saveState(); renderEntries(); renderSummary(); renderHomeStats(); renderTodayCard();
  });
});
    });
  });
}

  function renderBillsCard(){
  const card = document.getElementById('moneyBillsCard');
  if(!card) return;
  const pending = (state.bills||[]).filter(b=>!b.paid).sort((a,b)=>new Date(a.dueDate)-new Date(b.dueDate));
  const now = new Date();

  if(pending.length === 0){
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">📄 Bills</div>
        <div style="font-size:12px;color:var(--accent);font-weight:600;cursor:pointer;" id="billsCardViewAll">View all →</div>
      </div>
      <div style="margin-top:12px;text-align:center;font-size:13px;color:var(--text-2);padding:8px;">No bills yet. Tap View Bills above to add one.</div>`;
  const va = document.getElementById('billsCardViewAll');
if(va) va.addEventListener('click', () => {
  billsScreenFilter = 'pending';
  openBillsScreen();
  const bfc = document.getElementById('billsFilterChips');
  if(bfc) bfc.querySelectorAll('.chip').forEach(c=>c.classList.toggle('active', c.dataset.bfilter==='pending'));
});
    return;
  }

  const next = pending[0];
  const due = new Date(next.dueDate);
  const days = Math.ceil((due-now)/86400000);
  const overdue = due < now;
  const dueText = overdue ? `⚠️ Overdue by ${Math.abs(days)}d` : (days===0?'Due today':days===1?'Due tomorrow':`Due in ${days}d`);
  const dueColor = overdue ? 'var(--red)' : (days<=1 ? 'var(--amber)' : 'var(--text-2)');

  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">📄 Bills</div>
      <div style="font-size:12px;color:var(--accent);font-weight:600;cursor:pointer;" id="billsCardViewAll">${pending.length} pending →</div>
    </div>
    <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
      <div style="min-width:0;flex:1;">
        <div style="font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(next.name)}</div>
        <div style="font-size:11px;color:${dueColor};margin-top:3px;font-weight:${overdue?'600':'400'};">${dueText} · ${fmtDate(next.dueDate)}</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0;">
        <div style="font-size:16px;font-weight:700;">${fmt(next.amount)}</div>
        <button class="btn btn-primary" id="billsCardPayBtn" style="padding:6px 14px;font-size:12px;width:auto;">Pay</button>
      </div>
    </div>`;

const va = document.getElementById('billsCardViewAll');
if(va) va.addEventListener('click', () => {
  billsScreenFilter = 'pending';
  openBillsScreen();
  const bfc = document.getElementById('billsFilterChips');
  if(bfc) bfc.querySelectorAll('.chip').forEach(c=>c.classList.toggle('active', c.dataset.bfilter==='pending'));
});

  const payBtn = document.getElementById('billsCardPayBtn');
  if(payBtn) payBtn.addEventListener('click', () => {
    const b = state.bills.find(x=>x.id===next.id);
    if(!b) return;
    if(b.amount > state.settings.walletBalance){
      toast(`Not enough in wallet. You have ${fmt(state.settings.walletBalance)}`);
      return;
    }
    if(!confirm(`Pay "${b.name}" ${fmt(b.amount)} from wallet?`)) return;
    const iso = new Date().toISOString();
    state.entries.push({id:state.nextEntryId++,type:'expense',amount:b.amount,category:b.category||'other_e',note:`Bill: ${b.name}`,date:iso,createdAt:iso});
    adjustWallet(-b.amount);
    b.paid = true; b.paidDate = iso;
    if(b.recurring && b.frequency){
      const nextD = new Date(b.dueDate);
      if(b.frequency==='weekly')nextD.setDate(nextD.getDate()+7);
      else if(b.frequency==='monthly')nextD.setMonth(nextD.getMonth()+1);
      else if(b.frequency==='yearly')nextD.setFullYear(nextD.getFullYear()+1);
      state.bills.push({id:state.nextBillId++,name:b.name,amount:b.amount,category:b.category,dueDate:nextD.toISOString(),recurring:true,frequency:b.frequency,paid:false,createdAt:iso,parentId:b.id});
    }
    saveState();
    renderBillsCard();
    renderSummary(); renderHomeStats(); renderTodayCard(); renderEntries();
    toast(`Paid ${fmt(b.amount)}`);
  });
  }

  let billsScreenFilter = 'pending';
function openEditBillSheet(billId){
  const b = state.bills.find(x => x.id === billId);
  if(!b) return;
  const cats = getAllExpenseCats();
  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">Edit Bill</div>
      <div class="form-group"><label class="form-label">Bill name</label><input type="text" id="ebName" value="${escapeHtml(b.name)}"></div>
      <div class="form-group"><label class="form-label">Amount</label><input type="number" id="ebAmt" value="${b.amount}" inputmode="decimal"></div>
      <div class="form-group"><label class="form-label">Category</label><select id="ebCategory">${cats.map(c=>`<option value="${c.id}" ${c.id===b.category?'selected':''}>${c.emoji} ${c.name}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">Due date</label><input type="date" id="ebDue" value="${new Date(b.dueDate).toISOString().slice(0,10)}"></div>
      <div class="form-group"><label class="form-label">Repeat</label><select id="ebRepeat">
        <option value="">Never</option>
        <option value="weekly" ${b.frequency==='weekly'?'selected':''}>Weekly</option>
        <option value="monthly" ${b.frequency==='monthly'?'selected':''}>Monthly</option>
        <option value="yearly" ${b.frequency==='yearly'?'selected':''}>Yearly</option>
      </select></div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="ebCancel">Cancel</button>
        <button class="btn btn-primary" id="ebSave">Save</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.addEventListener('click', (e) => { if(e.target===sheet) sheet.remove(); });
  sheet.querySelector('#ebCancel').addEventListener('click', () => sheet.remove());
  sheet.querySelector('#ebSave').addEventListener('click', () => {
    const name = sheet.querySelector('#ebName').value.trim();
    const amount = parseFloat(sheet.querySelector('#ebAmt').value);
    const due = sheet.querySelector('#ebDue').value;
    if(!name){ toast('Enter a name'); return; }
    if(!amount || amount <= 0){ toast('Enter an amount'); return; }
    if(!due){ toast('Pick a due date'); return; }
    b.name = name;
    b.amount = amount;
    b.category = sheet.querySelector('#ebCategory').value;
    b.dueDate = new Date(due + 'T12:00:00').toISOString();
    const rep = sheet.querySelector('#ebRepeat').value;
    b.recurring = !!rep;
    b.frequency = rep || null;
    saveState();
    sheet.remove();
    renderBillsScreen(); renderBillsCard(); renderUpcoming();
    toast('Bill updated');
  });
}
  
function renderBillsScreen(){
  const container = document.getElementById('billsList');
  if(!container) return;
  const now = new Date();
  let bills = state.bills.slice();

  // Filter
  if(billsScreenFilter === 'pending') bills = bills.filter(b=>!b.paid);
  else if(billsScreenFilter === 'paid') bills = bills.filter(b=>b.paid);

  // Sort: pending by due date asc, paid by paidDate desc
if(billsScreenFilter === 'pending'){
  bills.sort((a,b)=>new Date(a.dueDate)-new Date(b.dueDate));
} else if(billsScreenFilter === 'paid'){
  bills = bills.sort((a,b)=>new Date(b.paidDate||b.dueDate)-new Date(a.paidDate||a.dueDate)).slice(0,20);
} else {
    bills.sort((a,b)=>{
      if(a.paid !== b.paid) return a.paid ? 1 : -1;
      return new Date(b.dueDate)-new Date(a.dueDate);
    });
  }

if(bills.length === 0){
  if(billsScreenFilter === 'pending'){
    container.innerHTML = emptyState({ icon: '🎉', title: 'No pending bills', sub: 'You\'re all caught up. Enjoy the peace.' });
  } else if(billsScreenFilter === 'paid'){
    container.innerHTML = emptyState({ icon: '🧾', title: 'No paid bills yet', sub: 'Bills you pay will show up here.' });
  } else {
    container.innerHTML = emptyState({
      icon: '🧾', title: 'No bills yet',
      sub: 'Track rent, utilities, subscriptions — never miss a due date.',
      action: { label: '+ Add your first bill', onClick: () => openAddBillSheet() }
    });
  }
  return;
}

  container.innerHTML = bills.map(b=>{
    const cat = getCat(b.category||'other_e');
    if(b.paid){
      return `<div class="entry-card" style="opacity:.7;">
        <div class="entry-icon" style="background:var(--green)20;color:var(--green);">✓</div>
        <div class="entry-info">
          <div class="entry-cat">${escapeHtml(b.name)}${b.recurring?' 🔁':''}</div>
          <div class="entry-note">Paid ${fmtDate(b.paidDate||b.dueDate)}</div>
        </div>
        <div class="entry-amount">${fmt(b.amount)}</div>
        <button class="entry-del" data-bdel="${b.id}" title="Delete">×</button>
      </div>`;
    }
    const due = new Date(b.dueDate);
    const overdue = due < now;
    const days = Math.ceil((due-now)/86400000);
    const dueText = overdue ? `Overdue by ${Math.abs(days)}d` : (days===0?'Due today':days===1?'Due tomorrow':`Due in ${days}d`);
    return `<div class="entry-card" style="border-left:3px solid ${overdue?'var(--red)':'var(--accent)'};">
      <div class="entry-icon" style="background:${cat.color}20;color:${cat.color};">${cat.emoji}</div>
      <div class="entry-info">
        <div class="entry-cat">${escapeHtml(b.name)}${b.recurring?' 🔁':''}</div>
        <div class="entry-note" style="color:${overdue?'var(--red)':'var(--text-2)'};font-weight:${overdue?'600':'400'};">${dueText} · ${fmtDate(b.dueDate)}</div>
      </div>
      <div class="entry-amount">${fmt(b.amount)}</div>
<button class="btn btn-primary" data-bpay="${b.id}" style="padding:8px 10px;font-size:12px;width:auto;">Pay</button>
<button class="mini-btn" data-bmarkpaid="${b.id}" title="Mark paid (not from wallet)" style="padding:8px 10px;font-size:11px;">✓ Mark</button>
<button class="mini-btn" data-bedit="${b.id}" title="Edit" style="padding:8px 10px;font-size:11px;">✎</button>
<button class="entry-del" data-bdel="${b.id}" title="Delete">×</button>
    </div>`;
  }).join('');

  container.querySelectorAll('[data-bpay]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const b = state.bills.find(x=>x.id===Number(btn.dataset.bpay));
      if(!b) return;
      if(b.amount > state.settings.walletBalance){ toast(`Not enough in wallet. You have ${fmt(state.settings.walletBalance)}`); return; }
      if(!confirm(`Pay "${b.name}" ${fmt(b.amount)} from wallet?`)) return;
      const iso = new Date().toISOString();
      state.entries.push({id:state.nextEntryId++,type:'expense',amount:b.amount,category:b.category||'other_e',note:`Bill: ${b.name}`,date:iso,createdAt:iso});
      adjustWallet(-b.amount);
      b.paid = true; b.paidDate = iso;
      if(b.recurring && b.frequency){
        const nextD = new Date(b.dueDate);
        if(b.frequency==='weekly')nextD.setDate(nextD.getDate()+7);
        else if(b.frequency==='monthly')nextD.setMonth(nextD.getMonth()+1);
        else if(b.frequency==='yearly')nextD.setFullYear(nextD.getFullYear()+1);
        state.bills.push({id:state.nextBillId++,name:b.name,amount:b.amount,category:b.category,dueDate:nextD.toISOString(),recurring:true,frequency:b.frequency,paid:false,createdAt:iso,parentId:b.id});
      }
      saveState();
      renderBillsScreen();
      renderBillsCard();
      renderSummary(); renderHomeStats(); renderTodayCard(); renderEntries();
      toast(`Paid ${fmt(b.amount)}`);
    });
  });
container.querySelectorAll('[data-bmarkpaid]').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const b = state.bills.find(x => x.id === Number(btn.dataset.bmarkpaid));
    if(!b) return;
    requirePin(`Mark "${b.name}" as paid?\n\nThis will NOT deduct from your wallet.`, () => {
      const iso = new Date().toISOString();
      b.paid = true;
      b.paidDate = iso;
      b.paidWithoutWallet = true;
      if(b.recurring && b.frequency){
        const nextD = new Date(b.dueDate);
        if(b.frequency==='weekly')nextD.setDate(nextD.getDate()+7);
        else if(b.frequency==='monthly')nextD.setMonth(nextD.getMonth()+1);
        else if(b.frequency==='yearly')nextD.setFullYear(nextD.getFullYear()+1);
        state.bills.push({id:state.nextBillId++,name:b.name,amount:b.amount,category:b.category,dueDate:nextD.toISOString(),recurring:true,frequency:b.frequency,paid:false,createdAt:iso,parentId:b.id});
      }
      saveState();
      renderBillsScreen(); renderBillsCard(); renderUpcoming();
      toast('Marked as paid (no wallet change)');
    });
  });
});

container.querySelectorAll('[data-bedit]').forEach(btn=>{
  btn.addEventListener('click',()=>openEditBillSheet(Number(btn.dataset.bedit)));
});
  container.querySelectorAll('[data-bdel]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const billId = Number(btn.dataset.bdel);
      const b = state.bills.find(x=>x.id===billId); if(!b) return;
      const wasPaid = b.paid === true;
      const amount = b.amount;
      const childBill = state.bills.find(x=>x.parentId===billId);
      let confirmMsg = 'Delete this bill?';
      if(wasPaid){
        confirmMsg = `Delete this paid bill? Wallet will be refunded ${fmt(amount)}.`;
        if(childBill) confirmMsg += '\n\nThe next recurring bill will remain.';
      }
      requirePin(confirmMsg, () => {
  const billSnap = JSON.parse(JSON.stringify(b));
  const childSnap = childBill ? JSON.parse(JSON.stringify(childBill)) : null;
  const childDueBefore = childBill ? childBill.dueDate : null;
  let removedEntry = null;
  if(wasPaid){
    adjustWallet(+amount, 'bill_del_refund', b.id);
    const parentEntry = state.entries.find(e =>
      e.type==='expense' && e.note === `Bill: ${b.name}` &&
      Math.abs(e.amount - amount) < 0.01 &&
      b.paidDate && Math.abs(new Date(e.date) - new Date(b.paidDate)) < 60000
    );
    if(parentEntry){ removedEntry = JSON.parse(JSON.stringify(parentEntry)); state.entries = state.entries.filter(e=>e.id !== parentEntry.id); }
  }
  if(wasPaid && childBill && !childBill.paid){
    const rewound = new Date(childBill.dueDate);
    if(childBill.frequency === 'weekly') rewound.setDate(rewound.getDate() - 7);
    else if(childBill.frequency === 'monthly') rewound.setMonth(rewound.getMonth() - 1);
    else if(childBill.frequency === 'yearly') rewound.setFullYear(rewound.getFullYear() - 1);
    childBill.dueDate = rewound.toISOString();
  }
  state.bills = state.bills.filter(x=>x.id !== billId);
  saveState();
  renderBillsScreen(); renderBillsCard(); renderSummary(); renderHomeStats(); renderTodayCard(); renderEntries();
  pushUndo(wasPaid ? `Bill deleted · wallet +${fmt(amount)}` : 'Bill deleted', () => {
    state.bills.push(billSnap);
    if(removedEntry) state.entries.push(removedEntry);
    if(wasPaid){ adjustWallet(-amount, 'bill_undo', b.id); }
    if(childSnap && childBill){ childBill.dueDate = childDueBefore; }
    saveState();
    renderBillsScreen(); renderBillsCard(); renderSummary(); renderHomeStats(); renderTodayCard(); renderEntries();
  });
});
    });
  });
   }

  function renderHistory(){
  const container = document.getElementById('historyList');
  if(!container) return;
  const now = new Date();
  let entries = state.entries.slice();

  // Date filter
  if(historyDateFilter === 'today'){
    entries = entries.filter(e => isSameDay(new Date(e.date), now));
  } else if(historyDateFilter === 'yesterday'){
    const y = new Date(now); y.setDate(y.getDate()-1);
    entries = entries.filter(e => isSameDay(new Date(e.date), y));
  } else if(historyDateFilter === 'week'){
    const ws = startOfWeek(now), we = endOfWeek(now);
    entries = entries.filter(e => { const d = new Date(e.date); return d >= ws && d <= we; });
  } else if(historyDateFilter === 'month'){
    const ms = startOfMonth(now), me = endOfMonth(now);
    entries = entries.filter(e => { const d = new Date(e.date); return d >= ms && d <= me; });
  }
  // else 'all' → keep everything

  // Type filter
  if(historyTypeFilter && historyTypeFilter !== 'bills'){
    entries = entries.filter(e => e.type === historyTypeFilter);
  } else if(historyTypeFilter === 'bills'){
    // Show bills separately
    const bills = state.bills.slice().sort((a,b)=>new Date(b.createdAt||b.dueDate)-new Date(a.createdAt||a.dueDate));
    if(bills.length === 0){
      container.innerHTML = `<div class="empty-state"><p>No bills in this period.</p></div>`;
      return;
    }
    container.innerHTML = bills.map(b=>{
      const cat = getCat(b.category||'other_e');
      return `<div class="entry-card" style="border-left:3px solid ${b.paid?'var(--green)':'var(--accent)'};opacity:${b.paid?.6:1};">
        <div class="entry-icon" style="background:${cat.color}20;color:${cat.color};">${cat.emoji}</div>
        <div class="entry-info">
          <div class="entry-cat">${escapeHtml(b.name)}</div>
          <div class="entry-note">${b.paid ? '✓ Paid '+fmtDate(b.paidDate||b.dueDate) : 'Due '+fmtDate(b.dueDate)}</div>
        </div>
        <div class="entry-amount">${fmt(b.amount)}</div>
      </div>`;
    }).join('');
    return;
  }

  // Search filter
  if(historyQuery){
    entries = entries.filter(e=>{
      const cat = getCat(e.category);
      return (e.note||'').toLowerCase().includes(historyQuery) ||
             cat.name.toLowerCase().includes(historyQuery) ||
             String(e.amount).includes(historyQuery);
    });
  }

  entries.sort((a,b)=>new Date(b.date)-new Date(a.date));

  if(entries.length === 0){
    container.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      <p>No transactions match your filters.</p></div>`;
    return;
  }

  // Group by day (same layout as today's list)
  const groups = {};
  entries.forEach(e=>{ const k = startOfDay(new Date(e.date)).toISOString(); if(!groups[k]) groups[k] = []; groups[k].push(e); });
  const keys = Object.keys(groups).sort((a,b)=>new Date(b)-new Date(a));
  container.innerHTML = keys.map(k=>{
    const day = groups[k];
    const inc = day.filter(e=>e.type==='income').reduce((s,e)=>s+e.amount,0);
    const exp = day.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amount,0);
    const d = new Date(k);
    const label = isSameDay(d, new Date()) ? 'Today'
                : isSameDay(d, new Date(Date.now()-86400000)) ? 'Yesterday'
                : d.toLocaleDateString('en-US',{weekday:'long',day:'2-digit',month:'short'});
    return `
      <div class="day-group">
        <div class="day-header">
          <span>${label}</span>
          <span class="day-total">
            ${inc>0?`<span class="value-green">+${fmt(inc)}</span>`:''}
            ${inc>0&&exp>0?' · ':''}
            ${exp>0?`<span class="value-red">-${fmt(exp)}</span>`:''}
          </span>
        </div>
        ${day.map(e=>{
          const cat = getCat(e.category);
          const isInc = e.type === 'income';
          return `
            <div class="entry-card" data-id="${e.id}">
              <div class="entry-icon" style="background:${cat.color}20;color:${cat.color};">${cat.emoji}</div>
              <div class="entry-info">
                <div class="entry-cat">${cat.name}</div>
                <div class="entry-note">${e.note?escapeHtml(e.note):(isInc?'Income':'Expense')}</div>
              </div>
              <div class="entry-amount ${isInc?'value-green':'value-red'}">${isInc?'+':'-'}${fmt(e.amount)}</div>
            </div>`;
        }).join('')}
      </div>`;
  }).join('');
  }

/* ===== PASTE SMS SHEET ===== */
function openPasteSMSSheet(){
  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">📱 Paste Mobile Money SMS</div>
      <div class="sheet-info" style="text-align:left;line-height:1.5;">
        Copy the SMS from your messages app, then paste it below. Kwacha will read it and create the entry automatically.
      </div>

      <div class="form-group">
        <label class="form-label">SMS Text</label>
        <textarea id="smsInput" rows="5" placeholder="Paste your Airtel Money / Mpamba / Bank SMS here..." style="resize:vertical;font-family:inherit;font-size:13px;line-height:1.4;"></textarea>
        <button type="button" class="mini-btn" id="pasteFromClipboard" style="margin-top:8px;width:100%;padding:10px;">📋 Paste from clipboard</button>
      </div>

      <div id="smsPreview"></div>

      <div class="btn-row" style="margin-top:14px;">
        <button class="btn btn-secondary" id="smsCancel">Cancel</button>
        <button class="btn btn-primary" id="smsSave" disabled style="opacity:.5;">Save Entry</button>
      </div>

      <details style="margin-top:16px;">
        <summary style="font-size:12px;color:var(--text-2);cursor:pointer;padding:6px 0;">❓ Supported formats</summary>
        <div style="font-size:11px;color:var(--text-2);line-height:1.6;padding:8px 0;">
          ✅ Airtel Money (received, sent, paid, withdrawn, deposited)<br>
          ✅ TNM Mpamba (received, sent, purchased)<br>
          ✅ National Bank, Standard Bank, FDH, MyBucks<br>
          ⏳ More banks coming — send us an example SMS
        </div>
      </details>
    </div>`;
  document.body.appendChild(sheet);

  const input = sheet.querySelector('#smsInput');
  const preview = sheet.querySelector('#smsPreview');
  const saveBtn = sheet.querySelector('#smsSave');

  let parsed = null;

  function renderPreview(){
    if(!parsed){
      preview.innerHTML = '';
      saveBtn.disabled = true;
      saveBtn.style.opacity = '.5';
      return;
    }
    if(!parsed.ok){
      preview.innerHTML = `<div style="padding:12px;background:color-mix(in srgb,var(--amber) 12%,transparent);border-left:3px solid var(--amber);border-radius:10px;font-size:13px;color:var(--amber);font-weight:600;">⚠️ ${escapeHtml(parsed.error || 'Could not read this SMS — check the format')}</div>`;
      saveBtn.disabled = true;
      saveBtn.style.opacity = '.5';
      return;
    }

    const isIn = parsed.direction === 'in';
    const confColor = parsed.confidence >= 80 ? 'var(--green)' : parsed.confidence >= 60 ? 'var(--amber)' : 'var(--red)';
    const cat = getCat(parsed.category);

    preview.innerHTML = `
      <div class="report-card" style="border-left:4px solid ${confColor};margin-top:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div style="font-size:11px;text-transform:uppercase;font-weight:700;letter-spacing:.8px;color:var(--text-2);">Parsed Result</div>
          <div style="font-size:10px;font-weight:700;color:${confColor};">${parsed.confidence}% confidence</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Type</div>
            <div style="font-size:14px;font-weight:700;color:${isIn?'var(--green)':'var(--red)'};margin-top:3px;">${isIn?'↓ Received':'↑ Sent'}</div>
          </div>
          <div>
            <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Amount</div>
            <div style="font-size:14px;font-weight:700;margin-top:3px;">${fmt(parsed.amount)}</div>
          </div>
          <div>
            <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Provider</div>
            <div style="font-size:12px;font-weight:600;margin-top:3px;">${escapeHtml(parsed.provider)}</div>
          </div>
          <div>
            <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Category</div>
            <div style="font-size:12px;font-weight:600;margin-top:3px;">${cat.emoji} ${cat.name}</div>
          </div>
          ${parsed.counterpartyName || parsed.counterpartyPhone ? `
          <div style="grid-column:span 2;">
            <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Counterparty</div>
            <div style="font-size:12px;font-weight:600;margin-top:3px;">${escapeHtml(parsed.counterpartyName||'')}${parsed.counterpartyName&&parsed.counterpartyPhone?' · ':''}${escapeHtml(parsed.counterpartyPhone||'')}</div>
          </div>`:''}
          ${parsed.balanceAfter !== null ? `
          <div style="grid-column:span 2;">
            <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Balance after (from SMS)</div>
            <div style="font-size:12px;font-weight:600;margin-top:3px;">${fmt(parsed.balanceAfter)}</div>
          </div>`:''}
        </div>

        <div class="form-group" style="margin-top:14px;">
          <label class="form-label">Note (editable)</label>
          <input type="text" id="smsNoteEdit" value="${escapeHtml(parsed.suggestedNote)}">
        </div>
        <div class="form-group">
          <label class="form-label">Category (editable)</label>
          <select id="smsCatEdit">
            ${(parsed.direction === 'in' ? getAllIncomeCats() : getAllExpenseCats()).map(c => `<option value="${c.id}" ${c.id===parsed.category?'selected':''}>${c.emoji} ${c.name}</option>`).join('')}
          </select>
        </div>
      </div>`;

    // Wire editable fields
    setTimeout(() => {
      const noteInput = sheet.querySelector('#smsNoteEdit');
      if(noteInput) noteInput.addEventListener('input', () => { parsed.suggestedNote = noteInput.value; });
      const catSel = sheet.querySelector('#smsCatEdit');
      if(catSel) catSel.addEventListener('change', () => { parsed.category = catSel.value; });
    }, 50);

    saveBtn.disabled = false;
    saveBtn.style.opacity = '1';
  }

  function parseInput(){
    const raw = input.value.trim();
    if(!raw){
      parsed = null;
      renderPreview();
      return;
    }
    parsed = parseMoneySMS(raw);
    renderPreview();
  }

  input.addEventListener('input', parseInput);

  sheet.querySelector('#pasteFromClipboard').addEventListener('click', async () => {
    try{
      const text = await navigator.clipboard.readText();
      if(text){
        input.value = text;
        parseInput();
        hapticTap();
      } else {
        toast('Clipboard is empty');
      }
    }catch(err){
      toast('Paste manually — clipboard blocked');
      input.focus();
    }
  });

  sheet.querySelector('#smsCancel').addEventListener('click', () => sheet.remove());
  sheet.addEventListener('click', (e) => { if(e.target === sheet) sheet.remove(); });

  saveBtn.addEventListener('click', () => {
    if(!parsed || !parsed.ok) return;

    // Wallet protection for outgoing
    if(parsed.direction === 'out' && parsed.amount > state.settings.walletBalance){
      toast(`Not enough in wallet. You have ${fmt(state.settings.walletBalance)}`);
      return;
    }

    const now = new Date().toISOString();
    state.entries.push({
      id: state.nextEntryId++,
      type: parsed.direction === 'in' ? 'income' : 'expense',
      amount: parsed.amount,
      category: parsed.category,
      note: parsed.suggestedNote,
      date: now,
      createdAt: now,
      source: 'sms',
      smsMeta: {
        provider: parsed.provider,
        txnId: parsed.txnId,
        counterparty: parsed.counterpartyName || parsed.counterpartyPhone || null,
        balanceAfter: parsed.balanceAfter,
        confidence: parsed.confidence
      }
    });

    if(parsed.direction === 'in') adjustWallet(+parsed.amount, 'sms', null);
    else adjustWallet(-parsed.amount, 'sms', null);

    // Log the SMS
    if(!state.smsLog) state.smsLog = [];
    state.smsLog.unshift({
      id: Date.now(),
      provider: parsed.provider,
      direction: parsed.direction,
      amount: parsed.amount,
      note: parsed.suggestedNote,
      txnId: parsed.txnId,
      confidence: parsed.confidence,
      raw: parsed.raw.slice(0, 200),
      parsedAt: now
    });
    if(state.smsLog.length > 100) state.smsLog.length = 100;

    saveState();
    hapticSuccess();
    sheet.remove();
    renderEntries();
    renderSummary();
    renderHomeStats();
    renderTodayCard();
    toast(`✅ ${parsed.direction === 'in' ? '+' : '-'}${fmt(parsed.amount)} added`);
  });

  setTimeout(() => input.focus(), 150);
}

  function openAddBillSheet(){
  const sheet=document.createElement('div');sheet.className='overlay';
  const cats=getAllExpenseCats();
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">New Bill</div>
      <div class="form-group"><label class="form-label">Bill name</label><input type="text" id="bName" placeholder="e.g. Electricity" autofocus></div>
      <div class="form-group"><label class="form-label">Amount</label><input type="number" id="bAmt" placeholder="0" inputmode="decimal"></div>
      <div class="form-group"><label class="form-label">Category</label><select id="bCategory">${cats.map(c=>`<option value="${c.id}">${c.emoji} ${c.name}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">Due date</label><input type="date" id="bDue" value="${new Date().toISOString().slice(0,10)}"></div>
      <div class="form-group"><label class="form-label">Repeat</label><select id="bRepeat"><option value="">Never</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="bCancel">Cancel</button>
        <button class="btn btn-primary" id="bSave">Add Bill</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.querySelector('#bCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#bSave').addEventListener('click',()=>{
    const name=sheet.querySelector('#bName').value.trim();
    const amount=parseFloat(sheet.querySelector('#bAmt').value);
    const due=sheet.querySelector('#bDue').value;
    if(!name){toast('Enter a name');return;}
    if(!amount||amount<=0){toast('Enter an amount');return;}
    if(!due){toast('Pick a due date');return;}
    state.bills.push({
      id:state.nextBillId++,name,amount,
      category:sheet.querySelector('#bCategory').value,
      dueDate:new Date(due+'T12:00:00').toISOString(),
      recurring:!!sheet.querySelector('#bRepeat').value,
      frequency:sheet.querySelector('#bRepeat').value||null,
      paid:false,createdAt:new Date().toISOString()
    });
    saveState();sheet.remove();
    renderBillsCard();renderBillsScreen();
    toast('Bill added');
  });
  }

/* ===== ADD / EDIT ENTRY ===== */
function openAddEntrySheet(presetType){openEntrySheet(presetType,null);}
function openEditEntry(id){const e=state.entries.find(x=>x.id===id);if(e)openEntrySheet(e.type,e);}

function openEntrySheet(presetType,editEntry){
  const sheet=document.createElement('div');sheet.className='overlay';
  let type=editEntry?editEntry.type:(presetType||'expense');
  let category=editEntry?editEntry.category:(type==='expense'?'food':'salary');
  function renderCatGrid(){
    const cats=type==='expense'?getAllExpenseCats():getAllIncomeCats();
    if(!cats.find(c=>c.id===category))category=cats[0].id;
    const btns=cats.map(c=>`<button class="cat-btn ${c.id===category?'active':''}" data-cat="${c.id}" style="--cat-color:${c.color};"><span class="cat-emoji">${c.emoji}</span><span>${c.name}</span></button>`).join('');
    return btns+`<button class="cat-btn add-cat-btn" data-add-cat="1"><span class="cat-emoji">＋</span><span>New</span></button>`;
  }
  const editDate=editEntry?new Date(editEntry.date).toISOString().slice(0,10):new Date().toISOString().slice(0,10);
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">${editEntry?'Edit':'New'} Transaction</div>
      <div class="form-group">
        <label class="form-label">Type</label>
        <div class="segmented" id="entryType">
          <button data-type="expense" class="${type==='expense'?'active':''}">Expense</button>
          <button data-type="income" class="${type==='income'?'active':''}">Income</button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Amount</label>
        <input type="text" id="entryAmt" placeholder="0 or 1500+750" inputmode="tel" value="${editEntry?editEntry.amount:''}">
        <div class="quick-amounts">
          <button data-quick="50">+50</button><button data-quick="100">+100</button>
          <button data-quick="500">+500</button><button data-quick="1000">+1000</button>
          <button data-quick="5000">+5000</button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Category</label>
        <div class="cat-grid" id="catGrid">${renderCatGrid()}</div>
      </div>
      <div class="form-group">
        <label class="form-label">Note (optional)</label>
        <input type="text" id="entryNote" placeholder="e.g. Lunch with friends" value="${editEntry?escapeHtml(editEntry.note||''):''}">
      </div>
<div class="form-group">
  <label class="form-label">Date</label>
  <input type="date" id="entryDate" value="${editDate}">
</div>
${!editEntry?`<div class="form-group">
  <label class="form-label">Repeat</label>
  <select id="entryRepeat">
    <option value="">Never</option>
    <option value="weekly">Every week</option>
    <option value="monthly">Every month</option>
    <option value="yearly">Every year</option>
  </select>
</div>`:''}
<div class="btn-row">
  <button class="btn btn-secondary" id="entryCancel">Cancel</button>
  <button class="btn btn-primary" id="entrySave">${editEntry?'Update':'Save'}</button>
</div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.querySelector('#entryType').addEventListener('click',(e)=>{
    const btn=e.target.closest('button[data-type]');if(!btn)return;
    type=btn.dataset.type;
    sheet.querySelectorAll('#entryType button').forEach(b=>b.classList.toggle('active',b===btn));
    category=type==='expense'?'food':'salary';
    sheet.querySelector('#catGrid').innerHTML=renderCatGrid();
    bindCat();
  });
  let catChosen=!!editEntry; // don't override a category the user picked
  function bindCat(){
    sheet.querySelectorAll('#catGrid .cat-btn').forEach(btn=>{
      btn.addEventListener('click',()=>{
        if(btn.dataset.addCat){openAddCustomCatSheet(type,()=>{sheet.querySelector('#catGrid').innerHTML=renderCatGrid();bindCat();});return;}
        category=btn.dataset.cat;catChosen=true;
        sheet.querySelectorAll('#catGrid .cat-btn').forEach(b=>b.classList.toggle('active',b===btn));
      });
    });
  }
  bindCat();
  sheet.querySelectorAll('[data-quick]').forEach(b=>{
    b.addEventListener('click',()=>{
      const inp=sheet.querySelector('#entryAmt');
      inp.value=(sumAmount(inp.value)||0)+(parseFloat(b.dataset.quick)||0);
    });
  });
  // Remember category by note
  sheet.querySelector('#entryNote').addEventListener('input',(e)=>{
    if(catChosen) return;
    const n=e.target.value.trim().toLowerCase();
    if(!n) return;
    const past=[...state.entries].reverse().find(x=>x.type===type&&(x.note||'').trim().toLowerCase()===n);
    if(!past) return;
    const cats=type==='expense'?getAllExpenseCats():getAllIncomeCats();
    if(!cats.some(c=>c.id===past.category)) return;
    category=past.category;
    sheet.querySelector('#catGrid').innerHTML=renderCatGrid();
    bindCat();
  });
  // Record a past transaction again, dated today
  if(editEntry){
    const again=document.createElement('button');
    again.type='button';again.className='btn btn-secondary';again.style.cssText='width:100%;margin-bottom:12px;';
    again.textContent='🔁 Record again today';
    again.addEventListener('click',()=>{
      const old={...editEntry};
      sheet.remove();openAddEntrySheet(old.type);
      const sh=[...document.querySelectorAll('.overlay')].pop();
      sh.querySelector('#entryAmt').value=old.amount;
      sh.querySelector('#entryNote').value=old.note||'';
      const c=sh.querySelector('#catGrid [data-cat="'+old.category+'"]');
      if(!c){toast('Choose a category, then save');return;}
      c.click();sh.querySelector('#entrySave').click();
    });
    sheet.querySelector('.sheet-title').after(again);
  }
  // One-tap favourites
  if(!editEntry){
    const save=sheet.querySelector('#entrySave');
    const favWrap=document.createElement('div');
    favWrap.className='form-group';
    sheet.querySelector('.sheet-title').after(favWrap);
    const drawFavs=()=>{
      favWrap.innerHTML='';
      (state.settings.favourites||[]).forEach((f,i)=>{
        const chip=document.createElement('span');
        chip.style.cssText='display:inline-flex;margin:0 6px 6px 0;';
        const use=document.createElement('button');
        use.type='button';use.className='btn btn-secondary';
        use.textContent='⭐ '+(f.note||getCat(f.category).name)+' '+fmt(f.amount);
        use.addEventListener('click',()=>{
          type=f.type;category=f.category;catChosen=true;
          sheet.querySelector('#entryAmt').value=f.amount;
          sheet.querySelector('#entryNote').value=f.note;
          sheet.querySelector('#entryDate').value=editDate;
          sheet.querySelector('#entryRepeat').value='';
          sheet.querySelector('#entryFav').checked=false;
          sheet.querySelectorAll('#entryType button').forEach(b=>b.classList.toggle('active',b.dataset.type===type));
          sheet.querySelector('#catGrid').innerHTML=renderCatGrid();bindCat();
          save.click();
        });
        const del=document.createElement('button');
        del.type='button';del.className='btn btn-secondary';del.textContent='×';
        del.addEventListener('click',()=>{
          if(!confirm('Remove this favourite?')) return;
          state.settings.favourites.splice(i,1);saveState();drawFavs();
        });
        chip.append(use,del);favWrap.append(chip);
      });
    };
    drawFavs();
    const opt=document.createElement('label');
    opt.style.cssText='display:flex;gap:8px;align-items:center;margin:0 0 12px;';
    opt.innerHTML='<input type="checkbox" id="entryFav" style="width:auto;"> Save as favourite';
    sheet.querySelector('.btn-row').before(opt);
  }
  sheet.querySelector('#entryCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#entrySave').addEventListener('click',()=>{
  const amt=sumAmount(sheet.querySelector('#entryAmt').value);
  if(!amt||amt<=0){toast('Enter a valid amount');return;}
// Wallet protection: block expenses beyond available balance
if(type==='expense'){
  const prevAmt = editEntry && editEntry.type==='expense' ? editEntry.amount : 0;
  const available = state.settings.walletBalance + prevAmt;
  if(amt > available){
    if(!state.settings.walletInitialized && state.settings.walletBalance === 0){
      toast('Set your starting cash first → Settings → Wallet');
    } else {
      toast(`Not enough in wallet. You have ${fmt(available)}`);
    }
    return;
  }
}
    const note=sheet.querySelector('#entryNote').value.trim();
const dv=sheet.querySelector('#entryDate').value;
let date;
if(dv){
  const selDate = new Date(dv + 'T00:00:00');
  const today = new Date(); today.setHours(0,0,0,0);
  const isToday = selDate.getTime() === today.getTime();
  if(isToday){
    // Today → use the actual current time
    date = new Date().toISOString();
  } else if(editEntry){
    // Editing an existing entry on a past date → preserve original time-of-day
    const orig = new Date(editEntry.date);
    const merged = new Date(dv + 'T00:00:00');
    merged.setHours(orig.getHours(), orig.getMinutes(), orig.getSeconds(), 0);
    date = merged.toISOString();
  } else {
    // Past/future → noon (keeps day stable across timezones)
    date = new Date(dv + 'T12:00:00').toISOString();
  }
} else {
  date = new Date().toISOString();
  }
    // Duplicate warning: same entry recorded in the last 10 minutes
    if(!editEntry){
      const twin=state.entries.find(x=>x.type===type&&x.amount===amt&&x.category===category&&
        (x.note||'').trim().toLowerCase()===note.toLowerCase()&&
        new Date(x.date).toDateString()===new Date(date).toDateString()&&
        Date.now()-new Date(x.createdAt).getTime()<10*60*1000);
      if(twin){
        const mins=Math.round((Date.now()-new Date(twin.createdAt).getTime())/60000);
        if(!confirm('You added '+fmt(amt)+' '+(note||getCat(category).name)+' '+(mins<1?'just now':mins+' min ago')+'. Add again?')) return;
      }
    }
    if(editEntry){
      // Reverse old wallet effect
      if(editEntry.type==='income')adjustWallet(-editEntry.amount);
      else adjustWallet(editEntry.amount);
      // Update
      editEntry.type=type;editEntry.amount=amt;editEntry.category=category;editEntry.note=note;editEntry.date=date;
      // Apply new
      if(type==='income')adjustWallet(+amt);
      else adjustWallet(-amt);
      toast('Updated');
    }else{
  state.entries.push({id:state.nextEntryId++,type,amount:amt,category,note,date,createdAt:new Date().toISOString()});
  if(type==='income')adjustWallet(+amt);
  else adjustWallet(-amt);
  if(sheet.querySelector('#entryFav').checked){
    const favs=state.settings.favourites||(state.settings.favourites=[]);
    if(!favs.some(f=>f.type===type&&f.category===category&&f.amount===amt&&f.note===note)) favs.push({type,category,amount:amt,note});
  }
  // Recurring template
  const repeatEl=sheet.querySelector('#entryRepeat');
  const repeat=repeatEl?repeatEl.value:'';
  if(repeat){
    const next=new Date(date);
    if(repeat==='weekly')next.setDate(next.getDate()+7);
    else if(repeat==='monthly')next.setMonth(next.getMonth()+1);
    else if(repeat==='yearly')next.setFullYear(next.getFullYear()+1);
    const templateId = state.nextTemplateId++;
state.recurringTemplates.push({
  id: templateId, type, amount: amt, category, note,
  frequency: repeat, nextDate: next.toISOString(), active: true,
  createdAt: new Date().toISOString()
});
// Tag the original entry so it's not re-created by processRecurring
const justAdded = state.entries[state.entries.length - 1];
if(justAdded) justAdded.recurringTemplateId = templateId;
  }
  // Budget breach check (fires once per category per month)
if(type==='expense'){
  const n2=new Date();
  const mk=n2.getFullYear()+'-'+(n2.getMonth()+1);
  const ms2=startOfMonth(n2),me2=endOfMonth(n2);
  const spent=state.entries.filter(x=>x.type==='expense'&&x.category===category&&new Date(x.date)>=ms2&&new Date(x.date)<=me2).reduce((s,x)=>s+x.amount,0);
  const bud = getEffectiveBudget(category);
  if(bud){
    const pct = spent/bud;
    const fired=state.settings.firedBudgetAlerts||{};
    const cat=getCat(category);
    // 80% alert
    const warnThreshold = (state.settings.budgetWarnThreshold || 80) / 100;
const warnKey = 'warn:'+category+':'+mk;
if(pct >= warnThreshold && pct < 1 && !fired[warnKey]){
      fired[warnKey]=true;
      state.settings.firedBudgetAlerts=fired;
      setTimeout(()=>toast(`⚠️ ${cat.emoji} ${cat.name} at ${Math.round(pct*100)}% of budget`),500);
fireNativeNotification(
  'Kwacha budget warning',
  `${cat.emoji} ${cat.name} is at ${Math.round(pct*100)}% (${fmt(spent)} of ${fmt(bud)})`
);
    }
    // Over 100%
    const overKey = category+':'+mk;
    if(spent>bud && !fired[overKey]){
      fired[overKey]=true;
      state.settings.firedBudgetAlerts=fired;
      setTimeout(()=>fireConfetti(),300);
      setTimeout(()=>toast(`🚨 Budget exceeded: ${cat.emoji} ${cat.name} — ${fmt(spent)} / ${fmt(bud)}`),700);
      fireNativeNotification(
  'Kwacha budget exceeded',
  `${cat.emoji} ${cat.name}: ${fmt(spent)} of ${fmt(bud)}`
);
    }
  }
}
  toast(repeat?`🔁 Recurring set (${repeat})`:(type==='income'?`+${fmt(amt)} added to wallet`:`-${fmt(amt)} from wallet`));
}
saveState();sheet.remove();
    renderEntries();renderSummary();renderHomeStats();renderTodayCard();
    if(document.getElementById('statsScreen').classList.contains('active'))renderStats();
  });
}

/* ===== CUSTOM CATEGORY ===== */
function openAddCustomCatSheet(type,callback){
  const sheet=document.createElement('div');sheet.className='overlay';
  const palette=['#f97316','#3b82f6','#a855f7','#ec4899','#ef4444','#14b8a6','#6366f1','#22c55e','#10b981','#f59e0b','#92400e','#6b7280'];
  let color=palette[Math.floor(Math.random()*palette.length)];
  let emoji='⭐';
  const emojis=['⭐','🎯','🏆','🎓','🎵','🏥','⛪','🎉','🐕','🍼','💧','🌱','🏋️','✈️','🎨','☕'];
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">New Category</div>
      <div class="form-group">
        <label class="form-label">Name</label>
        <input type="text" id="ccName" placeholder="e.g. Church" autofocus>
      </div>
      <div class="form-group">
        <label class="form-label">Emoji</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;" id="ccEmojis">${emojis.map(e=>`<button data-emoji="${e}" style="font-size:22px;padding:6px 8px;border-radius:10px;background:${e===emoji?'var(--surface-2)':'transparent'};border:2px solid ${e===emoji?'var(--accent)':'transparent'};">${e}</button>`).join('')}</div>
      </div>
      <div class="form-group">
        <label class="form-label">Color</label>
        <div class="color-swatches" id="ccColors">${palette.map(c=>`<div class="swatch ${c===color?'active':''}" data-color="${c}" style="background:${c};"></div>`).join('')}</div>
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="ccCancel">Cancel</button>
        <button class="btn btn-primary" id="ccSave">Add</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.querySelectorAll('#ccEmojis button').forEach(b=>{
    b.addEventListener('click',()=>{
      emoji=b.dataset.emoji;
      sheet.querySelectorAll('#ccEmojis button').forEach(x=>{x.style.background='transparent';x.style.border='2px solid transparent';});
      b.style.background='var(--surface-2)';b.style.border='2px solid var(--accent)';
    });
  });
  sheet.querySelectorAll('#ccColors .swatch').forEach(b=>{
    b.addEventListener('click',()=>{
      color=b.dataset.color;
      sheet.querySelectorAll('#ccColors .swatch').forEach(x=>x.classList.remove('active'));
      b.classList.add('active');
    });
  });
  sheet.querySelector('#ccCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#ccSave').addEventListener('click',()=>{
    const name=sheet.querySelector('#ccName').value.trim();
    if(!name){toast('Enter a name');return;}
    const id='custom_'+Date.now();
    if(type==='expense')state.settings.customExpenseCats.push({id,name,emoji,color});
    else state.settings.customIncomeCats.push({id,name,emoji,color});
    saveState();sheet.remove();
    if(callback)callback();
    renderCustomCatsList();
    toast('Category added');
  });
}
function renderCustomCatsList(){
  const el=document.getElementById('customCatsList');if(!el)return;
  const all=[...(state.settings.customExpenseCats||[]).map(c=>({...c,type:'expense'})),...(state.settings.customIncomeCats||[]).map(c=>({...c,type:'income'}))];
  if(all.length===0){el.innerHTML='<div style="font-size:12px;color:var(--text-2);">None yet</div>';return;}
  el.innerHTML=all.map(c=>`<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);">
    <div style="width:32px;height:32px;border-radius:8px;background:${c.color}20;color:${c.color};display:flex;align-items:center;justify-content:center;font-size:16px;">${c.emoji}</div>
    <div style="flex:1;"><div style="font-weight:600;font-size:14px;">${escapeHtml(c.name)}</div><div style="font-size:11px;color:var(--text-2);">${c.type}</div></div>
    <button class="mini-btn" data-delcat="${c.id}" data-cattype="${c.type}">Delete</button>
  </div>`).join('');
  el.querySelectorAll('[data-delcat]').forEach(b=>{
    b.addEventListener('click',()=>{
const id=b.dataset.delcat;
requirePin('Delete this category?', () => {
  if(b.dataset.cattype==='expense')state.settings.customExpenseCats=state.settings.customExpenseCats.filter(c=>c.id!==id);
  else state.settings.customIncomeCats=state.settings.customIncomeCats.filter(c=>c.id!==id);
  saveState();renderCustomCatsList();toast('Removed');
});
    });
  });
}
function renderSMSLogList(){
  const el = document.getElementById('smsLogList');
  if(!el) return;
  const log = state.smsLog || [];
  if(log.length === 0){
    el.innerHTML = '<div style="font-size:12px;color:var(--text-2);">No SMS parsed yet. Tap "Paste SMS" on the Money tab to try it.</div>';
    return;
  }
  el.innerHTML = log.slice(0, 10).map(s => {
    const isIn = s.direction === 'in';
    const confColor = s.confidence >= 80 ? 'var(--green)' : s.confidence >= 60 ? 'var(--amber)' : 'var(--red)';
    return `
      <div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);">
        <div style="width:32px;height:32px;border-radius:8px;background:color-mix(in srgb,${isIn?'var(--green)':'var(--red)'} 15%,transparent);color:${isIn?'var(--green)':'var(--red)'};display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;">${isIn?'↓':'↑'}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(s.note || s.provider)}</div>
          <div style="font-size:10px;color:var(--text-2);">${escapeHtml(s.provider)} · ${fmtDate(s.parsedAt)} · ${s.confidence}% conf.</div>
        </div>
        <div style="font-size:13px;font-weight:700;color:${isIn?'var(--green)':'var(--red)'};flex-shrink:0;">${isIn?'+':'-'}${fmt(s.amount)}</div>
      </div>`;
  }).join('');
}
  function renderRecurringList(){
  const el = document.getElementById('recurringList');
  if(!el) return;
  const templates = state.recurringTemplates || [];
  if(templates.length === 0){
    el.innerHTML = '<div style="font-size:12px;color:var(--text-2);">None yet. Add a repeating entry from the Money tab.</div>';
    return;
  }
  el.innerHTML = templates.map(t => {
    const cat = getCat(t.category);
    const isPaused = t.active === false;
    const isInc = t.type === 'income';
    return `
      <div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);${isPaused?'opacity:.55;':''}">
        <div style="width:32px;height:32px;border-radius:8px;background:${cat.color}20;color:${cat.color};display:flex;align-items:center;justify-content:center;font-size:16px;">${cat.emoji}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.note||cat.name)}</div>
          <div style="font-size:10px;color:var(--text-2);">${isInc?'+':'-'}${fmt(t.amount)} · ${t.frequency} · next ${fmtDate(t.nextDate)}</div>
        </div>
        <button class="mini-btn" data-toggletpl="${t.id}" style="padding:6px 10px;font-size:11px;">${isPaused?'Resume':'Pause'}</button>
        <button class="mini-btn" data-skiptpl="${t.id}" style="padding:6px 10px;font-size:11px;">Skip</button>
        <button class="entry-del" data-deltpl="${t.id}" style="width:28px;height:28px;font-size:16px;">×</button>
      </div>`;
  }).join('');
  el.querySelectorAll('[data-toggletpl]').forEach(b=>{
    b.addEventListener('click',()=>{
      const t = state.recurringTemplates.find(x => x.id === Number(b.dataset.toggletpl));
      if(!t) return;
      t.active = t.active === false ? true : false;
      saveState(); renderRecurringList(); toast(t.active ? 'Resumed' : 'Paused');
    });
  });
  el.querySelectorAll('[data-skiptpl]').forEach(b=>{
    b.addEventListener('click',()=>{
      const t = state.recurringTemplates.find(x => x.id === Number(b.dataset.skiptpl));
      if(!t) return;
      const next = new Date(t.nextDate);
      if(t.frequency==='weekly') next.setDate(next.getDate()+7);
      else if(t.frequency==='monthly') next.setMonth(next.getMonth()+1);
      else if(t.frequency==='yearly') next.setFullYear(next.getFullYear()+1);
      t.nextDate = next.toISOString();
      saveState(); renderRecurringList(); toast('Skipped one cycle');
    });
  });
  el.querySelectorAll('[data-deltpl]').forEach(b=>{
    b.addEventListener('click',()=>{
      requirePin('Delete this recurring schedule?', () => {
        state.recurringTemplates = state.recurringTemplates.filter(x => x.id !== Number(b.dataset.deltpl));
        saveState(); renderRecurringList(); toast('Deleted');
      });
    });
  });
}

/* ===== BUDGET ===== */
function renderBudgetsList(){
  const el=document.getElementById('budgetList');if(!el)return;
  const budgets=state.settings.budgets||{};
  const keys=Object.keys(budgets);
  if(keys.length===0){el.innerHTML='<div style="font-size:12px;color:var(--text-2);">None yet</div>';return;}
  el.innerHTML=keys.map(k=>{
    const cat=getCat(k);
    return `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);">
      <div style="width:32px;height:32px;border-radius:8px;background:${cat.color}20;color:${cat.color};display:flex;align-items:center;justify-content:center;font-size:16px;">${cat.emoji}</div>
      <div style="flex:1;"><div style="font-weight:600;font-size:14px;">${cat.name}</div><div style="font-size:11px;color:var(--text-2);">${fmt(budgets[k])}/month</div></div>
<button class="mini-btn" data-editbudget="${k}" style="margin-right:6px;">Edit</button>
<button class="mini-btn" data-delbudget="${k}">Delete</button>
    </div>`;
  }).join('');
  el.querySelectorAll('[data-editbudget]').forEach(b=>{
  b.addEventListener('click',()=>{
    const catId = b.dataset.editbudget;
    const cat = getCat(catId);
    const current = state.settings.budgets[catId] || 0;
    const v = b._v;
    if(v === undefined){ formSheet('Budget: '+cat.emoji+' '+cat.name,[{id:'n',label:'Monthly limit',num:true,value:current||''}],o=>{b._v=o.n;b.click();}); return; }
    delete b._v;
    const n = parseFloat(v);
    if(isNaN(n) || n <= 0){ toast('Enter a valid amount'); return; }
    state.settings.budgets[catId] = n;
    saveState();
    renderBudgetsList();
    renderHomeBudgets();
    if(document.getElementById('statsScreen').classList.contains('active')) renderStats();
    toast('Budget updated');
  });
});
  el.querySelectorAll('[data-delbudget]').forEach(b=>{
    b.addEventListener('click',()=>{
      requirePin('Delete this budget?', () => {
  delete state.settings.budgets[b.dataset.delbudget];
  saveState();renderBudgetsList();toast('Budget removed');
});
    });
  });
}
document.getElementById('addBudgetBtn').addEventListener('click',()=>{
  const sheet=document.createElement('div');sheet.className='overlay';
  const allCats = getAllExpenseCats();
const existing = state.settings.budgets || {};
const cats = allCats.filter(c => !(c.id in existing));
if(cats.length === 0){
  toast('All categories already have budgets');
  return;
}
let selCat=cats[0].id;
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">Add Budget</div>
      <div class="form-group">
        <label class="form-label">Category</label>
        <select id="bCat">${cats.map(c=>`<option value="${c.id}">${c.emoji} ${c.name}</option>`).join('')}</select>
      </div>
      <div class="form-group">
        <label class="form-label">Monthly limit (K)</label>
        <input type="number" id="bAmt" placeholder="0" inputmode="decimal">
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="bCancel">Cancel</button>
        <button class="btn btn-primary" id="bSave">Save</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.querySelector('#bCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#bSave').addEventListener('click',()=>{
    const c=sheet.querySelector('#bCat').value;
    const a=parseFloat(sheet.querySelector('#bAmt').value);
    if(!a||a<=0){toast('Enter an amount');return;}
    state.settings.budgets[c]=a;
    saveState();sheet.remove();renderBudgetsList();toast('Budget saved');
    if(document.getElementById('statsScreen').classList.contains('active'))renderStats();
  });
});
function openGoalHistorySheet(goalId){
  const g = state.goals.find(x => x.id === goalId);
  if(!g) return;
  const contribs = (state.savingsContributions || [])
    .filter(c => c.goalId === goalId)
    .sort((a,b) => new Date(b.date) - new Date(a.date));

  const totalContributed = contribs.reduce((s,c) => s + c.amount, 0);
  const count = contribs.length;
  const remaining = Math.max(g.target - g.current, 0);
  const firstDate = contribs.length > 0 ? new Date(contribs[contribs.length-1].date) : null;
  const daysSince = firstDate ? Math.max(1, Math.floor((Date.now() - firstDate.getTime()) / 86400000)) : 0;
  const avgPerDay = daysSince > 0 ? totalContributed / daysSince : 0;
  const avgPerWeek = avgPerDay * 7;
  const avgPerMonth = avgPerDay * 30;
  const daysToFinish = avgPerDay > 0 ? Math.ceil(remaining / avgPerDay) : Infinity;
  const projectedDate = isFinite(daysToFinish) ? new Date(Date.now() + daysToFinish * 86400000) : null;

  let paceStatus = 'no-due';
  let paceMessage = '';
  if(g.dueDate && g.target > 0){
    const due = new Date(g.dueDate);
    if(remaining === 0){ paceStatus = 'done'; paceMessage = '🎉 Goal reached'; }
    else if(avgPerDay === 0){ paceStatus = 'idle'; paceMessage = '⚠️ No contributions logged yet'; }
    else if(projectedDate && projectedDate <= due){
      paceStatus = 'ahead';
      const daysEarly = Math.floor((due - projectedDate) / 86400000);
      paceMessage = daysEarly > 7 ? `✅ On track — finish ~${daysEarly} days early` : '✅ On track for due date';
    } else if(projectedDate){
      paceStatus = 'behind';
      const daysLate = Math.floor((projectedDate - due) / 86400000);
      paceMessage = `⚠️ Behind — projected ~${daysLate} days late`;
    }
  } else if(!g.dueDate){
    paceMessage = 'ℹ️ No due date — set one to track pace';
  }

  let requiredPerDay = 0, requiredPerWeek = 0, daysLeft = 0;
  if(g.dueDate && remaining > 0){
    daysLeft = Math.max(1, Math.ceil((new Date(g.dueDate) - Date.now()) / 86400000));
    requiredPerDay = remaining / daysLeft;
    requiredPerWeek = requiredPerDay * 7;
  }

  const statusColors = {
    ahead: { bg: 'var(--green)', icon: '✅', label: 'On Track' },
    behind: { bg: 'var(--red)', icon: '⚠️', label: 'Behind' },
    idle: { bg: 'var(--amber)', icon: '⏸️', label: 'Idle' },
    done: { bg: 'var(--green)', icon: '🏆', label: 'Complete' },
    'no-due': { bg: 'var(--text-2)', icon: 'ℹ️', label: 'No Due Date' }
  };
  const sc = statusColors[paceStatus] || statusColors['no-due'];

  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">${g.emoji || '🎯'} ${escapeHtml(g.name)}</div>

      <div class="report-card" style="background:linear-gradient(135deg,${sc.bg},color-mix(in srgb,${sc.bg} 60%,#000));color:#fff;border:none;margin-bottom:14px;">
        <div style="font-size:32px;margin-bottom:4px;">${sc.icon}</div>
        <div style="font-size:18px;font-weight:800;">${sc.label}</div>
        <div style="font-size:13px;opacity:.9;margin-top:4px;">${paceMessage}</div>
      </div>

      <div class="report-card">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Progress</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Saved</div><div style="font-size:16px;font-weight:700;margin-top:3px;color:var(--green);">${fmt(g.current)}</div></div>
          <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Target</div><div style="font-size:16px;font-weight:700;margin-top:3px;">${fmt(g.target)}</div></div>
          <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Remaining</div><div style="font-size:16px;font-weight:700;margin-top:3px;">${fmt(remaining)}</div></div>
          <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Progress</div><div style="font-size:16px;font-weight:700;margin-top:3px;">${g.target>0?Math.min(100,g.current/g.target*100).toFixed(0):0}%</div></div>
        </div>
      </div>

      <div class="report-card">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Contribution Pace</div>
        ${count === 0
          ? '<div style="font-size:13px;color:var(--text-2);text-align:center;padding:12px;">No contributions logged yet.<br>Start adding funds to track pace.</div>'
          : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Per Day</div><div style="font-size:15px;font-weight:700;margin-top:3px;">${fmt(avgPerDay)}</div></div>
              <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Per Week</div><div style="font-size:15px;font-weight:700;margin-top:3px;">${fmt(avgPerWeek)}</div></div>
              <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Per Month</div><div style="font-size:15px;font-weight:700;margin-top:3px;">${fmt(avgPerMonth)}</div></div>
              <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Projected</div><div style="font-size:12px;font-weight:700;margin-top:3px;">${projectedDate ? fmtDate(projectedDate.toISOString()) : '—'}</div></div>
            </div>`}
      </div>

    ${g.dueDate && remaining > 0 ? (() => {
  const gapPerDay = Math.max(requiredPerDay - avgPerDay, 0);
  const gapPerWeek = gapPerDay * 7;
  const needBoost = paceStatus === 'behind' || paceStatus === 'idle';
  let suggestionHtml = '';

  if(needBoost){
    if(avgPerDay === 0){
      suggestionHtml = `
        <div style="margin-top:10px;padding:12px;background:color-mix(in srgb,var(--amber) 12%,transparent);border-radius:10px;border-left:3px solid var(--amber);">
          <div style="font-size:13px;font-weight:700;color:var(--amber);margin-bottom:6px;">💡 Start now</div>
          <div style="font-size:12px;line-height:1.5;">You haven't contributed yet. To hit <strong>${fmtDate(g.dueDate)}</strong>, you need:</div>
          <div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Per day</div><div style="font-size:14px;font-weight:700;color:var(--accent);">${fmt(requiredPerDay)}</div></div>
            <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Per week</div><div style="font-size:14px;font-weight:700;color:var(--accent);">${fmt(requiredPerWeek)}</div></div>
          </div>
        </div>`;
    } else {
      const catchUpRate = requiredPerDay;
      const fasterBy = gapPerWeek > 0 ? `+${fmt(gapPerWeek)}/week` : 'a bit more';
      suggestionHtml = `
        <div style="margin-top:10px;padding:12px;background:color-mix(in srgb,var(--red) 10%,transparent);border-radius:10px;border-left:3px solid var(--red);">
          <div style="font-size:13px;font-weight:700;color:var(--red);margin-bottom:6px;">🚨 Catch-up needed</div>
          <div style="font-size:12px;line-height:1.5;">At your current pace, you'll miss <strong>${fmtDate(g.dueDate)}</strong>. To get back on track:</div>
          <div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">New daily rate</div><div style="font-size:14px;font-weight:700;color:var(--accent);">${fmt(requiredPerDay)}<span style="font-size:10px;color:var(--text-2);font-weight:400;"> (was ${fmt(avgPerDay)})</span></div></div>
            <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">New weekly rate</div><div style="font-size:14px;font-weight:700;color:var(--accent);">${fmt(requiredPerWeek)}<span style="font-size:10px;color:var(--text-2);font-weight:400;"> (was ${fmt(avgPerWeek)})</span></div></div>
          </div>
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);font-size:11px;color:var(--text-2);line-height:1.5;">
            <strong style="color:var(--text);">Translation:</strong> Add <strong style="color:var(--red);">${fasterBy}</strong> more than you're currently saving.
          </div>
        </div>`;
    }
  } else if(paceStatus === 'ahead'){
    const buffer = Math.max(avgPerDay - requiredPerDay, 0);
    const bufferWeek = buffer * 7;
    suggestionHtml = `
      <div style="margin-top:10px;padding:12px;background:color-mix(in srgb,var(--green) 10%,transparent);border-radius:10px;border-left:3px solid var(--green);">
        <div style="font-size:13px;font-weight:700;color:var(--green);margin-bottom:6px;">🎉 You're ahead</div>
        <div style="font-size:12px;line-height:1.5;">Keep this pace and you'll reach your target <strong>${projectedDate ? fmtDate(projectedDate.toISOString()) : ''}</strong>, before ${fmtDate(g.dueDate)}.</div>
        ${bufferWeek > 0 ? `<div style="margin-top:8px;font-size:11px;color:var(--text-2);">Buffer: saving <strong style="color:var(--green);">${fmt(bufferWeek)}/week</strong> more than required.</div>` : ''}
      </div>`;
  }

  return `
<div class="report-card" style="border-left:4px solid var(--accent);">
  <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:10px;">To Hit Due Date</div>
  <div style="font-size:12px;color:var(--text-2);margin-bottom:8px;">${daysLeft} day${daysLeft===1?'':'s'} left until ${fmtDate(g.dueDate)}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
    <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Required/day</div><div style="font-size:15px;font-weight:700;margin-top:3px;color:var(--accent);">${fmt(requiredPerDay)}</div></div>
    <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Required/week</div><div style="font-size:15px;font-weight:700;margin-top:3px;color:var(--accent);">${fmt(requiredPerWeek)}</div></div>
  </div>
  ${suggestionHtml}
</div>`;
})() : ''}

      <div class="report-card">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Contribution History (${count})</div>
        ${count === 0
          ? '<div style="font-size:13px;color:var(--text-2);text-align:center;padding:12px;">No contributions yet.</div>'
          : contribs.map(c => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);">
                <div>
                  <div style="font-size:13px;font-weight:600;">${fmt(c.amount)}</div>
                  <div style="font-size:11px;color:var(--text-2);">${fmtDate(c.date)}${c.note ? ' · ' + escapeHtml(c.note) : ''}</div>
                </div>
                <div style="font-size:11px;color:var(--text-2);">${new Date(c.date).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'})}</div>
              </div>`).join('')}
      </div>

      <button class="btn btn-secondary" id="goalHistClose" style="margin-top:8px;">Close</button>
    </div>`;
  document.body.appendChild(sheet);
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#goalHistClose').addEventListener('click',()=>sheet.remove());
}
  function openEditGoalSheet(goalId){
  const g = state.goals.find(x => x.id === goalId);
  if(!g) return;
  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">Edit Goal</div>
      <div class="form-group">
        <label class="form-label">Name</label>
        <input type="text" id="egName" value="${escapeHtml(g.name)}">
      </div>
      <div class="form-group">
        <label class="form-label">Target amount (K)</label>
        <input type="number" id="egTarget" value="${g.target}" inputmode="decimal">
      </div>
      <div class="form-group">
        <label class="form-label">Target date (optional)</label>
        <input type="date" id="egDue" value="${g.dueDate ? new Date(g.dueDate).toISOString().slice(0,10) : ''}">
      </div>
      <div class="form-group">
        <label class="form-label">Reminder</label>
        <select id="egReminder">
          <option value="none" ${g.reminder==='none'||!g.reminder?'selected':''}>None</option>
          <option value="daily" ${g.reminder==='daily'?'selected':''}>Daily</option>
          <option value="weekly" ${g.reminder==='weekly'?'selected':''}>Weekly</option>
          <option value="monthly" ${g.reminder==='monthly'?'selected':''}>Monthly</option>
        </select>
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="egCancel">Cancel</button>
        <button class="btn btn-primary" id="egSave">Save</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.addEventListener('click', (e) => { if(e.target===sheet) sheet.remove(); });
  sheet.querySelector('#egCancel').addEventListener('click', () => sheet.remove());
  sheet.querySelector('#egSave').addEventListener('click', () => {
    const n = sheet.querySelector('#egName').value.trim();
    const t = parseFloat(sheet.querySelector('#egTarget').value);
    const d = sheet.querySelector('#egDue').value;
    const r = sheet.querySelector('#egReminder').value;
    if(!n){ toast('Enter a name'); return; }
    if(!t || t <= 0){ toast('Enter valid target'); return; }
    if(t < g.current){ toast(`Target cannot be less than already saved (${fmt(g.current)})`); return; }
    g.name = n;
    g.target = t;
    g.dueDate = d ? new Date(d + 'T12:00:00').toISOString() : null;
    g.reminder = r;
    if(g.current >= g.target && !g.completed){ g.completed = true; g.completedAt = new Date().toISOString(); }
    else if(g.current < g.target && g.completed){ g.completed = false; g.completedAt = null; }
    saveState();
    sheet.remove();
    renderGoals();
    toast('Goal updated');
  });
}
/* ===== GOALS ===== */
function renderGoals(){
  const list=document.getElementById('goalsList');

  // Auto-mark completion before filtering
  (state.goals||[]).forEach(g=>{
    if(!g.completed && g.current >= g.target && g.target > 0){
      g.completed = true;
      g.completedAt = new Date().toISOString();
    }
  });

  // Apply filter
  const allGoals = state.goals.slice();
  let visible;
  if(currentGoalFilter === 'completed'){
    visible = allGoals.filter(g => g.completed);
  } else if(currentGoalFilter === 'active'){
    visible = allGoals.filter(g => !g.completed);
  } else {
    visible = allGoals;
  }
  // Completed last
  visible.sort((a,b)=>(a.completed?1:0)-(b.completed?1:0));

if(allGoals.length===0){
  list.innerHTML = emptyState({
    icon: '🎯',
    title: 'No goals yet',
    sub: 'Set a target. Save weekly. Watch yourself get closer every day.',
    action: { label: '+ Create your first goal', onClick: () => document.getElementById('fabAddGoal').click() }
  });
  return;
}
if(visible.length===0){
  if(currentGoalFilter === 'completed'){
    list.innerHTML = emptyState({ icon: '🏁', title: 'No completed goals yet', sub: 'Finish one to see it here. Keep pushing!' });
  } else {
    list.innerHTML = emptyState({ icon: '🎯', title: 'No active goals', sub: 'All caught up. Create a new goal to keep growing.', action: { label: '+ New goal', onClick: () => document.getElementById('fabAddGoal').click() } });
  }
  return;
}
list.innerHTML=visible.map(g=>{
  const pct=Math.min(100,g.current/g.target*100);
  const remaining=Math.max(g.target-g.current,0);

  // Pace + due info
  let paceText = '';
  let dueText = '';
  let isOverdue = false;
  if(g.dueDate){
    const due = new Date(g.dueDate);
    const now = new Date();
    const daysLeft = (due - now) / 86400000;
    dueText = `Due ${fmtDate(g.dueDate)}`;
    if(remaining <= 0){
      paceText = 'Goal reached 🎉';
    } else if(daysLeft <= 0){
      paceText = `⚠️ Overdue by ${Math.abs(Math.round(daysLeft))}d`;
      isOverdue = true;
    } else if(daysLeft < 1){
      paceText = `Pay ${fmt(remaining)} today`;
    } else if(daysLeft <= 30){
      paceText = `Pay ~${fmt(remaining/daysLeft)}/day`;
    } else if(daysLeft <= 180){
      paceText = `Pay ~${fmt(remaining/(daysLeft/7))}/week`;
    } else {
      paceText = `Pay ~${fmt(remaining/(daysLeft/30))}/month`;
    }
  }
  const reminderIcon = (g.reminder && g.reminder !== 'none') ? ' 🔔' : '';

const isDone = g.completed === true;
const doneBadge = isDone ? `<span style="display:inline-block;background:var(--green);color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px;margin-left:6px;">✓ DONE</span>` : '';

return `<div class="goal-card" style="${isDone?'opacity:.75;':''}">
  <div class="goal-top">
    <div class="goal-icon" style="background:${g.color}20;color:${g.color};">${g.emoji}</div>
    <div class="goal-info">
      <div class="goal-name">${escapeHtml(g.name)}${doneBadge}</div>
      <div class="goal-target">${fmt(g.current)} of ${fmt(g.target)}</div>
    </div>
   <button class="agent-delete" data-editgoal="${g.id}" title="Edit" style="background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent);margin-right:6px;">
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
</button>
<button class="agent-delete" data-delgoal="${g.id}" title="Delete">
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
</button>
      </div>
<div class="goal-progress-bar" style="position:relative;">
  <div class="goal-progress-fill" style="width:${pct}%;background:linear-gradient(90deg,${g.color},${g.color}99);"></div>
  <div style="position:absolute;left:25%;top:0;bottom:0;width:1px;background:${pct>=25?'rgba(255,255,255,.5)':'var(--border)'};"></div>
  <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:${pct>=50?'rgba(255,255,255,.5)':'var(--border)'};"></div>
  <div style="position:absolute;left:75%;top:0;bottom:0;width:1px;background:${pct>=75?'rgba(255,255,255,.5)':'var(--border)'};"></div>
</div>
<div style="display:flex;justify-content:space-between;font-size:9px;color:var(--text-2);margin-top:2px;padding:0 2px;">
  <span style="${pct>=25?'color:var(--green);font-weight:700;':''}">25%</span>
  <span style="${pct>=50?'color:var(--green);font-weight:700;':''}">50%</span>
  <span style="${pct>=75?'color:var(--green);font-weight:700;':''}">75%</span>
  <span style="${pct>=100?'color:var(--green);font-weight:700;':''}">100%</span>
</div>
<div class="goal-stats">
  <span>${pct.toFixed(0)}% complete</span>
  <span>${remaining>0?fmt(remaining)+' to go':'Goal reached! 🎉'}</span>
</div>
${(dueText||paceText)?`<div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:10px;color:${isOverdue?'var(--red)':'var(--text-2)'};font-weight:${isOverdue?'600':'400'};">
  <span>${dueText}${reminderIcon}</span>
  <span>${paceText}</span>
</div>`:''} 
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px;">
  ${isDone
    ? `<div style="display:flex;align-items:center;justify-content:center;gap:6px;padding:12px 8px;background:color-mix(in srgb,var(--green) 15%,transparent);color:var(--green);border-radius:12px;font-size:12px;font-weight:700;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">🏆 Done${g.completedAt ? ' ' + fmtDate(g.completedAt).replace(', ' + new Date(g.completedAt).getFullYear(), '') : ''}</div>`
    : `<button class="btn btn-primary" data-addgoal="${g.id}" style="padding:12px 8px;font-size:13px;font-weight:600;min-width:0;">+ Add funds</button>`}
  <button class="btn btn-secondary" data-goalhist="${g.id}" style="padding:12px 8px;font-size:13px;font-weight:600;min-width:0;">📊 History</button>
</div>
    </div>`;
  }).join('');
list.querySelectorAll('[data-editgoal]').forEach(b=>{
  b.addEventListener('click',()=>openEditGoalSheet(Number(b.dataset.editgoal)));
});
  list.querySelectorAll('[data-delgoal]').forEach(b=>{
  b.addEventListener('click',()=>{
    requirePin('Delete this goal?', () => {
      const id = Number(b.dataset.delgoal);
      const snap = JSON.parse(JSON.stringify(state.goals.find(g => g.id === id)));
      const contributions = (state.savingsContributions || []).filter(c => c.goalId === id);
      state.goals = state.goals.filter(g => g.id !== id);
      state.savingsContributions = (state.savingsContributions || []).filter(c => c.goalId !== id);
      saveState(); renderGoals();
      pushUndo('Goal deleted', () => {
        state.goals.push(snap);
        state.savingsContributions = (state.savingsContributions || []).concat(contributions);
        saveState(); renderGoals();
      });
    });
  });
});
list.querySelectorAll('[data-goalhist]').forEach(b=>{
  b.addEventListener('click',()=>{ openGoalHistorySheet(Number(b.dataset.goalhist)); });
});
  list.querySelectorAll('[data-addgoal]').forEach(b=>{
    b.addEventListener('click',()=>{
      const g=state.goals.find(x=>x.id===Number(b.dataset.addgoal));if(!g)return;
      const v=b._v;
      if(v===undefined){ formSheet('Add to '+g.name,[{id:'n',label:'Amount (wallet: '+fmt(state.settings.walletBalance)+')',num:true}],o=>{b._v=o.n;b.click();}); return; }
      delete b._v;
const amt=v;
if(!amt||amt<=0){toast('Enter an amount');return;}
const remaining = Math.max(g.target - g.current, 0);
if(amt > remaining){
  toast(`Amount exceeds remaining ${fmt(remaining)}`);
  return;
}
if(amt>state.settings.walletBalance){
  toast(`Not enough in wallet. You have ${fmt(state.settings.walletBalance)}`);
  return;
}
g.current+=amt;
g.lastDepositAt = new Date().toISOString();
if(g.current >= g.target && g.target > 0 && !g.completed){
  g.completed = true;
  g.completedAt = new Date().toISOString();
}
adjustWallet(-amt, 'goal_deposit', g.id);
if(!state.savingsContributions) state.savingsContributions = [];
state.savingsContributions.push({
  id: Date.now() + Math.floor(Math.random()*1000),
  goalId: g.id,
  goalName: g.name,
  amount: amt,
  date: new Date().toISOString()
});
      saveState();renderGoals();renderSummary();
      if(g.current>=g.target&&g.target>0)fireConfetti();
      toast(`Added ${fmt(amt)} to goal`);
    });
  });
}
  document.getElementById('goalChips').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'); if(!chip) return;
  document.querySelectorAll('#goalChips .chip').forEach(c=>c.classList.remove('active'));
  chip.classList.add('active');
  currentGoalFilter = chip.dataset.goalfilter;
  renderGoals();
});
document.getElementById('fabAddGoal').addEventListener('click',()=>{
  const sheet=document.createElement('div');sheet.className='overlay';
  const palette=['#3b82f6','#22c55e','#f97316','#a855f7','#ec4899','#14b8a6','#f59e0b','#ef4444'];
  let color=palette[0];
  let emoji='🎯';
  const emojis=['🎯','💰','📱','🏠','🚗','🎓','✈️','💻','📷','💍','🏆','🎁'];
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">New Goal</div>
      <div class="form-group">
        <label class="form-label">Name</label>
        <input type="text" id="gName" placeholder="e.g. New phone" autofocus>
      </div>
      <div class="form-group">
        <label class="form-label">Target amount (K)</label>
        <input type="number" id="gTarget" placeholder="0" inputmode="decimal">
      </div>
      <div class="form-group">
  <label class="form-label">Starting amount (optional)</label>
  <input type="number" id="gStart" placeholder="0" inputmode="decimal">
</div>
<div class="form-group">
  <label class="form-label">Target date (optional)</label>
  <input type="date" id="gDue">
</div>
<div class="form-group">
  <label class="form-label">Reminder</label>
  <select id="gReminder">
    <option value="none">None</option>
    <option value="daily">Daily</option>
    <option value="weekly">Weekly</option>
    <option value="monthly">Monthly</option>
  </select>
</div>
<div class="form-group">
  <label class="form-label">Icon</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;" id="gEmojis">${emojis.map(e=>`<button data-emoji="${e}" style="font-size:22px;padding:6px 8px;border-radius:10px;background:${e===emoji?'var(--surface-2)':'transparent'};border:2px solid ${e===emoji?'var(--accent)':'transparent'};">${e}</button>`).join('')}</div>
      </div>
      <div class="form-group">
        <label class="form-label">Color</label>
        <div class="color-swatches" id="gColors">${palette.map(c=>`<div class="swatch ${c===color?'active':''}" data-color="${c}" style="background:${c};"></div>`).join('')}</div>
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="gCancel">Cancel</button>
        <button class="btn btn-primary" id="gSave">Create</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.querySelectorAll('#gEmojis button').forEach(b=>{
    b.addEventListener('click',()=>{emoji=b.dataset.emoji;sheet.querySelectorAll('#gEmojis button').forEach(x=>{x.style.background='transparent';x.style.border='2px solid transparent';});b.style.background='var(--surface-2)';b.style.border='2px solid var(--accent)';});
  });
  sheet.querySelectorAll('#gColors .swatch').forEach(b=>{
    b.addEventListener('click',()=>{color=b.dataset.color;sheet.querySelectorAll('#gColors .swatch').forEach(x=>x.classList.remove('active'));b.classList.add('active');});
  });
  sheet.querySelector('#gCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#gSave').addEventListener('click',()=>{
    const name=sheet.querySelector('#gName').value.trim();
    const target=parseFloat(sheet.querySelector('#gTarget').value);
    const start=parseFloat(sheet.querySelector('#gStart').value)||0;
    if(!name){toast('Enter a name');return;}
if(!target||target<=0){toast('Enter target amount');return;}
    if(start>0&&start>state.settings.walletBalance){
  toast(`Not enough in wallet. You have ${fmt(state.settings.walletBalance)}`);
  return;
}
const gDueEl = sheet.querySelector('#gDue');
const gRemEl = sheet.querySelector('#gReminder');
const gDueVal = gDueEl ? gDueEl.value : '';
const gRemVal = gRemEl ? gRemEl.value : 'none';
const nowIso = new Date().toISOString();
const newGoalId = state.nextGoalId++;
state.goals.push({
  id: newGoalId,
  name, target, current:start, emoji, color,
  dueDate: gDueVal ? new Date(gDueVal+'T12:00:00').toISOString() : null,
  reminder: gRemVal || 'none',
  lastDepositAt: nowIso,
  lastReminderAt: null,
  createdAt: nowIso
});
    if(start>0){
      adjustWallet(-start, 'goal_deposit', newGoalId);
      if(!state.savingsContributions) state.savingsContributions = [];
      state.savingsContributions.push({
        id: Date.now() + Math.floor(Math.random()*1000),
        goalId: newGoalId,
        goalName: name,
        amount: start,
        date: nowIso,
        note: 'Initial'
      });
    }
    saveState();sheet.remove();renderGoals();renderSummary();
    toast('Goal created');
  });
});

/* ===== PERSON DETAIL ===== */
function openDetail(id){currentDetailId=id;switchScreen('detailScreen');renderDetail();}
function closeDetail(){currentDetailId=null;switchScreen('peopleScreen');renderAll();}
document.getElementById('detailBack').addEventListener('click',closeDetail);
document.getElementById('detailEditBtn').addEventListener('click',()=>{
  const a=state.people.find(x=>x.id===currentDetailId);if(!a)return;
  openEditPersonSheet(a);
});

function renderDetail(){
  const a=state.people.find(x=>x.id===currentDetailId);
  if(!a){closeDetail();return;}
  const debt = getDebt(a.id);
  let balClass;
const isZeroBal = Math.abs(a.balance) < 0.01;
if(isZeroBal) balClass = 'value-green';
else if(a.mode==='owes_me')balClass=a.balance>0?'value-green':'value-red';
else balClass=a.balance<0?'value-red':'value-green';
  const isZero = Math.abs(a.balance) < 0.01;
const modeText = isZero ? 'Even' : (a.mode==='owes_me'?'Owes you':'You owe');
  const bg=avatarColor(a.name);

  // Build payments list from debt, newest first
  const payments = debt ? debt.payments.slice().sort((x,y)=>new Date(y.date)-new Date(x.date)) : [];
  const activeCount = payments.filter(p => !p.reversed).length;

  const debtInfoCard = debt ? `
    <div class="report-card" style="margin-bottom:16px;">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:10px;">Debt Record</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Original</div><div style="font-size:15px;font-weight:700;margin-top:3px;">${fmt(debt.originalAmount)}</div></div>
        <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Remaining</div><div style="font-size:15px;font-weight:700;margin-top:3px;">${fmt(debt.remainingAmount)}</div></div>
        <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Status</div><div style="font-size:13px;font-weight:700;margin-top:3px;text-transform:capitalize;">${debt.status}</div></div>
        <div><div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Payments</div><div style="font-size:13px;font-weight:700;margin-top:3px;">${activeCount} active</div></div>
      </div>
    </div>` : '';

  const body=document.getElementById('detailBody');
  setTimeout(()=>addShareButtons(a,payments),0);
  body.innerHTML=`
    <div class="detail-balance-card">
      <div class="agent-avatar" style="margin:0 auto 12px;width:64px;height:64px;font-size:26px;background:${bg};">${(a.name[0]||'?').toUpperCase()}</div>
      <div class="detail-name">${escapeHtml(a.name)}</div>
      <div class="detail-mode">${modeText}${a.phone?' • '+escapeHtml(a.phone):''}</div>
      <div class="detail-balance ${balClass}">${fmt(a.balance)}</div>
      ${a.dueDate?`<div style="margin-top:8px;font-size:12px;color:var(--text-2);">Due: ${fmtDate(a.dueDate)}</div>`:''}
    </div>
    ${debtInfoCard}
    <div class="detail-actions">
      <button class="btn btn-primary" id="addTxnBtn" style="flex:1;">+ Add Transaction</button>
      <button class="btn btn-secondary" id="settleBtn" style="flex:0 0 auto;padding:14px 20px;">Settle</button>
    </div>
    <h3 style="font-size:15px;margin-bottom:10px;color:var(--text-2);">Payment History (${payments.length})</h3>
<div id="txnList">
  ${payments.length===0?'<div class="empty-state" style="padding:30px;"><p>No payments yet.</p></div>':
    payments.map(p=>{
      const isReversed = p.reversed === true;
      const isReversal = p.reversalOf != null;
      const cashIn = p.cashDirection === 'in';
      const btnHtml = isReversed
        ? `<button class="mini-btn" disabled style="font-size:10px;padding:4px 8px;opacity:.4;cursor:not-allowed;">Reversed</button>`
        : isReversal
          ? `<button class="mini-btn" disabled style="font-size:10px;padding:4px 8px;opacity:.4;cursor:not-allowed;">Reversal</button>`
          : a.status === 'active'
            ? `<button class="mini-btn" data-reverse="${p.id}" style="font-size:10px;padding:4px 8px;">Reverse</button>`
            : `<button class="mini-btn" disabled style="font-size:10px;padding:4px 8px;opacity:.4;cursor:not-allowed;">Locked</button>`;
      return `
      <div class="txn-item" style="${isReversed?'opacity:.55;':''}${isReversal?'border-left:3px solid var(--amber);':''}">
        <div class="txn-icon ${cashIn?'up':'down'}">${cashIn?'↓':'↑'}</div>
        <div class="txn-info" style="min-width:0;">
          <div class="txn-amount ${isReversed?'':cashIn?'value-green':'value-red'}" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span>${cashIn?'+':'-'}${fmt(p.amount)}</span>
            ${isReversed?'<span style="font-size:9px;color:var(--red);font-weight:700;">REVERSED</span>':''}
            ${isReversal?'<span style="font-size:9px;color:var(--amber);font-weight:700;">REVERSAL</span>':''}
          </div>
          <div class="txn-note" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(p.note||'No note')}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;gap:8px;">
            <span style="font-size:10px;color:var(--text-2);">${fmtDate(p.date)}</span>
            ${btnHtml}
          </div>
        </div>
      </div>`;
    }).join('')}
</div>`;
  body.querySelector('#addTxnBtn').addEventListener('click',()=>openAddTxnDialog(a.id));
  body.querySelector('#settleBtn').addEventListener('click',()=>settlePerson(a.id));
  body.querySelectorAll('[data-reverse]').forEach(btn=>{
    btn.addEventListener('click',()=>reversePayment(a.id, Number(btn.dataset.reverse)));
  });
  }
function reversePayment(personId, paymentId){
  const a = state.people.find(x => x.id === personId);
  const debt = getDebt(personId);
  if(!a || !debt) return;
  const payment = debt.payments.find(p => p.id === paymentId);
  if(!payment || payment.reversed) return;

  requirePin(`Reverse this payment of ${fmt(payment.amount)}?\n\nA reversing entry will be added. History is preserved.`, () => {
    const now = new Date().toISOString();

    // Determine how much the person's balance changes back
    // If payment was cash 'in' (they paid me → balance decreased), reversal increases balance
    // If payment was cash 'out' (I paid them → balance increased), reversal decreases balance
    const balanceRestore = payment.cashDirection === 'in' ? +payment.amount : -payment.amount;
    const walletRestore = payment.cashDirection === 'in' ? -payment.amount : +payment.amount;

    // Wallet protection
    if(walletRestore < 0 && Math.abs(walletRestore) > state.settings.walletBalance){
      toast(`Not enough in wallet to reverse. You have ${fmt(state.settings.walletBalance)}`);
      return;
    }

    // Mark original as reversed
    payment.reversed = true;
    payment.reversedAt = now;

    // Add reversing payment
    debt.payments.push({
      id: state.nextPaymentId++,
      amount: payment.amount,
      cashDirection: payment.cashDirection === 'in' ? 'out' : 'in',
      date: now,
      note: `Reversal of payment #${payment.id}${payment.note ? ' — ' + payment.note : ''}`,
      reversed: false,
      reversalOf: payment.id,
      reversedAt: null
    });

    // Update person
    a.balance += balanceRestore;
    a.updatedAt = now;
    // Revive if settled and now has balance
    if(a.status === 'settled' && a.balance !== 0) a.status = 'active';
    // Flip mode if needed
    if(a.mode === 'owes_me' && a.balance < 0) a.mode = 'i_owe';
    else if(a.mode === 'i_owe' && a.balance > 0) a.mode = 'owes_me';

    adjustWallet(walletRestore, 'reversal', personId);
    recalcDebt(personId);
    saveState();
    renderDetail();
    renderAll();
    toast('Payment reversed');
  });
  }
function openEditPersonSheet(a){
  const sheet=document.createElement('div');sheet.className='overlay';
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">Edit Person</div>
      <div class="form-group"><label class="form-label">Name</label><input type="text" id="epName" value="${escapeHtml(a.name)}"></div>
      <div class="form-group"><label class="form-label">Phone</label><input type="tel" id="epPhone" value="${escapeHtml(a.phone||'')}"></div>
      <div class="form-group"><label class="form-label">Email</label><input type="email" id="epEmail" value="${escapeHtml(a.email||'')}"></div>
      <div class="form-group"><label class="form-label">Note</label><input type="text" id="epNote" value="${escapeHtml(a.notes||'')}"></div>
      <div class="form-group"><label class="form-label">Due Date</label><input type="date" id="epDue" value="${a.dueDate?a.dueDate.slice(0,10):''}"></div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="epCancel">Cancel</button>
        <button class="btn btn-primary" id="epSave">Save</button>
      </div>
<div class="btn-row" style="margin-top:14px;">
  <button class="btn btn-danger" id="epDelete" ${a.status==='active'?'style="opacity:.5;"':''}>
    ${a.status==='active'?'🔒 Settle first to delete':'Delete Person'}
  </button>
</div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.querySelector('#epCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#epSave').addEventListener('click',()=>{
    const n=sheet.querySelector('#epName').value.trim();
    if(!n){toast('Name required');return;}
    a.name=n;
    a.phone=sheet.querySelector('#epPhone').value.trim();
    a.email=sheet.querySelector('#epEmail').value.trim();
    a.notes=sheet.querySelector('#epNote').value.trim();
    const d=sheet.querySelector('#epDue').value;
    a.dueDate=d?new Date(d+'T12:00:00').toISOString():null;
    a.updatedAt=new Date().toISOString();
    saveState();sheet.remove();renderDetail();renderAll();
    toast('Updated');
  });
    sheet.querySelector('#epDelete').addEventListener('click',()=>{
  // If active with a balance, warn strongly; otherwise allow straight delete
  if(a.status==='active' && Math.abs(a.balance) >= 0.01){
    if(!confirm(`"${a.name}" is still active with a balance of ${fmt(a.balance)}.\n\nDeleting will remove the person, their debt record, and all payment history. Continue?`)) return;
  } else {
    if(!confirm(`Permanently delete "${a.name}" and all their history?`)) return;
  }
requirePin('Confirm delete', () => {
  state.people=state.people.filter(x=>x.id!==a.id);
  state.transactions=state.transactions.filter(t=>(t.personId||t.agentId)!==a.id);
  saveState();sheet.remove();closeDetail();renderAll();
  toast('Deleted');
});
});
}

function openAddTxnDialog(personId){
  const a=state.people.find(x=>x.id===personId);if(!a)return;
  const sheet=document.createElement('div');sheet.className='overlay';
  let options;
  if(a.mode==='owes_me')options=[{v:'std',label:'They paid me'},{v:'rev',label:'I lent more'}];
  else options=[{v:'std',label:'I paid them'},{v:'rev',label:'They lent more'}];
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">Transaction</div>
      <div class="sheet-info">${escapeHtml(a.name)} — ${a.mode==='owes_me'?'owes you':'you owe'} ${fmt(Math.abs(a.balance))}</div>
      <div class="form-group">
        <label class="form-label">Direction</label>
        <div class="segmented" id="txnDir">
          <button data-dir="std" class="active">${options[0].label}</button>
          <button data-dir="rev">${options[1].label}</button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Amount</label>
        <input type="number" id="txnAmt" placeholder="0" inputmode="decimal" autofocus>
        <div class="quick-amounts">
          <button data-quick="50">+50</button><button data-quick="100">+100</button>
          <button data-quick="500">+500</button><button data-quick="1000">+1000</button>
        </div>
      </div>
      <div class="form-group"><label class="form-label">Note (optional)</label><input type="text" id="txnNote" placeholder="e.g. Partial payment"></div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="txnCancel">Cancel</button>
        <button class="btn btn-primary" id="txnSave">Save</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  let dir='std';
  sheet.querySelector('#txnDir').addEventListener('click',(e)=>{
    const btn=e.target.closest('button[data-dir]');if(!btn)return;
    dir=btn.dataset.dir;
    sheet.querySelectorAll('#txnDir button').forEach(b=>b.classList.toggle('active',b===btn));
  });
  sheet.querySelectorAll('[data-quick]').forEach(b=>{
    b.addEventListener('click',()=>{const inp=sheet.querySelector('#txnAmt');inp.value=(parseFloat(inp.value)||0)+(parseFloat(b.dataset.quick)||0);});
  });
  sheet.querySelector('#txnCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#txnSave').addEventListener('click',()=>{
    const amt=parseFloat(sheet.querySelector('#txnAmt').value);
    if(!amt||amt<=0){toast('Enter a valid amount');return;}
    const note=sheet.querySelector('#txnNote').value.trim();
    const now=new Date().toISOString();
let walletDelta=0,balanceDelta=0,purpose='';
if(a.mode==='owes_me'){
  if(dir==='std'){walletDelta=+amt;balanceDelta=-amt;purpose='collection';}
  else{walletDelta=-amt;balanceDelta=+amt;purpose='lending';}
}else{
  if(dir==='std'){walletDelta=-amt;balanceDelta=+amt;purpose='debt_payment';}
  else{walletDelta=+amt;balanceDelta=-amt;purpose='borrowing';}
    }
    // Wallet protection: block any action that would overdraw
if(walletDelta<0&&Math.abs(walletDelta)>state.settings.walletBalance){
  toast(`Not enough in wallet. You have ${fmt(state.settings.walletBalance)}`);
  return;
}
a.balance+=balanceDelta;
    // Auto-revive: a settled person who gets a new transaction goes back to Active
if(a.status==='settled' && a.balance!==0){
  a.status='active';
                                             }
let flipped=false;
    if(a.mode==='owes_me'&&a.balance<0){a.mode='i_owe';flipped=true;}
    else if(a.mode==='i_owe'&&a.balance>0){a.mode='owes_me';flipped=true;}
    a.updatedAt=now;
    adjustWallet(walletDelta, 'person_txn', a.id);
state.transactions.push({id:state.nextTxnId++,personId:a.id,amount:balanceDelta,note,date:now,createdAt:now,purpose});
// Structured payment record
let debt = getDebt(a.id);
if(!debt){
  // Safety fallback
  debt = {
    id: state.nextDebtId++, personId: a.id, direction: a.mode,
    originalAmount: Math.abs(a.balance - balanceDelta),
    remainingAmount: Math.abs(a.balance),
    createdDate: now, dueDate: a.dueDate, status: 'active',
    payments: [], notes: a.notes || '', createdAt: now, updatedAt: now
  };
  state.debts.push(debt);
}
debt.payments.push({
  id: state.nextPaymentId++,
  amount: amt,
  cashDirection: walletDelta >= 0 ? 'in' : 'out',
  date: now,
  note: note || '',
  reversed: false,
  reversalOf: null,
  reversedAt: null
});
recalcDebt(a.id);
saveState();sheet.remove();renderDetail();renderAll();
    if(flipped)toast(`✓ Flipped → ${a.mode==='owes_me'?'They now owe you':'You now owe them'} ${fmt(Math.abs(a.balance))}`);
    else toast('Transaction added');
  });
}

function settlePerson(personId){
  const a=state.people.find(x=>x.id===personId);if(!a)return;
  let walletImpact=0,impactText='';
  if(a.mode==='owes_me'&&a.balance>0){walletImpact=a.balance;impactText=`+${fmt(a.balance)} to wallet (they paid you)`;}
  else if(a.mode==='i_owe'&&a.balance<0){walletImpact=a.balance;impactText=`-${fmt(Math.abs(a.balance))} from wallet (you paid them)`;}
  // Wallet protection: can't settle a debt if wallet can't cover it
  if(walletImpact<0 && Math.abs(walletImpact) > state.settings.walletBalance){
    toast(`Not enough in wallet to settle. You have ${fmt(state.settings.walletBalance)}, need ${fmt(Math.abs(walletImpact))}`);
    return;
  }
  let msg=`Settle & archive ${a.name}?`;
  if(a.balance!==0)msg+=`\n\n${impactText}`;
msg+=`\n\nHistory is preserved in the debt record. You can delete it permanently later from the Settled tab.`;
  if(!confirm(msg))return;
  adjustWallet(walletImpact, 'settlement', personId);
// Preserve debt payment history — never wipe
const debt = getDebt(personId);
if(debt){
  debt.status = 'settled';
  debt.remainingAmount = 0;
  debt.updatedAt = new Date().toISOString();
}
a.status='settled';a.balance=0;a.updatedAt=new Date().toISOString();
  saveState();
  closeDetail();
  fireConfetti();
  toast('Settled! 🎉');
}

/* ===== QUICK ADD PERSON ===== */
function openQuickAddPerson(){
  const sheet=document.createElement('div');sheet.className='overlay';
let __saving = false;
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">New Person</div>
      <div class="form-group">
        <label class="form-label">Name *</label>
        <input type="text" id="qaName" placeholder="e.g. John Doe" autofocus>
      </div>
      <div class="form-group">
        <label class="form-label">Amount * <span style="color:var(--red);font-weight:400;font-size:11px;">(required)</span></label>
        <input type="number" id="qaAmount" placeholder="0" inputmode="decimal">
        <div class="quick-amounts">
          <button data-quick="50">+50</button><button data-quick="100">+100</button>
          <button data-quick="500">+500</button><button data-quick="1000">+1000</button>
          <button data-quick="5000">+5000</button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Mode</label>
        <div class="segmented" id="qaMode">
          <button data-mode="owes_me" class="active">Owes Me</button>
          <button data-mode="i_owe">I Owe</button>
        </div>
      </div>
      <div class="sheet-info" id="qaHint">I gave them money → wallet goes down</div>
      <button class="expand-btn" id="qaExpand">+ More options</button>
      <div id="qaExtra" class="hidden">
        <div class="form-group"><label class="form-label">Phone</label><input type="tel" id="qaPhone"></div>
        <div class="form-group"><label class="form-label">Email</label><input type="email" id="qaEmail"></div>
        <div class="form-group"><label class="form-label">Note</label><input type="text" id="qaNote"></div>
        <div class="form-group"><label class="form-label">Due Date</label><input type="date" id="qaDue"></div>
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="qaCancel">Cancel</button>
        <button class="btn btn-primary" id="qaSave">Save</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  let mode='owes_me';
  const hint=sheet.querySelector('#qaHint');
  function updateHint(){hint.textContent=mode==='owes_me'?'I gave them money → wallet goes down':'They gave me money → wallet goes up';}
  sheet.querySelector('#qaMode').addEventListener('click',(e)=>{
    const btn=e.target.closest('button[data-mode]');if(!btn)return;
    sheet.querySelectorAll('#qaMode button').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');mode=btn.dataset.mode;updateHint();
  });
  sheet.querySelectorAll('[data-quick]').forEach(b=>{
    b.addEventListener('click',()=>{const inp=sheet.querySelector('#qaAmount');inp.value=(parseFloat(inp.value)||0)+(parseFloat(b.dataset.quick)||0);});
  });
  sheet.querySelector('#qaExpand').addEventListener('click',()=>{
    sheet.querySelector('#qaExtra').classList.toggle('hidden');
    sheet.querySelector('#qaExpand').textContent=sheet.querySelector('#qaExtra').classList.contains('hidden')?'+ More options':'− Hide options';
  });
  sheet.querySelector('#qaCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
sheet.querySelector('#qaSave').addEventListener('click',()=>{
  if(__saving) return;
  const name=sheet.querySelector('#qaName').value.trim();
  if(!name){toast('Please enter a name');return;}
    const amtRaw=sheet.querySelector('#qaAmount').value.trim();
    let amount=parseFloat(amtRaw);
    if(!amtRaw||isNaN(amount)||amount<=0){toast('Amount is required');sheet.querySelector('#qaAmount').focus();return;}
// Lending money requires balance in wallet
if(mode==='owes_me' && amount>state.settings.walletBalance){
  toast(`Not enough in wallet. You have ${fmt(state.settings.walletBalance)}`);
  return;
}
const now=new Date().toISOString();
    const initialBalance=mode==='owes_me'?amount:-amount;
    const walletDelta=mode==='owes_me'?-amount:+amount;
    const person={
      id:state.nextPersonId++,
      name,
      phone:sheet.querySelector('#qaPhone').value.trim(),
      email:sheet.querySelector('#qaEmail').value.trim(),
      notes:sheet.querySelector('#qaNote').value.trim(),
      mode,balance:initialBalance,status:'active',
      dueDate:sheet.querySelector('#qaDue').value?new Date(sheet.querySelector('#qaDue').value+'T12:00:00').toISOString():null,
      createdAt:now,updatedAt:now
    };
  
    __saving = true;
state.people.push(person);
state.transactions.push({id:state.nextTxnId++,personId:person.id,amount:initialBalance,note:'Initial',date:now,createdAt:now});
  
  // Structured debt record — single source of truth going forward
const initialPayment = {
  id: state.nextPaymentId++,
  amount: amount,
  cashDirection: mode === 'owes_me' ? 'out' : 'in',
  date: now,
  note: 'Initial',
  reversed: false,
  reversalOf: null,
  reversedAt: null
};
state.debts.push({
  id: state.nextDebtId++,
  personId: person.id,
  direction: mode,
  originalAmount: amount,
  remainingAmount: amount,
  createdDate: now,
  dueDate: person.dueDate,
  status: 'active',
  payments: [initialPayment],
  notes: person.notes || '',
  createdAt: now,
  updatedAt: now
});
adjustWallet(walletDelta);
    saveState();renderAll();sheet.remove();
    toast(`Added · wallet ${walletDelta>=0?'+':''}${fmt(walletDelta)}`);
  });
  updateHint();
}

/* ===== CHALLENGES SCREEN ===== */
let currentChallengeFilter = 'active';

function openChallengesScreen(){
  const s = document.getElementById('challengesScreen');
  if(!s) return;
  document.querySelectorAll('.screen').forEach(x => x.classList.remove('active'));
  s.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  renderChallengesScreen();
}
function closeChallengesScreen(){
  document.querySelectorAll('.screen').forEach(x => x.classList.remove('active'));
  document.getElementById('goalsScreen').classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.screen === 'goalsScreen'));
  window.scrollTo(0, 0);
}

function renderChallengesScreen(){
  const list = document.getElementById('challengesList');
  if(!list) return;
  if(!state.challenges) state.challenges = [];

  let visible = state.challenges.slice();
  if(currentChallengeFilter === 'active') visible = visible.filter(c => c.active && !c.completed);
  else if(currentChallengeFilter === 'completed') visible = visible.filter(c => c.completed);

  visible.sort((a,b) => (a.completed?1:0) - (b.completed?1:0) || new Date(b.createdAt) - new Date(a.createdAt));

  if(visible.length === 0){
    if(currentChallengeFilter === 'active'){
      list.innerHTML = emptyState({
        icon: '🏆',
        title: 'No active challenges',
        sub: 'Start a challenge and build a savings habit that sticks.',
        action: { label: '+ Start a challenge', onClick: () => openChallengeTemplatesSheet() }
      });
    } else if(currentChallengeFilter === 'completed'){
      list.innerHTML = emptyState({ icon: '🎖️', title: 'No completed challenges', sub: 'Finish one and it will appear here.' });
    } else {
      list.innerHTML = emptyState({
        icon: '✨', title: 'No challenges yet',
        sub: 'Pick a template — 52-week, daily K100, monthly K20,000, or build your own.',
        action: { label: '+ Start your first challenge', onClick: () => openChallengeTemplatesSheet() }
      });
    }
    return;
  }

  list.innerHTML = visible.map(ch => {
    const prog = computeChallengeProgress(ch);
    const streak = computeChallengeStreak(ch);
    const suggested = computeChallengeSuggestedAmount(ch);
    const isDone = ch.completed;
    const nextMilestone = prog.nextMilestone;
    const periodLabel = ch.period === 'daily' ? 'day' : ch.period === 'weekly' ? 'week' : 'month';

    const streakBadge = streak >= 2
      ? `<span style="display:inline-flex;align-items:center;gap:3px;background:color-mix(in srgb,#f97316 15%,transparent);color:#f97316;padding:2px 8px;border-radius:8px;font-size:10px;font-weight:800;margin-left:6px;">🔥 ${streak} ${periodLabel}${streak===1?'':'s'}</span>`
      : '';

    return `
      <div class="goal-card" style="${isDone?'opacity:.75;':''}border-left:4px solid ${ch.color || 'var(--accent)'};">
        <div class="goal-top">
          <div class="goal-icon" style="background:${(ch.color||'#4CAF50')}20;color:${ch.color||'#4CAF50'};">${ch.icon || '🏆'}</div>
          <div class="goal-info">
            <div class="goal-name">${escapeHtml(ch.name)}${streakBadge}${isDone?' <span style="background:var(--green);color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px;margin-left:6px;">✓ DONE</span>':''}</div>
            <div class="goal-target">${fmt(prog.current)} of ${fmt(prog.target)}</div>
          </div>
          <button class="agent-delete" data-delchallenge="${ch.id}" title="Delete">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
        <div class="goal-progress-bar" style="position:relative;">
          <div class="goal-progress-fill" style="width:${prog.pct}%;background:linear-gradient(90deg,${ch.color},${ch.color}99);"></div>
          <div style="position:absolute;left:25%;top:0;bottom:0;width:1px;background:${prog.pct>=25?'rgba(255,255,255,.5)':'var(--border)'};"></div>
          <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:${prog.pct>=50?'rgba(255,255,255,.5)':'var(--border)'};"></div>
          <div style="position:absolute;left:75%;top:0;bottom:0;width:1px;background:${prog.pct>=75?'rgba(255,255,255,.5)':'var(--border)'};"></div>
        </div>
        <div class="goal-stats">
          <span>${prog.pct.toFixed(0)}% complete</span>
          <span>${prog.remaining>0?fmt(prog.remaining)+' to go':'Goal reached! 🎉'}</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-2);margin-bottom:10px;">
          <span>${prog.periodsDone} / ${prog.periodsTotal} ${periodLabel}s done</span>
          <span>Next: ${fmt(suggested)}</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px;">
          <button class="btn btn-secondary" data-chhist="${ch.id}" style="padding:12px 8px;font-size:13px;font-weight:600;min-width:0;">📊 History</button>
          ${isDone
            ? `<div style="display:flex;align-items:center;justify-content:center;gap:6px;padding:12px 8px;background:color-mix(in srgb,var(--green) 15%,transparent);color:var(--green);border-radius:12px;font-size:12px;font-weight:700;">🏆 Complete</div>`
            : `<button class="btn btn-primary" data-cdeposit="${ch.id}" style="padding:12px 8px;font-size:13px;font-weight:600;min-width:0;">+ Deposit ${fmt(suggested)}</button>`}
        </div>
      </div>`;
  }).join('');

  list.querySelectorAll('[data-cdeposit]').forEach(b => {
    b.addEventListener('click', () => openChallengeDepositSheet(Number(b.dataset.cdeposit)));
  });
  list.querySelectorAll('[data-chhist]').forEach(b => {
    b.addEventListener('click', () => openChallengeHistorySheet(Number(b.dataset.chhist)));
  });
  list.querySelectorAll('[data-delchallenge]').forEach(b => {
    b.addEventListener('click', () => {
      requirePin('Delete this challenge? Linked goal will be removed.', () => {
        const id = Number(b.dataset.delchallenge);
        const ch = state.challenges.find(c => c.id === id);
        if(ch && ch.goalId){
          state.goals = state.goals.filter(g => g.id !== ch.goalId);
          state.savingsContributions = (state.savingsContributions || []).filter(c => c.goalId !== ch.goalId);
        }
        state.challenges = state.challenges.filter(c => c.id !== id);
        saveState();
        renderChallengesScreen();
        renderGoals();
        toast('Challenge deleted');
      });
    });
  });
}

function openChallengeTemplatesSheet(){
  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">Start a Challenge</div>
      <div class="sheet-info" style="text-align:left;line-height:1.5;">
        Pick a template. Kwacha will create a goal and track your progress automatically.
      </div>
      <div id="ctmplList" style="margin-top:8px;">
        ${CHALLENGE_TEMPLATES.map(t => `
          <div class="entry-card" data-tmpl="${t.id}" style="border-left:4px solid ${t.color};cursor:pointer;">
            <div class="entry-icon" style="background:${t.color}20;color:${t.color};font-size:22px;">${t.icon}</div>
            <div class="entry-info">
              <div class="entry-cat">${escapeHtml(t.name)}</div>
              <div class="entry-note">${escapeHtml(t.description)}</div>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-2)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:.5;"><polyline points="9 18 15 12 9 6"/></svg>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-secondary" id="ctmplCancel" style="margin-top:12px;">Cancel</button>
    </div>`;
  document.body.appendChild(sheet);
  sheet.addEventListener('click', (e) => { if(e.target === sheet) sheet.remove(); });
  sheet.querySelector('#ctmplCancel').addEventListener('click', () => sheet.remove());
  sheet.querySelectorAll('[data-tmpl]').forEach(el => {
    el.addEventListener('click', () => {
      const tmpl = CHALLENGE_TEMPLATES.find(t => t.id === el.dataset.tmpl);
      if(!tmpl) return;
      sheet.remove();
      if(tmpl.id === 'custom'){ openCustomChallengeSheet(); }
      else { confirmStartChallenge(tmpl); }
    });
  });
}

function confirmStartChallenge(tmpl){
  if(!confirm(`Start "${tmpl.name}"?\n\nTarget: ${fmt(tmpl.target)}\nThis creates a linked goal automatically.`)) return;
  const ch = startChallenge(tmpl);
  hapticSuccess();
  renderChallengesScreen();
  renderGoals();
  fireConfetti();
  toast(`🚀 Challenge started!`);
}

function openCustomChallengeSheet(){
  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">Custom Challenge</div>
      <div class="form-group">
        <label class="form-label">Name</label>
        <input type="text" id="ccName" placeholder="e.g. Holiday Fund" autofocus>
      </div>
      <div class="form-group">
        <label class="form-label">Period</label>
        <select id="ccPeriod">
          <option value="daily">Daily</option>
          <option value="weekly" selected>Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Amount per period (K)</label>
        <input type="number" id="ccAmount" placeholder="0" inputmode="decimal">
      </div>
      <div class="form-group">
        <label class="form-label">Number of periods</label>
        <input type="number" id="ccPeriods" value="12" inputmode="numeric">
      </div>
      <div class="form-group">
        <label class="form-label">Icon</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;" id="ccEmojis">
          ${['🏆','🎯','🌟','💎','🔥','🚀','💰','🎁','🏖️','🚗','🏠','📱'].map(e => `<button type="button" data-emoji="${e}" style="font-size:22px;padding:6px 8px;border-radius:10px;background:transparent;border:2px solid transparent;">${e}</button>`).join('')}
        </div>
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="ccCancel">Cancel</button>
        <button class="btn btn-primary" id="ccSave">Create</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  let chosenEmoji = '🏆';
  sheet.querySelectorAll('[data-emoji]').forEach(b => {
    b.addEventListener('click', () => {
      chosenEmoji = b.dataset.emoji;
      sheet.querySelectorAll('[data-emoji]').forEach(x => { x.style.background = 'transparent'; x.style.border = '2px solid transparent'; });
      b.style.background = 'var(--surface-2)';
      b.style.border = '2px solid var(--accent)';
    });
  });
  sheet.addEventListener('click', (e) => { if(e.target === sheet) sheet.remove(); });
  sheet.querySelector('#ccCancel').addEventListener('click', () => sheet.remove());
  sheet.querySelector('#ccSave').addEventListener('click', () => {
    const name = sheet.querySelector('#ccName').value.trim();
    const amount = parseFloat(sheet.querySelector('#ccAmount').value);
    const periods = parseInt(sheet.querySelector('#ccPeriods').value) || 12;
    if(!name){ toast('Enter a name'); return; }
    if(!amount || amount <= 0){ toast('Enter a valid amount'); return; }
    if(periods < 1){ toast('At least 1 period'); return; }
    const tmpl = {
      id: 'custom_' + Date.now(),
      name, icon: chosenEmoji, color: '#14b8a6',
      type: 'fixed',
      period: sheet.querySelector('#ccPeriod').value,
      amount, periods,
      target: amount * periods
    };
    startChallenge(tmpl);
    sheet.remove();
    hapticSuccess();
    renderChallengesScreen();
    renderGoals();
    fireConfetti();
    toast('🚀 Challenge started!');
  });
}

function openChallengeDepositSheet(challengeId){
  const ch = state.challenges.find(c => c.id === challengeId);
  if(!ch) return;
  const suggested = computeChallengeSuggestedAmount(ch);
  const remaining = Math.max(ch.target - ch.current, 0);
  const maxAllowed = Math.min(remaining, state.settings.walletBalance);

  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">${ch.icon} Deposit to ${escapeHtml(ch.name)}</div>
      <div class="sheet-info">From wallet · Balance: ${fmt(state.settings.walletBalance)}</div>
      <div class="form-group">
        <label class="form-label">Amount (K)</label>
        <input type="number" id="cdAmt" value="${suggested}" inputmode="decimal" autofocus>
        <div class="quick-amounts">
          <button data-quick="${suggested}">Suggested</button>
          <button data-quick="${Math.round(suggested/2)}">Half</button>
          <button data-quick="${Math.round(suggested*2)}">Double</button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Note (optional)</label>
        <input type="text" id="cdNote" placeholder="e.g. Week 3">
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="cdCancel">Cancel</button>
        <button class="btn btn-primary" id="cdSave">Deposit</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  sheet.querySelectorAll('[data-quick]').forEach(b => {
    b.addEventListener('click', () => {
      sheet.querySelector('#cdAmt').value = b.dataset.quick;
    });
  });
  sheet.addEventListener('click', (e) => { if(e.target === sheet) sheet.remove(); });
  sheet.querySelector('#cdCancel').addEventListener('click', () => sheet.remove());
  sheet.querySelector('#cdSave').addEventListener('click', () => {
    const amt = parseFloat(sheet.querySelector('#cdAmt').value);
    const note = sheet.querySelector('#cdNote').value.trim();
    if(!amt || amt <= 0){ toast('Enter a valid amount'); return; }
    if(amt > state.settings.walletBalance){
      toast(`Not enough in wallet. You have ${fmt(state.settings.walletBalance)}`);
      return;
    }
    if(amt > remaining){
      toast(`Exceeds remaining ${fmt(remaining)}`);
      return;
    }

    const now = new Date().toISOString();
    ch.current += amt;
    ch.entries.push({ date: now, amount: amt, note: note || `Deposit ${ch.entries.length + 1}` });

    // Sync linked goal
    const goal = state.goals.find(g => g.id === ch.goalId);
    if(goal){
      goal.current = ch.current;
      goal.lastDepositAt = now;
      if(goal.current >= goal.target && goal.target > 0 && !goal.completed){
        goal.completed = true;
        goal.completedAt = now;
      }
    }

    if(!state.savingsContributions) state.savingsContributions = [];
    state.savingsContributions.push({
      id: Date.now() + Math.floor(Math.random() * 1000),
      goalId: ch.goalId,
      goalName: ch.name,
      amount: amt,
      date: now,
      note: note || `Challenge deposit`
    });

    adjustWallet(-amt, 'challenge_deposit', ch.id);

    if(ch.current >= ch.target && ch.target > 0){
      ch.completed = true;
      ch.completedAt = now;
      ch.active = false;
      fireConfetti();
      hapticSuccess();
      setTimeout(() => toast(`🏆 Challenge complete! ${ch.name}`), 400);
    } else {
      hapticSuccess();
      toast(`+${fmt(amt)} deposited · ${fmt(ch.current)}/${fmt(ch.target)}`);
    }

    saveState();
    sheet.remove();
    renderChallengesScreen();
    renderGoals();
    renderHomeNudges();
  });
}

function openChallengeHistorySheet(challengeId){
  const ch = state.challenges.find(c => c.id === challengeId);
  if(!ch) return;
  const entries = (ch.entries || []).slice().sort((a,b) => new Date(b.date) - new Date(a.date));
  const streak = computeChallengeStreak(ch);
  const prog = computeChallengeProgress(ch);
  const periodLabel = ch.period === 'daily' ? 'Day' : ch.period === 'weekly' ? 'Week' : 'Month';

  const sheet = document.createElement('div');
  sheet.className = 'overlay';
  sheet.innerHTML = `
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">${ch.icon} ${escapeHtml(ch.name)}</div>

      <div class="report-card" style="background:linear-gradient(135deg,${ch.color},color-mix(in srgb,${ch.color} 55%,#000));color:#fff;border:none;margin-bottom:14px;">
        <div style="font-size:11px;opacity:.85;text-transform:uppercase;font-weight:700;letter-spacing:1px;margin-bottom:6px;">Progress</div>
        <div style="font-size:26px;font-weight:800;">${fmt(prog.current)}</div>
        <div style="font-size:12px;opacity:.85;margin-top:2px;">of ${fmt(prog.target)} · ${prog.pct.toFixed(0)}%</div>
        ${streak >= 2 ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.25);font-size:13px;font-weight:700;">🔥 ${streak} ${periodLabel.toLowerCase()} streak</div>` : ''}
      </div>

      <div class="report-card">
        <div class="report-title"><span>📊 Summary</span></div>
        <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
          <span style="font-size:13px;">Deposits made</span>
          <span style="font-size:13px;font-weight:700;">${entries.length}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
          <span style="font-size:13px;">Periods total</span>
          <span style="font-size:13px;font-weight:700;">${ch.periods}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
          <span style="font-size:13px;">Remaining</span>
          <span style="font-size:13px;font-weight:700;">${fmt(prog.remaining)}</span>
        </div>
      </div>

      <div class="report-card">
        <div class="report-title"><span>Contribution History (${entries.length})</span></div>
        ${entries.length === 0
          ? '<div style="font-size:13px;color:var(--text-2);text-align:center;padding:12px;">No deposits yet.</div>'
          : entries.map((e, i) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);">
                <div>
                  <div style="font-size:13px;font-weight:700;">${fmt(e.amount)}</div>
                  <div style="font-size:11px;color:var(--text-2);">${escapeHtml(e.note || periodLabel + ' ' + (entries.length - i))}</div>
                </div>
                <div style="font-size:11px;color:var(--text-2);">${fmtDate(e.date)}</div>
              </div>`).join('')}
      </div>

      <button class="btn btn-secondary" id="chHistClose">Close</button>
    </div>`;
  document.body.appendChild(sheet);
  sheet.addEventListener('click', (e) => { if(e.target === sheet) sheet.remove(); });
  sheet.querySelector('#chHistClose').addEventListener('click', () => sheet.remove());
}
/* ===== FORECAST SCREEN ===== */
let currentForecastTab = 'forecast';

function openForecastScreen(){
  const s = document.getElementById('forecastScreen');
  if(!s) return;
  document.querySelectorAll('.screen').forEach(x => x.classList.remove('active'));
  s.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  renderForecastScreen();
}
function closeForecastScreen(){
  document.querySelectorAll('.screen').forEach(x => x.classList.remove('active'));
  document.getElementById('statsScreen').classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.screen === 'statsScreen'));
  window.scrollTo(0, 0);
}

function renderForecastScreen(){
  const container = document.getElementById('forecastContainer');
  if(!container) return;
  if(currentForecastTab === 'insights'){
    renderInsightsView(container);
  } else {
    renderForecastView(container);
  }
}

function renderForecastView(container){
  const f = projectForecast(90);

  const heroColor = f.projectedAt30 >= 0 ? 'var(--accent)' : 'var(--red)';

  // Warning banner if going negative
  let warnHtml = '';
  if(f.firstNegativeDay){
    const d = new Date(f.firstNegativeDay.date);
    warnHtml = `
      <div class="report-card" style="background:linear-gradient(135deg,var(--red),color-mix(in srgb,var(--red) 60%,#000));color:#fff;border:none;">
        <div style="font-size:28px;margin-bottom:6px;">⚠️</div>
        <div style="font-size:16px;font-weight:800;">Cash crunch ahead</div>
        <div style="font-size:13px;opacity:.9;margin-top:4px;">Projected balance goes negative on <strong>${d.toLocaleDateString('en-US',{day:'2-digit',month:'short',year:'numeric'})}</strong> (day ${f.firstNegativeDay.day}).</div>
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.25);font-size:12px;">Shortfall: <strong>${fmt(Math.abs(f.firstNegativeDay.balance))}</strong></div>
      </div>`;
  } else if(f.projectedAt90 > f.startBalance){
    warnHtml = `
      <div class="report-card" style="background:linear-gradient(135deg,var(--green),color-mix(in srgb,var(--green) 60%,#000));color:#fff;border:none;">
        <div style="font-size:28px;margin-bottom:6px;">✅</div>
        <div style="font-size:16px;font-weight:800;">On track for 90 days</div>
        <div style="font-size:13px;opacity:.9;margin-top:4px;">At your current pace, you'll add ${fmt(f.projectedAt90 - f.startBalance)} to your wallet.</div>
      </div>`;
  }

  // Chart
  const chartHtml = buildForecastChart(f.series);

  container.innerHTML = `
    ${warnHtml}

    <div class="report-card" style="background:linear-gradient(135deg,${heroColor},color-mix(in srgb,${heroColor} 55%,#000));color:#fff;border:none;">
      <div style="font-size:11px;opacity:.85;text-transform:uppercase;font-weight:700;letter-spacing:1px;margin-bottom:6px;">Starting Balance</div>
      <div style="font-size:28px;font-weight:800;letter-spacing:-1px;">${fmt(f.startBalance)}</div>
      <div style="font-size:12px;opacity:.85;margin-top:6px;">Based on ${f.avg.daysAnalyzed} days of activity</div>
    </div>

    <div class="report-card">
      <div class="report-title"><span>📅 Projected Balance</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:8px;">
        <div>
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">30 Days</div>
          <div style="font-size:16px;font-weight:800;margin-top:4px;color:${f.projectedAt30 >= 0 ? 'var(--green)' : 'var(--red)'};">${fmt(f.projectedAt30)}</div>
        </div>
        <div>
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">60 Days</div>
          <div style="font-size:16px;font-weight:800;margin-top:4px;color:${f.projectedAt60 >= 0 ? 'var(--green)' : 'var(--red)'};">${fmt(f.projectedAt60)}</div>
        </div>
        <div>
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">90 Days</div>
          <div style="font-size:16px;font-weight:800;margin-top:4px;color:${f.projectedAt90 >= 0 ? 'var(--green)' : 'var(--red)'};">${fmt(f.projectedAt90)}</div>
        </div>
      </div>
    </div>

    ${chartHtml}

    <div class="report-card">
      <div class="report-title"><span>📊 Assumptions</span></div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">Avg daily income</span>
        <span style="font-size:13px;font-weight:700;color:var(--green);">+${fmt(f.avg.dailyIncome)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">Avg daily expense</span>
        <span style="font-size:13px;font-weight:700;color:var(--red);">-${fmt(f.avg.dailyExpense)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">Net per day</span>
        <span style="font-size:13px;font-weight:700;color:${f.avg.netPerDay >= 0 ? 'var(--green)' : 'var(--red)'};">${f.avg.netPerDay >= 0 ? '+' : ''}${fmt(f.avg.netPerDay)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">Scheduled income (90d)</span>
        <span style="font-size:13px;font-weight:700;color:var(--green);">+${fmt(f.totalScheduledIncome)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">Scheduled expense (90d)</span>
        <span style="font-size:13px;font-weight:700;color:var(--red);">-${fmt(f.totalScheduledExpense)}</span>
      </div>
    </div>

    <div class="report-card" style="background:var(--surface-2);border:none;">
      <div style="font-size:12px;color:var(--text-2);line-height:1.5;">
        💡 <strong style="color:var(--text);">How it works:</strong> Uses your last 30 days of activity plus scheduled bills, recurring templates, and debt due dates. It's a projection — real life may vary.
      </div>
    </div>
  `;
}

function buildForecastChart(series){
  const w = 320, hgt = 160, padL = 40, padR = 10, padT = 12, padB = 24;
  const innerW = w - padL - padR;
  const innerH = hgt - padT - padB;

  const values = series.map(s => s.balance);
  const maxV = Math.max(...values, 0);
  const minV = Math.min(...values, 0);
  const range = Math.max(maxV - minV, 1);

  const xStep = innerW / (series.length - 1 || 1);
  const points = series.map((s, i) => {
    const x = padL + i * xStep;
    const y = padT + innerH - ((s.balance - minV) / range) * innerH;
    return [x, y];
  });

  const linePath = points.map((p, i) => (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const areaPath = linePath + ` L${padL + innerW},${padT + innerH} L${padL},${padT + innerH} Z`;

  // Zero line
  const zeroY = padT + innerH - ((0 - minV) / range) * innerH;
  const showZero = minV < 0 && maxV > 0;

  // Markers at 30/60/90
  const markers = [30, 60, 90].filter(d => d < series.length).map(d => {
    const x = padL + d * xStep;
    return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + innerH}" stroke="var(--border)" stroke-width="1" stroke-dasharray="2 3"/>
            <text x="${x}" y="${hgt - 6}" text-anchor="middle" font-size="9" fill="var(--text-2)" font-weight="600">${d}d</text>`;
  }).join('');

  // Color: green if final >= start, red if final < start
  const final = series[series.length - 1].balance;
  const start = series[0].balance;
  const trendColor = final >= start ? '#22c55e' : '#ef4444';

  return `
    <div class="chart-card">
      <div class="chart-title">90-Day Projection</div>
      <div class="chart-sub">Wallet balance over time</div>
      <svg viewBox="0 0 ${w} ${hgt}" class="chart-svg" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="fcastFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${trendColor}" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="${trendColor}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path d="${areaPath}" fill="url(#fcastFill)"/>
        <path d="${linePath}" fill="none" stroke="${trendColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        ${showZero ? `<line x1="${padL}" y1="${zeroY}" x2="${padL + innerW}" y2="${zeroY}" stroke="var(--red)" stroke-width="1" stroke-dasharray="4 3" opacity="0.6"/>` : ''}
        ${markers}
        <text x="${padL - 4}" y="${padT + 10}" text-anchor="end" font-size="9" fill="var(--text-2)" font-weight="600">${fmt(maxV).replace('K','')}</text>
        <text x="${padL - 4}" y="${padT + innerH}" text-anchor="end" font-size="9" fill="var(--text-2)" font-weight="600">${fmt(minV).replace('K','')}</text>
      </svg>
    </div>`;
}

function renderInsightsView(container){
  const insights = generateInsights();
  if(insights.length === 0){
    container.innerHTML = emptyState({ icon: '💡', title: 'No insights yet', sub: 'Keep logging entries. Kwacha will find patterns in your spending.' });
    return;
  }

  const toneStyles = {
    good: { bg: 'color-mix(in srgb,var(--green) 12%,transparent)', border: 'var(--green)', text: 'var(--green)' },
    warn: { bg: 'color-mix(in srgb,var(--red) 10%,transparent)', border: 'var(--red)', text: 'var(--red)' },
    info: { bg: 'color-mix(in srgb,var(--accent) 10%,transparent)', border: 'var(--accent)', text: 'var(--accent)' }
  };

  container.innerHTML = insights.map(i => {
    const s = toneStyles[i.tone] || toneStyles.info;
    return `
      <div class="report-card" style="border-left:4px solid ${s.border};background:${s.bg};">
        <div style="display:flex;align-items:flex-start;gap:12px;">
          <div style="font-size:26px;flex-shrink:0;">${i.icon}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:14px;font-weight:700;color:${s.text};margin-bottom:4px;">${escapeHtml(i.title)}</div>
            <div style="font-size:13px;color:var(--text);line-height:1.5;">${i.body}</div>
          </div>
        </div>
      </div>`;
  }).join('');
}
/* ===== NET WORTH SCREEN ===== */
function openNetWorthScreen(){
  const s = document.getElementById('netWorthScreen');
  if(!s) return;
  document.querySelectorAll('.screen').forEach(x => x.classList.remove('active'));
  s.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  renderNetWorth();
}
function closeNetWorthScreen(){
  document.querySelectorAll('.screen').forEach(x => x.classList.remove('active'));
  document.getElementById('statsScreen').classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.screen === 'statsScreen'));
  window.scrollTo(0, 0);
}

function renderNetWorth(){
  const container = document.getElementById('netWorthContainer');
  if(!container) return;
  const nw = computeNetWorth();
  const prev = getPreviousNetWorth();
  const delta = prev !== null ? nw.net - prev : null;

  const history = state.netWorthHistory || [];
  const maxVal = Math.max(nw.net, ...history.map(h => h.net), 1);
  const minVal = Math.min(0, ...history.map(h => h.net));

  // Simple bar chart of last 12 snapshots
  let chartHtml = '';
  if(history.length >= 2){
    const recent = history.slice(-12);
    const w = 320, hgt = 120, pad = 8;
    const innerW = w - pad * 2;
    const step = innerW / recent.length;
    const barW = Math.min(18, step * 0.6);
    const range = Math.max(maxVal - minVal, 1);
    const bars = recent.map((s, i) => {
      const x = pad + i * step + (step - barW) / 2;
      const bh = Math.max(3, ((s.net - minVal) / range) * (hgt - 20));
      const y = hgt - pad - bh;
      const color = s.net >= 0 ? 'var(--accent)' : 'var(--red)';
      return `<rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="4" fill="${color}"/>`;
    }).join('');
    chartHtml = `
      <div class="chart-card">
        <div class="chart-title">Net Worth Trend</div>
        <div class="chart-sub">Last ${recent.length} snapshots</div>
        <svg viewBox="0 0 ${w} ${hgt}" class="chart-svg" preserveAspectRatio="xMidYMid meet">${bars}</svg>
      </div>`;
  }

  const deltaHtml = delta !== null
    ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,.25);display:flex;justify-content:space-between;">
        <span style="font-size:11px;opacity:.85;font-weight:600;">SINCE LAST SNAPSHOT</span>
        <span style="font-size:14px;font-weight:800;">${delta>=0?'+':''}${fmt(delta)}</span>
       </div>`
    : '';

  container.innerHTML = `
    <div class="report-card" style="background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent) 55%,#000));color:#fff;border:none;">
      <div style="font-size:11px;opacity:.85;text-transform:uppercase;font-weight:700;letter-spacing:1px;margin-bottom:6px;">Net Worth</div>
      <div style="font-size:32px;font-weight:800;letter-spacing:-1px;">${nw.net >= 0 ? '' : '-'}${fmt(Math.abs(nw.net))}</div>
      <div style="font-size:12px;opacity:.85;margin-top:4px;">Assets minus Liabilities</div>
      ${deltaHtml}
    </div>

    <div class="report-card">
      <div class="report-title"><span>📈 Assets</span></div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">💵 Cash (wallet)</span>
        <span style="font-size:13px;font-weight:700;color:var(--green);">${fmt(nw.wallet)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">🎯 Savings goals</span>
        <span style="font-size:13px;font-weight:700;color:var(--green);">${fmt(nw.savings)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">👤 Owed to me</span>
        <span style="font-size:13px;font-weight:700;color:var(--green);">${fmt(nw.owedToMe)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:12px 0 0;border-top:2px solid var(--border);margin-top:4px;">
        <span style="font-size:13px;font-weight:700;">Total assets</span>
        <span style="font-size:14px;font-weight:800;color:var(--green);">${fmt(nw.assets)}</span>
      </div>
    </div>

    <div class="report-card">
      <div class="report-title"><span>📉 Liabilities</span></div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">💸 I owe</span>
        <span style="font-size:13px;font-weight:700;color:var(--red);">${fmt(nw.iOwe)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">🧾 Unpaid bills</span>
        <span style="font-size:13px;font-weight:700;color:var(--red);">${fmt(nw.unpaidBills)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:12px 0 0;border-top:2px solid var(--border);margin-top:4px;">
        <span style="font-size:13px;font-weight:700;">Total liabilities</span>
        <span style="font-size:14px;font-weight:800;color:var(--red);">${fmt(nw.liabilities)}</span>
      </div>
    </div>

    ${chartHtml}

    <div class="report-card" style="background:var(--surface-2);border:none;">
      <div style="font-size:12px;color:var(--text-2);line-height:1.5;">
        💡 <strong style="color:var(--text);">How it's calculated:</strong> Assets = cash + savings goals + money people owe you. Liabilities = money you owe + unpaid bills. Tap the 📷 icon above to save a snapshot for trending.
      </div>
    </div>
  `;
}
/* ===== STATS ===== */
function renderStats(){
  const container=document.getElementById('statsContainer');
  const now=new Date();
  let ms, me, rangeLabel;
  if(statsRange === 'week'){
    ms = startOfWeek(now); me = endOfWeek(now);
    rangeLabel = 'This Week';
  } else if(statsRange === 'quarter'){
    ms = startOfMonth(new Date(now.getFullYear(), now.getMonth()-2, 1));
    me = endOfMonth(now);
    rangeLabel = 'Last 3 Months';
  } else if(statsRange === 'year'){
    ms = new Date(now.getFullYear(), 0, 1);
    me = endOfMonth(new Date(now.getFullYear(), 11, 1));
    rangeLabel = 'This Year';
  } else if(statsRange === 'custom' && statsCustomStart && statsCustomEnd){
    ms = startOfDay(new Date(statsCustomStart));
    me = endOfDay(new Date(statsCustomEnd));
    rangeLabel = `${ms.toLocaleDateString('en-US',{day:'2-digit',month:'short'})} – ${me.toLocaleDateString('en-US',{day:'2-digit',month:'short'})}`;
  } else {
    ms = startOfMonth(now); me = endOfMonth(now);
    rangeLabel = 'This Month';
  }
  const ws = startOfWeek(now), we = endOfWeek(now);
  const monthEntries=state.entries.filter(e=>{const d=new Date(e.date);return d>=ms&&d<=me;});
  const weekEntries=state.entries.filter(e=>{const d=new Date(e.date);return d>=ws&&d<=we;});
  const monthIncome=monthEntries.filter(e=>e.type==='income').reduce((s,e)=>s+e.amount,0);
  const monthExpense=monthEntries.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amount,0);
  const weekIncome=weekEntries.filter(e=>e.type==='income').reduce((s,e)=>s+e.amount,0);
  const weekExpense=weekEntries.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amount,0);
  const net=monthIncome-monthExpense;

  // Top category this month
  const catTotals={};
  monthEntries.filter(e=>e.type==='expense').forEach(e=>{catTotals[e.category]=(catTotals[e.category]||0)+e.amount;});
  const catArr=Object.entries(catTotals).map(([id,total])=>({cat:getCat(id),total,id})).sort((a,b)=>b.total-a.total);
  const totalCat=catArr.reduce((s,c)=>s+c.total,0);
  const topCat=catArr[0];

  // Month-over-month
const lastMs=new Date(now.getFullYear(),now.getMonth()-1,1);
const lastMe=new Date(now.getFullYear(),now.getMonth(),0,23,59,59);
const lastEntries=state.entries.filter(e=>{const d=new Date(e.date);return d>=lastMs&&d<=lastMe;});
const lastInc=lastEntries.filter(e=>e.type==='income').reduce((s,e)=>s+e.amount,0);
const lastExp=lastEntries.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amount,0);
const incChange=lastInc>0?((monthIncome-lastInc)/lastInc*100):0;
const expChange=lastExp>0?((monthExpense-lastExp)/lastExp*100):0;
const barMax = Math.max(monthIncome, monthExpense, lastInc, lastExp, 1);
const _cmpBarW = (v) => Math.max(2, (v / barMax) * 100);
const compareHtml=`
<div class="report-card">
  <div class="report-title"><span>📈 This Month vs Last Month</span></div>
  <div style="margin:14px 0;">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
      <div style="font-size:11px;color:var(--text-2);font-weight:600;width:52px;">This</div>
      <div style="flex:1;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <div style="flex:1;background:var(--surface-2);border-radius:4px;height:16px;overflow:hidden;position:relative;">
            <div style="position:absolute;left:0;top:0;bottom:0;width:${_cmpBarW(monthIncome)}%;background:linear-gradient(90deg,var(--green),color-mix(in srgb,var(--green) 60%,#fff));"></div>
          </div>
          <span style="font-size:11px;font-weight:700;color:var(--green);min-width:70px;text-align:right;">+${fmt(monthIncome)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="flex:1;background:var(--surface-2);border-radius:4px;height:16px;overflow:hidden;position:relative;">
            <div style="position:absolute;left:0;top:0;bottom:0;width:${_cmpBarW(monthExpense)}%;background:linear-gradient(90deg,var(--red),color-mix(in srgb,var(--red) 60%,#fff));"></div>
          </div>
          <span style="font-size:11px;font-weight:700;color:var(--red);min-width:70px;text-align:right;">-${fmt(monthExpense)}</span>
        </div>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:10px;">
      <div style="font-size:11px;color:var(--text-2);font-weight:600;width:52px;">Last</div>
      <div style="flex:1;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <div style="flex:1;background:var(--surface-2);border-radius:4px;height:16px;overflow:hidden;position:relative;">
            <div style="position:absolute;left:0;top:0;bottom:0;width:${_cmpBarW(lastInc)}%;background:color-mix(in srgb,var(--green) 45%,var(--surface));"></div>
          </div>
          <span style="font-size:11px;font-weight:600;color:var(--text-2);min-width:70px;text-align:right;">${fmt(lastInc)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="flex:1;background:var(--surface-2);border-radius:4px;height:16px;overflow:hidden;position:relative;">
            <div style="position:absolute;left:0;top:0;bottom:0;width:${_cmpBarW(lastExp)}%;background:color-mix(in srgb,var(--red) 45%,var(--surface));"></div>
          </div>
          <span style="font-size:11px;font-weight:600;color:var(--text-2);min-width:70px;text-align:right;">${fmt(lastExp)}</span>
        </div>
      </div>
    </div>
  </div>
  <div class="report-grid">
    <div class="report-item"><div class="report-item-label">Income change</div><div class="report-item-value ${incChange>=0?'value-green':'value-red'}">${incChange>=0?'+':''}${incChange.toFixed(0)}%</div></div>
    <div class="report-item"><div class="report-item-label">Expense change</div><div class="report-item-value ${expChange<=0?'value-green':'value-red'}">${expChange>=0?'+':''}${expChange.toFixed(0)}%</div></div>
  </div>
</div>`;

  // Report cards
  const reportHtml=`
    <div class="report-card">
      <div class="report-title">
        <span>📅 This Week</span>
        <span class="report-share" data-share="week">Share</span>
      </div>
      <div class="report-grid">
        <div class="report-item"><div class="report-item-label">Income</div><div class="report-item-value value-green">${fmt(weekIncome)}</div></div>
        <div class="report-item"><div class="report-item-label">Expense</div><div class="report-item-value value-red">${fmt(weekExpense)}</div></div>
        <div class="report-item"><div class="report-item-label">Net</div><div class="report-item-value ${weekIncome-weekExpense>=0?'value-green':'value-red'}">${weekIncome-weekExpense>=0?'+':''}${fmt(weekIncome-weekExpense)}</div></div>
        <div class="report-item"><div class="report-item-label">Entries</div><div class="report-item-value">${weekEntries.length}</div></div>
      </div>
    </div>
    <div class="report-card">
      <div class="report-title">
        <span>📊 This Month</span>
        <span class="report-share" data-share="month">Share</span>
      </div>
      <div class="report-grid">
        <div class="report-item"><div class="report-item-label">Income</div><div class="report-item-value value-green">${fmt(monthIncome)}</div></div>
        <div class="report-item"><div class="report-item-label">Expense</div><div class="report-item-value value-red">${fmt(monthExpense)}</div></div>
        <div class="report-item"><div class="report-item-label">Net</div><div class="report-item-value ${net>=0?'value-green':'value-red'}">${net>=0?'+':''}${fmt(net)}</div></div>
        <div class="report-item"><div class="report-item-label">Top spend</div><div class="report-item-value">${topCat?topCat.cat.emoji+' '+topCat.cat.name:'—'}</div></div>
      </div>
    </div>`;

  // Budgets progress
  let budgetHtml='';
  const budgetKeys = Object.keys(state.settings.budgets || {});
  if(budgetKeys.length > 0){
    budgetHtml=`<div class="chart-card">
      <div class="chart-title">Budget Progress</div>
      <div class="chart-sub">This month vs your limits (incl. rollover)</div>
${budgetKeys.map(k=>{
  const cat = getCat(k);
  const spent = catTotals[k] || 0;
  const base = getBaseBudget(k);
  const roll = getRolloverAmount(k);
  const limit = getEffectiveBudget(k);
  const pct = limit > 0 ? Math.min(100, spent/limit*100) : 0;
  const over = spent > limit;
const warn=pct>=(state.settings.budgetWarnThreshold||80)&&!over;
  const fillColor = over ? 'var(--red)' : warn ? 'var(--amber)' : 'var(--green)';
  const remaining = Math.max(limit - spent, 0);
  const rollBadge = roll > 0 ? `<span style="font-size:10px;background:color-mix(in srgb,var(--accent) 20%,transparent);color:var(--accent);padding:2px 6px;border-radius:6px;margin-left:6px;font-weight:700;">+${fmt(roll)} rolled</span>` : '';
  return `<div class="budget-item">
    <div class="budget-item-top">
      <div class="budget-name">${cat.emoji} ${cat.name}${rollBadge}</div>
      <div class="budget-amounts">${pct.toFixed(0)}% used</div>
    </div>
    <div class="budget-bar"><div class="budget-fill" style="width:${pct}%;background:${fillColor};"></div></div>
    <div style="display:flex;justify-content:space-between;font-size:11px;margin-top:5px;color:var(--text-2);">
      <span>${fmt(spent)} of ${fmt(limit)}${roll>0?` <span style="color:var(--text-2);">(base ${fmt(base)})</span>`:''}</span>
      <span style="color:${over?'var(--red)':'var(--text-2)'};font-weight:${over?'600':'400'};">${over?'Over by '+fmt(spent-limit):fmt(remaining)+' left'}</span>
    </div>
  </div>`;
}).join('')}
    </div>`;
    }

  // Last 7 days
  const last7=[];
  for(let i=6;i>=0;i--){
    const d=startOfDay(new Date(now.getTime()-i*86400000));
    const dEnd=endOfDay(d);
    const total=state.entries.filter(e=>e.type==='expense'&&new Date(e.date)>=d&&new Date(e.date)<=dEnd).reduce((s,e)=>s+e.amount,0);
    last7.push({date:d,total});
  }
  const maxBar=Math.max(...last7.map(d=>d.total),1);
  const barW=320,barH=140,padL=8,padR=8,padT=20,padB=26;
  const innerW=barW-padL-padR,innerH=barH-padT-padB;
  const step=innerW/last7.length;
  const barWidth=Math.min(28,step*0.55);
  const barSvg=`<svg class="chart-svg" viewBox="0 0 ${barW} ${barH}" preserveAspectRatio="xMidYMid meet">
    ${last7.map((d,i)=>{
      const h=(d.total/maxBar)*innerH;
      const x=padL+i*step+(step-barWidth)/2;
      const y=padT+innerH-h;
      const isToday=isSameDay(d.date,now);
      return `<rect x="${x}" y="${y}" width="${barWidth}" height="${Math.max(h,2)}" rx="6" fill="${isToday?'var(--accent)':'color-mix(in srgb,var(--accent) 55%,transparent)'}"/>
        <text x="${x+barWidth/2}" y="${barH-8}" text-anchor="middle" class="bar-label">${fmtDayShort(d.date).charAt(0)}</text>
        ${d.total>0?`<text x="${x+barWidth/2}" y="${y-4}" text-anchor="middle" class="bar-value">${Math.round(d.total)}</text>`:''}`;
    }).join('')}
  </svg>`;

  // Donut
  let donutSvg='',legendHtml='';
  if(totalCat>0){
    const size=140,r=58,cx=size/2,cy=size/2,stroke=18;
    const circ=2*Math.PI*r;
    let offset=0;
    const segs=catArr.map(c=>{
      const pct=c.total/totalCat;
      const dash=pct*circ;
      const s=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c.cat.color}" stroke-width="${stroke}" stroke-dasharray="${dash} ${circ-dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"/>`;
      offset+=dash;return s;
    }).join('');
    donutSvg=`<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="flex-shrink:0;">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border)" stroke-width="${stroke}"/>
      ${segs}
      <text x="${cx}" y="${cy-4}" text-anchor="middle" font-size="11" fill="var(--text-2)" font-weight="600">Total</text>
      <text x="${cx}" y="${cy+14}" text-anchor="middle" font-size="15" fill="var(--text)" font-weight="700">${fmt(totalCat)}</text>
    </svg>`;
    legendHtml=catArr.slice(0,6).map(c=>`<div class="legend-item"><div class="legend-dot" style="background:${c.cat.color};"></div><div class="legend-name">${c.cat.name}</div><div class="legend-pct">${Math.round(c.total/totalCat*100)}%</div></div>`).join('');
  }

  // 6-month trend
  const months=[];
  for(let i=5;i>=0;i--){
    const d=new Date(now.getFullYear(),now.getMonth()-i,1);
    const s=startOfMonth(d),e=endOfMonth(d);
    const inc=state.entries.filter(x=>x.type==='income'&&new Date(x.date)>=s&&new Date(x.date)<=e).reduce((a,x)=>a+x.amount,0);
    const exp=state.entries.filter(x=>x.type==='expense'&&new Date(x.date)>=s&&new Date(x.date)<=e).reduce((a,x)=>a+x.amount,0);
    months.push({date:d,inc,exp});
  }
  const maxLine=Math.max(...months.flatMap(m=>[m.inc,m.exp]),1);
  const lw=320,lh=160,lPadL=10,lPadR=10,lPadT=15,lPadB=26;
  const lInnerW=lw-lPadL-lPadR,lInnerH=lh-lPadT-lPadB;
  const xStep=lInnerW/(months.length-1||1);
  const incPts=months.map((m,i)=>[lPadL+i*xStep,lPadT+lInnerH-(m.inc/maxLine)*lInnerH]);
  const expPts=months.map((m,i)=>[lPadL+i*xStep,lPadT+lInnerH-(m.exp/maxLine)*lInnerH]);
  function pathFrom(p){return p.map((pt,i)=>(i===0?'M':'L')+pt[0].toFixed(1)+','+pt[1].toFixed(1)).join(' ');}
  const lineSvg=`<svg class="chart-svg" viewBox="0 0 ${lw} ${lh}" preserveAspectRatio="xMidYMid meet">
    ${[0,.5,1].map(f=>`<line x1="${lPadL}" y1="${lPadT+lInnerH*f}" x2="${lw-lPadR}" y2="${lPadT+lInnerH*f}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3 3"/>`).join('')}
    <path d="${pathFrom(incPts)}" fill="none" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${pathFrom(expPts)}" fill="none" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${incPts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#22c55e"/>`).join('')}
    ${expPts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#ef4444"/>`).join('')}
    ${months.map((m,i)=>`<text x="${lPadL+i*xStep}" y="${lh-8}" text-anchor="middle" class="bar-label">${m.date.toLocaleDateString('en-US',{month:'short'}).charAt(0)}</text>`).join('')}
  </svg>`;

// ===== Financial Health Indicators (objective measurements) =====
const cashFlow = monthIncome - monthExpense;
const netCashFlowRate = monthIncome > 0 ? (cashFlow / monthIncome) * 100 : 0;

// Structured debt payments — uses purpose tag, not text search
const monthStart = startOfMonth(now), monthEnd = endOfMonth(now);
const debtPaymentsMonth = (state.transactions || [])
  .filter(t => {
    const d = new Date(t.date);
    return d >= monthStart && d <= monthEnd && t.purpose === 'debt_payment';
  })
  .reduce((s, t) => s + Math.abs(t.amount), 0);
const debtRatio = monthIncome > 0 ? (debtPaymentsMonth / monthIncome) * 100 : 0;

// Recorded savings contributions — actual goal deposits this month
const savingsMonth = (state.savingsContributions || [])
  .filter(c => { const d = new Date(c.date); return d >= monthStart && d <= monthEnd; })
  .reduce((s, c) => s + c.amount, 0);

// Recorded cash coverage — wallet / average monthly expense over last 3 months
const totalRecordedCash = state.settings.walletBalance;
let last3Expense = 0;
for(let i = 1; i <= 3; i++){
  const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
  const mStart = new Date(d.getFullYear(), d.getMonth(), 1);
  const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);
  last3Expense += state.entries
    .filter(e => {
      const ed = new Date(e.date);
      return e.type === 'expense' && ed >= mStart && ed <= mEnd;
    })
    .reduce((s, e) => s + e.amount, 0);
}
const avgMonthlyExpense = last3Expense / 3;
const cashCoverageMonths = avgMonthlyExpense > 0 ? (totalRecordedCash / avgMonthlyExpense) : 0;

const cashFlowColor = netCashFlowRate >= 20 ? 'var(--green)' : netCashFlowRate >= 5 ? 'var(--amber)' : 'var(--red)';
const debtColor = debtRatio <= 15 ? 'var(--green)' : debtRatio <= 35 ? 'var(--amber)' : 'var(--red)';
const savingsColor = savingsMonth >= (monthIncome * 0.1) ? 'var(--green)' : savingsMonth > 0 ? 'var(--amber)' : 'var(--text-2)';
const coverageColor = cashCoverageMonths >= 3 ? 'var(--green)' : cashCoverageMonths >= 1 ? 'var(--amber)' : 'var(--red)';

const financialHealthHtml = `
  <div class="chart-card" style="margin-bottom:0;">
    <div class="chart-title">Financial Measurements</div>
    <div class="chart-sub">Objective indicators from recorded data only</div>

    <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 0;border-bottom:1px solid var(--border);">
      <div>
        <div style="font-size:14px;font-weight:600;">Net cash-flow rate</div>
        <div style="font-size:11px;color:var(--text-2);margin-top:2px;">(Income − Expenses) ÷ Income</div>
      </div>
      <div style="font-size:18px;font-weight:800;color:${cashFlowColor};">
        ${monthIncome > 0 ? netCashFlowRate.toFixed(0) + '%' : '—'}
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 0;border-bottom:1px solid var(--border);">
      <div>
        <div style="font-size:14px;font-weight:600;">Recorded savings contributions</div>
        <div style="font-size:11px;color:var(--text-2);margin-top:2px;">Actual deposits to savings goals this month</div>
      </div>
      <div style="font-size:18px;font-weight:800;color:${savingsColor};">
        ${savingsMonth > 0 ? fmt(savingsMonth) : '—'}
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 0;border-bottom:1px solid var(--border);">
      <div>
        <div style="font-size:14px;font-weight:600;">Debt-payment ratio</div>
        <div style="font-size:11px;color:var(--text-2);margin-top:2px;">Structured debt payments ÷ income</div>
      </div>
      <div style="font-size:18px;font-weight:800;color:${debtColor};">
        ${monthIncome > 0 ? debtRatio.toFixed(0) + '%' : '—'}
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 0;">
      <div>
        <div style="font-size:14px;font-weight:600;">Recorded cash coverage</div>
        <div style="font-size:11px;color:var(--text-2);margin-top:2px;">Wallet ÷ avg monthly expense (last 3 mo)</div>
      </div>
      <div style="font-size:18px;font-weight:800;color:${coverageColor};">
        ${avgMonthlyExpense > 0 ? cashCoverageMonths.toFixed(1) + ' mo' : '—'}
      </div>
    </div>
  </div>`;

  container.innerHTML=`
  <div class="chips-scroll" id="statsRangeChips" style="padding:0 0 12px;margin-bottom:4px;">
    <button class="chip ${statsRange === 'week' ? 'active' : ''}" data-srange="week">This Week</button>
    <button class="chip ${statsRange === 'month' ? 'active' : ''}" data-srange="month">This Month</button>
    <button class="chip ${statsRange === 'quarter' ? 'active' : ''}" data-srange="quarter">3 Months</button>
    <button class="chip ${statsRange === 'year' ? 'active' : ''}" data-srange="year">This Year</button>
    <button class="chip ${statsRange === 'custom' ? 'active' : ''}" data-srange="custom">Custom…</button>
  </div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px;">
  <button class="btn btn-secondary" id="openForecastBtn" style="font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px;padding:12px 8px;">
    📈 Forecast
  </button>
  <button class="btn btn-secondary" id="openNetWorthBtn" style="font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px;padding:12px 8px;">
    💎 Net Worth
  </button>
  <button class="btn btn-secondary" id="openWhatIfBtn" style="font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px;padding:12px 8px;">
    🔮 What-If
  </button>
  <button class="btn btn-secondary" id="openTimelineBtn" style="font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px;padding:12px 8px;">
    📅 Money Flow
  </button>
</div>
<div class="stat-hero">
  <div class="stat-hero-label">Net · ${rangeLabel}</div>
  <div class="stat-hero-value">${net>=0?'+':''}${fmt(net)}</div>
  <div class="stat-hero-sub">${ms.toLocaleDateString('en-US',{day:'2-digit',month:'short'})} – ${me.toLocaleDateString('en-US',{day:'2-digit',month:'short',year:'numeric'})}</div>
</div>
   ${reportHtml}
${compareHtml}
${budgetHtml}
    <div class="chart-card">
      <div class="chart-title">Last 7 days</div>
      <div class="chart-sub">Daily expenses</div>
      ${barSvg}
    </div>
    <div class="chart-card">
      <div class="chart-title">Spending by category</div>
      <div class="chart-sub">${now.toLocaleDateString('en-US',{month:'long'})} breakdown</div>
      ${totalCat>0?`<div class="donut-container">${donutSvg}<div class="donut-legend">${legendHtml}</div></div>`:'<div style="text-align:center;padding:24px;color:var(--text-2);font-size:13px;">No expenses this month</div>'}
    </div>
    <div class="chart-card">
  <div class="chart-title">6-month trend</div>
  <div class="chart-sub">Income vs Expense</div>
  ${lineSvg}
  <div class="line-legend">
    <span><i style="background:#22c55e;"></i> Income</span>
    <span><i style="background:#ef4444;"></i> Expense</span>
  </div>
</div>
${financialHealthHtml}`;
  
// Wire range chips
const rangeChips = document.getElementById('statsRangeChips');
if(rangeChips){
  rangeChips.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip'); if(!chip) return;
    const val = chip.dataset.srange;
    if(val === 'custom'){
      if(!chip._v){
        const t=new Date().toISOString().slice(0,10);
        formSheet('Custom date range',[{id:'s',label:'Start date',type:'date',value:statsCustomStart||t},{id:'e',label:'End date',type:'date',value:statsCustomEnd||t}],o=>{
          if(o.s>o.e){toast('Start date must be before end date');return false;}
          chip._v=o;chip.click();
        });
        return;
      }
      const s=chip._v.s, e2=chip._v.e; delete chip._v;
      if(isNaN(new Date(s).getTime()) || isNaN(new Date(e2).getTime())){
        toast('Invalid date format');
        return;
      }
      statsCustomStart = s;
      statsCustomEnd = e2;
    }
    statsRange = val;
    renderStats();
  });
}

  // Wire up Phase 4B buttons
const whatIfBtn = document.getElementById('openWhatIfBtn');
if(whatIfBtn) whatIfBtn.addEventListener('click', openWhatIfScreen);

const timelineBtn = document.getElementById('openTimelineBtn');
if(timelineBtn) timelineBtn.addEventListener('click', openTimelineScreen);

const netWorthBtn = document.getElementById('openNetWorthBtn');
if(netWorthBtn) netWorthBtn.addEventListener('click', openNetWorthScreen);

const forecastBtn = document.getElementById('openForecastBtn');
if(forecastBtn) forecastBtn.addEventListener('click', openForecastScreen);
  // Share handlers
  container.querySelectorAll('[data-share]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const kind=btn.dataset.share;
      const inc=kind==='week'?weekIncome:monthIncome;
      const exp=kind==='week'?weekExpense:monthExpense;
      const label=kind==='week'?'This Week':'This Month';
      const range=kind==='week'?`${fmtDate(ws.toISOString())} - ${fmtDate(we.toISOString())}`:now.toLocaleDateString('en-US',{month:'long',year:'numeric'});
      const text=`📊 Kwacha ${label} Report\n${range}\n\n💰 Income: ${fmt(inc)}\n💸 Expense: ${fmt(exp)}\n📈 Net: ${inc-exp>=0?'+':''}${fmt(inc-exp)}\n\nWallet: ${fmt(state.settings.walletBalance)}`;
      if(navigator.share){navigator.share({title:'Kwacha Report',text}).catch(()=>{});}
      else{navigator.clipboard.writeText(text).then(()=>toast('Report copied to clipboard'));}
    });
  });
}

/* ===== SETTINGS ===== */
function updateNameSub(){
  const el = document.getElementById('nameSub');
  if(!el) return;
  const n = (state.settings.userName || '').trim();
  el.textContent = n ? n : 'Not set';
}
document.getElementById('editNameBtn').addEventListener('click', () => {
  const current = state.settings.userName || '';
  const btn = document.getElementById('editNameBtn');
  const v = btn._v;
  if(v === undefined){ formSheet('Your name',[{id:'n',label:'What should we call you?',value:current,optional:true}],o=>{btn._v=o.n;btn.click();}); return; }
  delete btn._v;
  state.settings.userName = v.trim();
  saveState();
  updateNameSub();
  renderGreeting();
  toast('Name updated');
});
updateNameSub();

  
document.getElementById('themeSelect').addEventListener('change',(e)=>{
  state.settings.theme=e.target.value;saveState();applyTheme();
  if(document.getElementById('statsScreen').classList.contains('active'))renderStats();
});
document.getElementById('colorSwatches').addEventListener('click',(e)=>{
  const s=e.target.closest('.swatch');if(!s)return;
  state.settings.accent=s.dataset.color;saveState();applyTheme();
  if(document.getElementById('statsScreen').classList.contains('active'))renderStats();
});
function generateRecoveryCode(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I,O,0,1
  const segs=[];
  for(let s=0;s<3;s++){
    let seg='';
    for(let i=0;i<4;i++) seg+=chars[Math.floor(Math.random()*chars.length)];
    segs.push(seg);
  }
  return segs.join('-');
}
function normalizeRecovery(s){
  return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
}

document.getElementById('setPinBtn').addEventListener('click',()=>{
  const had=!!storedPin;
  const fields=[{id:'np',label:had?'New PIN (leave both empty to remove)':'New 4-digit PIN',type:'password',optional:had},{id:'again',label:'Type the new PIN again',type:'password',optional:had}];
  if(had) fields.unshift({id:'cur',label:'Current PIN',type:'password'});
  formSheet(had?'Change PIN':'Set PIN',fields,o=>{
    if(had&&!pinMatches(o.cur,storedPin)){toast('Wrong current PIN');return false;}
    if(o.np!==o.again){toast('The new PINs do not match');return false;}
    if(o.np===''){
      if(!confirm('Remove your PIN?')) return false;
      storedPin=null;localStorage.removeItem(PIN_KEY);
      storedRecoveryHash=null;localStorage.removeItem(RECOVERY_KEY);
      toast('PIN removed');
    }else{
      if(!/^\d{4}$/.test(o.np)){toast('PIN must be 4 digits');return false;}
      storedPin=makePinHash(o.np);localStorage.setItem(PIN_KEY,storedPin);
      const recovery=generateRecoveryCode();
      storedRecoveryHash=makePinHash(normalizeRecovery(recovery));
      localStorage.setItem(RECOVERY_KEY,storedRecoveryHash);
      setTimeout(()=>showRecoveryCodeModal(recovery),0);
    }
    document.getElementById('pinStatus').textContent=storedPin?'PIN is set':'No PIN set';
  });
});

function showRecoveryCodeModal(code){
  const sheet=document.createElement('div');
  sheet.className='overlay';
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">🔐 Save Your Recovery Code</div>
      <div class="sheet-info" style="text-align:left;line-height:1.5;">
        If you forget your PIN, this is the <strong>only</strong> way to unlock the app without losing your data. Write it down. Store it somewhere safe.
      </div>
      <div style="margin:20px 0;padding:20px;background:var(--surface-2);border-radius:14px;text-align:center;">
        <div style="font-size:11px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:1px;margin-bottom:8px;">Recovery Code</div>
        <div style="font-size:22px;font-weight:800;letter-spacing:2px;font-family:monospace;">${code}</div>
      </div>
      <button class="btn btn-secondary" id="copyRecoveryBtn" style="margin-bottom:10px;">📋 Copy Code</button>
      <label style="display:flex;align-items:flex-start;gap:10px;padding:12px;background:var(--surface-2);border-radius:12px;cursor:pointer;font-size:13px;margin-bottom:12px;">
        <input type="checkbox" id="recoveryAck" style="width:auto;margin-top:2px;">
        <span>I've saved this code. I understand I cannot recover my data without it if I forget my PIN.</span>
      </label>
      <button class="btn btn-primary" id="recoveryDone" disabled style="opacity:.5;">Done</button>
    </div>`;
  document.body.appendChild(sheet);
  const ack=sheet.querySelector('#recoveryAck');
  const done=sheet.querySelector('#recoveryDone');
  ack.addEventListener('change',()=>{
    done.disabled=!ack.checked;
    done.style.opacity=ack.checked?'1':'.5';
  });
  sheet.querySelector('#copyRecoveryBtn').addEventListener('click',()=>{
    navigator.clipboard.writeText(code).then(()=>toast('Copied')).catch(()=>toast('Copy failed'));
  });
  done.addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
}
function updateBioSub(){
  const el = document.getElementById('bioSub');
  const btn = document.getElementById('bioToggleBtn');
  if(!el||!btn)return;
  const on = state.settings.biometricEnabled === true;
  el.textContent = on ? 'On' : 'Off';
  btn.textContent = on ? 'Disable' : 'Enable';
}
document.getElementById('bioToggleBtn').addEventListener('click', () => {
  if(!storedPin){ toast('Set a PIN first'); return; }
  state.settings.biometricEnabled = !state.settings.biometricEnabled;
  saveState();
  updateBioSub();
  toast(state.settings.biometricEnabled ? 'Biometric enabled' : 'Biometric disabled');
});
updateBioSub();

function updateNotifSub(){
  const el = document.getElementById('notifSub');
  const btn = document.getElementById('notifPermBtn');
  if(!el||!btn)return;
  const cap = window.Capacitor;
  const LN = cap && cap.Plugins && cap.Plugins.LocalNotifications;
  if(!LN){
    el.textContent = 'Not supported';
    btn.disabled = true;
    return;
  }
  // Query current permission
  (async () => {
    try{
      const res = await LN.checkPermissions();
      const display = res.display || 'prompt';
      el.textContent = display;
      btn.textContent = display === 'granted' ? 'Granted' : 'Allow';
    }catch(_){
      el.textContent = 'Unknown';
    }
  })();
}
document.getElementById('notifPermBtn').addEventListener('click', async () => {
  const cap = window.Capacitor;
  const LN = cap && cap.Plugins && cap.Plugins.LocalNotifications;
  if(!LN){ toast('Notifications not available'); return; }
  try{
    const res = await LN.requestPermissions();
    updateNotifSub();
    toast(res.display === 'granted' ? 'Notifications enabled' : 'Permission denied');
  }catch(err){
    toast('Could not request permission');
  }
});
updateNotifSub();
  document.getElementById('forgotPinBtn').addEventListener('click',()=>{
  if(!storedPin){ toast('No PIN is set'); return; }
  if(!storedRecoveryHash){
    if(confirm('This PIN was set without a recovery code. To regain access you must reset the app, which deletes ALL data.\n\nReset now?')){
      if(confirm('Really sure? This cannot be undone.')){
        localStorage.clear();
        location.reload();
      }
    }
    return;
  }
  openForgotPinSheet();
});
  function updateRecoverySub(){
  const el=document.getElementById('recoverySub');
  if(!el) return;
  if(!storedPin){ el.textContent='Set a PIN first'; return; }
  el.textContent = storedRecoveryHash ? 'Saved · tap Regenerate to replace' : 'Not set';
}
document.getElementById('regenRecoveryBtn').addEventListener('click',()=>{
  if(!storedPin){ toast('Set a PIN first'); return; }
  requirePin('Regenerating will invalidate your old recovery code.', () => {
    const recovery=generateRecoveryCode();
    storedRecoveryHash=makePinHash(normalizeRecovery(recovery));
    localStorage.setItem(RECOVERY_KEY,storedRecoveryHash);
    updateRecoverySub();
    showRecoveryCodeModal(recovery);
  });
});

function openForgotPinSheet(){
  const sheet=document.createElement('div');
  sheet.className='overlay';
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">🔓 Enter Recovery Code</div>
      <div class="sheet-info" style="text-align:left;line-height:1.5;">
        Enter the recovery code you saved when you set your PIN. It looks like <strong>ABCD-EFGH-IJKL</strong>. Dashes and case don't matter.
      </div>
      <div class="form-group">
        <input type="text" id="recoveryInput" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" style="text-align:center;font-size:18px;letter-spacing:3px;font-family:monospace;text-transform:uppercase;">
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="recoveryCancel">Cancel</button>
        <button class="btn btn-primary" id="recoverySubmit">Verify</button>
      </div>
      <div style="text-align:center;margin-top:14px;">
        <button id="recoveryResetInstead" style="color:var(--red);font-size:12px;font-weight:600;background:none;border:none;padding:6px;">I don't have it — reset app (loses all data)</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const input=sheet.querySelector('#recoveryInput');
  setTimeout(()=>input.focus(),150);

  sheet.querySelector('#recoveryCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});

  sheet.querySelector('#recoveryResetInstead').addEventListener('click',()=>{
    sheet.remove();
    if(confirm('This will DELETE ALL DATA and reset the app. Continue?')){
      if(confirm('Really sure? This cannot be undone.')){
        localStorage.clear();
        location.reload();
      }
    }
  });

  function verify(){
    const raw=input.value.trim();
    if(!raw){ toast('Enter the recovery code'); return; }
    if(pinMatches(normalizeRecovery(raw),storedRecoveryHash)){
      sheet.remove();
      promptForNewPin();
    } else {
      toast('Invalid recovery code');
      input.value='';
      input.focus();
    }
  }
  sheet.querySelector('#recoverySubmit').addEventListener('click',verify);
  input.addEventListener('keydown',(e)=>{ if(e.key==='Enter') verify(); });
}

function promptForNewPin(){
  const sheet=document.createElement('div');
  sheet.className='overlay';
  sheet.innerHTML=`
    <div class="sheet">
      <div class="sheet-handle"></div>
      <div class="sheet-title">Set New PIN</div>
      <div class="sheet-info">Choose a new 4-digit PIN. Your old recovery code will be invalidated and a new one will be issued.</div>
      <div class="form-group">
        <input type="password" id="newPin1" inputmode="numeric" maxlength="4" placeholder="New PIN" style="text-align:center;font-size:24px;letter-spacing:14px;padding-left:26px;">
      </div>
      <div class="form-group">
        <input type="password" id="newPin2" inputmode="numeric" maxlength="4" placeholder="Confirm PIN" style="text-align:center;font-size:24px;letter-spacing:14px;padding-left:26px;">
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="newPinCancel">Cancel</button>
        <button class="btn btn-primary" id="newPinSave">Save</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const p1=sheet.querySelector('#newPin1');
  const p2=sheet.querySelector('#newPin2');
  setTimeout(()=>p1.focus(),150);
  sheet.querySelector('#newPinCancel').addEventListener('click',()=>sheet.remove());
  sheet.addEventListener('click',(e)=>{if(e.target===sheet)sheet.remove();});
  sheet.querySelector('#newPinSave').addEventListener('click',()=>{
    const a=p1.value.trim();
    const b=p2.value.trim();
    if(!/^\d{4}$/.test(a)){ toast('PIN must be 4 digits'); return; }
    if(a!==b){ toast('PINs do not match'); p2.value=''; p2.focus(); return; }
    storedPin=makePinHash(a);
    localStorage.setItem(PIN_KEY,storedPin);
    pinAttempts=0; pinLockoutUntil=0;
    localStorage.removeItem('pin_attempts');
    localStorage.removeItem('pin_lockout_until');
    const recovery=generateRecoveryCode();
    storedRecoveryHash=makePinHash(normalizeRecovery(recovery));
    localStorage.setItem(RECOVERY_KEY,storedRecoveryHash);
    sheet.remove();
    showRecoveryCodeModal(recovery);
    toast('New PIN set');
    // Unlock the app
    document.getElementById('lockScreen').classList.add('hidden');
    document.getElementById('homeScreen').classList.add('active');
    renderAll();
  });
}
document.getElementById('lockNowBtn').addEventListener('click',()=>{
  if(!storedPin){toast('Set a PIN first');return;}
  pinBuffer='';updatePinDots();
  document.getElementById('lockScreen').classList.remove('hidden');
  document.getElementById('homeScreen').classList.remove('active');
});
const ewb = document.getElementById('editWalletBtn');
if(ewb) ewb.addEventListener('click',editWallet);
const wt = document.getElementById('walletTap');
if(wt) wt.addEventListener('click',editWallet);
function editWallet(){
  if(state.settings.walletInitialized){
    toast('🔒 Wallet is locked to entries. Add income/expense to change it.');
    return;
  }
  const v = editWallet._v;
  if(v === undefined){ formSheet('Starting cash (can only be set once)',[{id:'n',label:'Cash you have now',num:true,value:state.settings.walletBalance||''}],o=>{editWallet._v=o.n;editWallet();}); return; }
  delete editWallet._v;
  const n = parseFloat(v);
  if(isNaN(n)){ toast('Invalid number'); return; }
  if(n < 0){ toast('Wallet cannot be negative'); return; }
  if(!confirm(`Set starting cash to ${fmt(n)}?\n\nAfter this, the wallet will only change when you record income, expenses, bills, or goals.`)) return;
state.settings.walletBalance = n;
state.settings.walletStartBalance = n;
state.settings.walletInitialized = true;
state.walletLedger = [];
saveState();
  renderAll();
  toast(`Starting cash set: ${fmt(n)}`);
  }
  const addCatBtn = document.getElementById('addCatBtn');
if(addCatBtn) addCatBtn.addEventListener('click',()=>openAddCustomCatSheet('expense',()=>renderCustomCatsList()));
function csvEsc(v){
  const s = String(v == null ? '' : v);
  if(s.includes(',') || s.includes('"') || s.includes('\n')) return '"' + s.replace(/"/g,'""') + '"';
  return s;
}
function buildCSV(){
  const lines = [];
  lines.push('SECTION: ENTRIES');
  lines.push('id,date,type,category,amount,note,hasReceipt');
  (state.entries||[]).forEach(e => {
    const cat = getCat(e.category);
    lines.push([e.id, e.date, e.type, cat.name, e.amount, csvEsc(e.note||''), e.receipt?'yes':'no'].join(','));
  });
  lines.push('');
  lines.push('SECTION: PEOPLE');
  lines.push('id,name,mode,balance,status,dueDate,phone,email,notes');
  (state.people||[]).forEach(p => {
    lines.push([p.id, csvEsc(p.name), p.mode, p.balance, p.status, p.dueDate||'', csvEsc(p.phone||''), csvEsc(p.email||''), csvEsc(p.notes||'')].join(','));
  });
  lines.push('');
  lines.push('SECTION: GOALS');
  lines.push('id,name,target,current,completed,dueDate,createdAt');
  (state.goals||[]).forEach(g => {
    lines.push([g.id, csvEsc(g.name), g.target, g.current, g.completed?'yes':'no', g.dueDate||'', g.createdAt||''].join(','));
  });
  lines.push('');
  lines.push('SECTION: BILLS');
  lines.push('id,name,amount,category,dueDate,paid,paidDate,recurring,frequency');
  (state.bills||[]).forEach(b => {
    const cat = getCat(b.category||'other_e');
    lines.push([b.id, csvEsc(b.name), b.amount, cat.name, b.dueDate, b.paid?'yes':'no', b.paidDate||'', b.recurring?'yes':'no', b.frequency||''].join(','));
  });
  return lines.join('\n');
}
const csvBtn = document.getElementById('csvExportBtn');
if(csvBtn) csvBtn.addEventListener('click', async () => {
  const csv = buildCSV();
  const filename = `kwacha_export_${Date.now()}.csv`;
  const cap = window.Capacitor;
  const FS = cap && cap.Plugins && cap.Plugins.Filesystem;
  if(FS){
    try{
      await FS.writeFile({ path: filename, data: csv, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
      toast(`Saved · Documents/${filename}`);
      return;
    }catch(err){ console.log('CSV FS export failed', err); }
  }
  try{
    const blob = new Blob([csv], {type: 'text/csv'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(()=>{ document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
    toast('CSV downloaded');
  }catch(err){ toast('Export failed'); }
});
document.getElementById('exportBtn').addEventListener('click', async () => {
  let data;
  try{ data = await packBackup(JSON.stringify(state)); }
  catch(e){ console.error(e); toast('Could not protect the backup. Nothing was saved.'); return; }
  const filename = `kwacha_backup_${Date.now()}.json`;

  const cap = window.Capacitor;
  const FS = cap && cap.Plugins && cap.Plugins.Filesystem;

  if(FS){
    try{
      await FS.writeFile({
        path: filename,
        data: data,
        directory: 'DOCUMENTS',
        encoding: 'utf8',
        recursive: true
      });
      localStorage.setItem('kwacha_last_backup',Date.now());renderWhereCard();
      toast(`Saved · Documents/${filename}`);

      // Offer share so you can move it anywhere
      try{
        const Share = cap.Plugins.Share;
        if(Share){
          const uri = await FS.getUri({ path: filename, directory: 'DOCUMENTS' });
          await Share.share({
            title: 'Kwacha backup',
            url: uri.uri,
            dialogTitle: 'Share or save backup'
          });
        }
      }catch(_){}
      return;
    }catch(err){
      console.log('FS export failed', err);
    }
  }

  // Browser fallback
  try{
    const blob = new Blob([data], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(()=>{ document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
    localStorage.setItem('kwacha_last_backup',Date.now());renderWhereCard();
    toast('Backup downloaded');
  }catch(err){
    toast('Export failed: ' + (err.message || 'unknown'));
  }
});
document.getElementById('importFile').addEventListener('change',(e)=>{
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const text = ev.target.result;
    let data = null;

    // Try reading as raw JSON first (new format)
    try{
      data = JSON.parse(text);
    }catch(_){
      // Fallback: try base64-decoded JSON (old format)
      try{
        data = JSON.parse(base64ToUtf8(text));
      }catch(_){}
    }

    if(data && data.kwachaEncrypted){
      e.target.value = '';
      formSheet('Protected backup',[{id:'pw',label:'Backup password',type:'secret'}],o=>{
        openBackup(data,o.pw).then(txt=>reader.onload({target:{result:txt}}))
          .catch(()=>alert('Wrong password or damaged file. Your records are unchanged.'));
      });
      return;
    }
    const problem = data ? checkBackup(data) : 'Not a Kwacha backup.';
    if(problem){
      alert('Restore cancelled. Your records are unchanged.\n\n' + problem);
      e.target.value = '';
      return;
    }
    if(data.agents && !data.people){ data.people = data.agents; delete data.agents; }

    const summary = (data.people||[]).length + ' people, ' + (data.entries||[]).length + ' entries, ' +
      (data.goals||[]).length + ' goals, ' + (data.bills||[]).length + ' bills';
    if(!confirm('This backup has ' + summary + '.\n\nReplace your current records with it?')){
      e.target.value = '';
      return;
    }
    if(!makeSafetyCopy()){
      alert('Could not make a safety copy, so nothing was changed. Free some storage and try again.');
      e.target.value = '';
      return;
    }
    try{
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      loadFailed = true; // stop old in-memory data overwriting the restore
      location.reload();
    }catch(err){
      console.error(err);
      alert('Restore failed. Your records are unchanged.');
    }
    e.target.value = '';
  };
  reader.onerror = () => { toast('Could not read file'); e.target.value = ''; };
  reader.readAsText(file);
});
document.getElementById('resetBtn').addEventListener('click',()=>{
  if(!confirm('Delete ALL data? This cannot be undone.'))return;
  if(!confirm('Really sure? Last warning.'))return;
  requirePin('Confirm hard reset — this wipes all people, transactions, goals, bills, and budgets.', () => {
    if(!makeSafetyCopy()){ alert('Could not make a safety copy, so nothing was deleted.'); return; }
    loadFailed=false;
state={settings:{walletBalance:0,theme:'system',accent:'#4CAF50',budgets:{},customExpenseCats:[],customIncomeCats:[],sortMode:'recent',themeScheduleStart:18,themeScheduleEnd:6,firedBudgetAlerts:{},biometricEnabled:false,walletInitialized:false,userName:''},people:[],transactions:[],entries:[],goals:[],bills:[],recurringTemplates:[],nextPersonId:1,nextTxnId:1,nextEntryId:1,nextGoalId:1,nextBillId:1,nextTemplateId:1};
    saveState();applyTheme();renderAll();
    toast('All data deleted');
  });
});

// Button to bring back the records from before the last restore or reset
(function(){
  const reset=document.getElementById('resetBtn');
  const btn=document.createElement('div');
  btn.className='settings-item';
  btn.style.cursor='pointer';
  btn.innerHTML='<div><div class="settings-item-label">Undo restore or reset</div><div class="settings-item-sub">Bring back your earlier records</div></div>';
  reset.parentNode.insertBefore(btn,reset);
  btn.addEventListener('click',()=>{
    const copy=localStorage.getItem(SAFETY_KEY);
    if(!copy){ toast('No safety copy yet'); return; }
    requirePin('Bring back the earlier records.',()=>{
      if(!confirm('Replace current records with the safety copy? Entries added since then will be swapped out.')) return;
      try{
        const current=localStorage.getItem(STORAGE_KEY);
        localStorage.setItem(STORAGE_KEY,copy);
        if(current) localStorage.setItem(SAFETY_KEY,current);
        loadFailed=true;
        location.reload();
      }catch(e){ alert('Could not undo. Nothing was deleted.'); }
    });
  });
})();

/* ===== MAIN ===== */
document.getElementById('fabAddAgent').addEventListener('click',openQuickAddPerson);
document.getElementById('fabAddEntry').addEventListener('click',()=>openAddEntrySheet());
document.getElementById('notifBtn').addEventListener('click',()=>{
  const now=new Date();
  const overdue=state.people.filter(a=>a.status==='active'&&a.dueDate&&new Date(a.dueDate)<now&&a.balance!==0);
  if(overdue.length===0){toast('No overdue accounts');return;}
  toast(`${overdue.length} overdue: ${overdue.map(a=>a.name).join(', ')}`);
});

/* ===== PIN HASHING (salted, repeated SHA-256) ===== */
function sha256(bytes){
  const K=[],H=[];let n=2;
  const frac=x=>((x-Math.floor(x))*4294967296)|0;
  while(K.length<64){let prime=true;for(let d=2;d*d<=n;d++)if(n%d===0){prime=false;break;}
    if(prime){if(H.length<8)H.push(frac(Math.sqrt(n)));K.push(frac(Math.cbrt(n)));}n++;}
  const len=((bytes.length+8)>>6)+1, w=new Int32Array(len*16);
  bytes.forEach((b,i)=>w[i>>2]|=b<<(24-(i%4)*8));
  w[bytes.length>>2]|=0x80<<(24-(bytes.length%4)*8); w[len*16-1]=bytes.length*8;
  const r=(x,k)=>(x>>>k)|(x<<(32-k)), m=new Int32Array(64);
  for(let o=0;o<w.length;o+=16){
    let [a,b,c,d,e,f,g,h]=H;
    for(let t=0;t<64;t++){
      m[t]=t<16?w[o+t]:(m[t-16]+m[t-7]+(r(m[t-15],7)^r(m[t-15],18)^(m[t-15]>>>3))+(r(m[t-2],17)^r(m[t-2],19)^(m[t-2]>>>10)))|0;
      const x=(h+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[t]+m[t])|0;
      const y=((r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c)))|0;
      h=g;g=f;f=e;e=(d+x)|0;d=c;c=b;b=a;a=(x+y)|0;
    }
    [a,b,c,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)|0);
  }
  return H.flatMap(v=>[v>>>24&255,v>>>16&255,v>>>8&255,v&255]);
}
const toHex=a=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');
const fromHex=h=>Uint8Array.from(h.match(/../g),x=>parseInt(x,16));
function slowHash(v,salt){
  const base=Array.from(new TextEncoder().encode(salt+':'+v));
  let h=sha256(base);
  for(let i=0;i<3000;i++) h=sha256(h.concat(base));
  return toHex(h);
}
function makePinHash(v){
  const salt=toHex(crypto.getRandomValues(new Uint8Array(16)));
  return 's2:'+salt+':'+slowHash(v,salt);
}
function pinMatches(v,stored){
  if(!stored) return false;
  if(!stored.startsWith('s2:')) return simpleHash(v)===stored; // PIN saved by an older version
  const [,salt,hash]=stored.split(':');
  return slowHash(v,salt)===hash;
}
function upgradePin(v){
  if(storedPin&&!storedPin.startsWith('s2:')){ storedPin=makePinHash(v); localStorage.setItem(PIN_KEY,storedPin); }
}

/* ===== PROTECTED AND AUTOMATIC BACKUPS ===== */
const BK_KEY='kwacha_backup_key';
async function deriveKey(password,salt){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},base,256));
}
const aes=(raw,use)=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,[use]);
function toB64(u){let t='';for(let i=0;i<u.length;i+=8192)t+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(t);}
async function packBackup(json){
  const saved=localStorage.getItem(BK_KEY);
  if(!saved) return json;
  const {salt,key}=JSON.parse(saved), iv=crypto.getRandomValues(new Uint8Array(12));
  const out=await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(fromHex(key),'encrypt'),new TextEncoder().encode(json));
  return JSON.stringify({kwachaEncrypted:1,salt,iv:toHex(iv),data:toB64(new Uint8Array(out))});
}
async function openBackup(file,password){
  const key=await deriveKey(password,fromHex(file.salt));
  const out=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromHex(file.iv)},await aes(key,'decrypt'),Uint8Array.from(atob(file.data),c=>c.charCodeAt(0)));
  return new TextDecoder().decode(out);
}
let autoBusy=false;
async function autoBackup(){
  const FS=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.Filesystem;
  if(!FS||autoBusy||loadFailed||!state.settings.autoBackup) return;
  if(Date.now()-Number(localStorage.getItem('kwacha_last_auto')||0)<7*86400000) return;
  autoBusy=true;
  try{
    const path='kwacha_auto_'+Date.now()+'.json';
    await FS.writeFile({path,data:await packBackup(JSON.stringify(state)),directory:'DOCUMENTS',encoding:'utf8',recursive:true});
    const files=JSON.parse(localStorage.getItem('kwacha_auto_files')||'[]');files.push(path);
    while(files.length>3) await FS.deleteFile({path:files.shift(),directory:'DOCUMENTS'}).catch(()=>{});
    localStorage.setItem('kwacha_auto_files',JSON.stringify(files));
    localStorage.setItem('kwacha_last_auto',Date.now());
    backupCard();
  }catch(e){console.error(e);toast('Automatic backup failed');}
  autoBusy=false;
}
function backupCard(){
  const locked=!!localStorage.getItem(BK_KEY), last=Number(localStorage.getItem('kwacha_last_auto'));
  const row=(label,sub,fn)=>{
    const d=document.createElement('div');d.className='settings-item';d.style.cursor='pointer';
    d.innerHTML='<div><div class="settings-item-label"></div><div class="settings-item-sub"></div></div>';
    d.querySelector('.settings-item-label').textContent=label;d.querySelector('.settings-item-sub').textContent=sub;
    d.addEventListener('click',fn);return d;
  };
  placeCard('secBackup','settingsScreen',[
    row('Backup password: '+(locked?'ON':'OFF'),'If you forget it, those backups cannot be opened',()=>requirePin('Change backup password',()=>{
      formSheet('Backup password',[{id:'a',label:'New password (8 or more, empty = off)',type:'secret',optional:true},{id:'b',label:'Type it again',type:'secret',optional:true}],o=>{
        if(o.a!==o.b){toast('Passwords do not match');return false;}
        if(!o.a){localStorage.removeItem(BK_KEY);backupCard();toast('Backup password off');return;}
        if(o.a.length<8){toast('Use at least 8 characters');return false;}
        const salt=crypto.getRandomValues(new Uint8Array(16));
        deriveKey(o.a,salt).then(k=>{localStorage.setItem(BK_KEY,JSON.stringify({salt:toHex(salt),key:toHex(k)}));backupCard();toast('Backup password set');})
          .catch(()=>alert('Could not set the password.'));
      });
    })),
    row('Weekly automatic backup: '+(state.settings.autoBackup?'ON':'OFF'),last?'Last: '+fmtDate(new Date(last).toISOString())+' · Documents folder':'Keeps 3 copies in Documents',()=>{
      state.settings.autoBackup=!state.settings.autoBackup;saveState();backupCard();autoBackup();
    })
  ]);
}
setTimeout(()=>{backupCard();autoBackup();},1500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoBackup();});

/* ===== OFFLINE ASSISTANT (rule-based, read-only) ===== */
const askMemory={};
function askPeriod(q){
  const n=new Date(),y=n.getFullYear(),m=n.getMonth(),d=n.getDate();
  const P=(label,a,b)=>({label,a,b});
  const k=q.match(/(?:last|past) (\d+) days?/);
  if(k) return P('last '+k[1]+' days',new Date(y,m,d-k[1]+1),new Date(y,m,d+1));
  if(/yesterday/.test(q)) return P('yesterday',new Date(y,m,d-1),new Date(y,m,d));
  if(/today/.test(q)) return P('today',new Date(y,m,d),new Date(y,m,d+1));
  const mon=d-((n.getDay()+6)%7);
  if(/last week/.test(q)) return P('last week',new Date(y,m,mon-7),new Date(y,m,mon));
  if(/this week/.test(q)) return P('this week',new Date(y,m,mon),new Date(y,m,d+1));
  if(/last month/.test(q)) return P('last month',new Date(y,m-1,1),new Date(y,m,1));
  if(/this month/.test(q)) return P('this month',new Date(y,m,1),new Date(y,m,d+1));
  if(/last year/.test(q)) return P(String(y-1),new Date(y-1,0,1),new Date(y,0,1));
  if(/this year/.test(q)) return P(String(y),new Date(y,0,1),new Date(y,m,d+1));
  const names=['january','february','march','april','may','june','july','august','september','october','november','december'];
  const i=names.findIndex(x=>new RegExp(x==='may'?'\\b(in|during) may\\b':'\\b'+x+'\\b').test(q));
  if(i>=0){const yy=i>m?y-1:y;return P(names[i]+' '+yy,new Date(yy,i,1),new Date(yy,i+1,1));}
  return null;
}
function answerQuestion(text){
  const q=text.toLowerCase().replace(/(\d),(\d)/g,'$1$2').replace(/[?!]/g,' ').trim();
  if(state.settings.hideBalances) return 'Balances are hidden. Tap Show on the green card (PIN needed), then ask me again.';
  const given=askPeriod(q), month=askPeriod('this month'), per=given||(/what about|and /.test(q)&&askMemory.per)||month;
  const entries=(p,type)=>state.entries.filter(e=>e.type===type&&new Date(e.date)>=p.a&&new Date(e.date)<p.b);
  const sum=l=>l.reduce((t,e)=>t+e.amount,0);
  const cats=l=>{const o={};l.forEach(e=>o[e.category]=(o[e.category]||0)+e.amount);return Object.entries(o).sort((a,b)=>b[1]-a[1]);};
  const cn=id=>getCat(id).name;
  const span=p=>'\n('+fmtDate(p.a.toISOString())+' to '+fmtDate(new Date(p.b-1).toISOString())+')';
  const open=(state.people||[]).filter(a=>a.status!=='settled'&&a.balance);
  const owed=open.filter(a=>a.balance>0), owing=open.filter(a=>a.balance<0);
  const tot=l=>l.reduce((t,a)=>t+Math.abs(a.balance),0);
  const wallet=Number(state.settings.walletBalance)||0;
  const bills=(state.bills||[]).filter(b=>!b.paid);
  const nums=(q.match(/\d+(\.\d+)?/g)||[]).map(Number);
  const k=q.match(/(\d+(?:\.\d+)?)\s*k\b/); const money=k?k[1]*1000:nums[0];
  const n=new Date(), back=new Date(n.getFullYear(),n.getMonth(),n.getDate()-29);
  const daily=sum(entries({a:back,b:new Date(n.getTime()+1)},'expense'))/30;

  // projection: save X every day/week/month for N ...
  if(/sav|put aside/.test(q)&&money&&/(day|week|month)/.test(q)&&!/goal/.test(q)){
    const every=(q.match(/(?:every|per|a|each) (day|week|month)/)||[])[1]||(/daily/.test(q)?'day':/weekly/.test(q)?'week':'month');
    const f=q.match(/(?:for|after|in) (\w+) (day|week|month|year)/);
    const words={one:1,a:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12};
    const len=f?(Number(f[1])||words[f[1]]||0):0;
    if(!len) return 'For how long? For example: save 5000 every week for 6 months.';
    const days={day:1,week:7,month:30.44,year:365.25};
    const times=Math.floor(len*days[f[2]]/days[every]+0.05);
    return 'Saving '+fmt(money)+' every '+every+' for '+len+' '+f[2]+'(s) gives about '+fmt(money*times)+' ('+times+' payments, no interest).';
  }
  if(/afford|can i buy/.test(q)){
    if(!money) return 'Tell me the price, for example: can I afford 25000?';
    const due=sum(bills), left=wallet-due-money;
    return (left>=0?'Yes, on your records. ':'Not safely. ')+'Wallet '+fmt(wallet)+', unpaid bills '+fmt(due)+', price '+fmt(money)+': '+(left>=0?'left '+fmt(left):'short by '+fmt(-left))+'.'+(daily&&left>=0?'\nThat covers about '+Math.floor(left/daily)+' days of your usual spending.':'');
  }
  const person=(state.people||[]).find(a=>a.name&&new RegExp('(^|\\W)'+a.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'($|\\W)').test(q));
  if(person) return !person.balance||person.status==='settled'?person.name+' has no open debt.':(person.balance>0?person.name+' owes you ':'You owe '+person.name+' ')+fmt(Math.abs(person.balance))+', for '+debtAge(person)+' day(s)'+(person.dueDate?', due '+fmtDate(person.dueDate):'')+'.';
  if(/owes? me|owed to me|debtor/.test(q)) return owed.length?'Owed to you: '+fmt(tot(owed))+'\n'+owed.map(a=>'• '+a.name+' '+fmt(a.balance)).join('\n'):'Nobody owes you right now.';
  if(/i owe|my debts?|who do i/.test(q)) return owing.length?'You owe '+fmt(tot(owing))+'\n'+owing.map(a=>'• '+a.name+' '+fmt(-a.balance)).join('\n'):'You owe nothing.';
  if(/goal|target/.test(q)) return (state.goals||[]).length?state.goals.map(g=>g.name+': '+fmt(g.current||0)+' of '+fmt(g.target)+', '+fmt(Math.max(0,g.target-(g.current||0)))+' to go').join('\n'):'You have no savings goals yet.';
  if(/net worth|worth/.test(q)){
    const saved=(state.goals||[]).reduce((t,g)=>t+(g.current||0),0);
    return 'About '+fmt(wallet+saved+tot(owed)-tot(owing))+'\nWallet '+fmt(wallet)+' + goals '+fmt(saved)+' + owed to you '+fmt(tot(owed))+' − you owe '+fmt(tot(owing));
  }
  if(/bill/.test(q)) return bills.length?'Unpaid bills: '+fmt(sum(bills))+'\n'+bills.map(b=>'• '+b.name+' '+fmt(b.amount)+', due '+fmtDate(b.dueDate)).join('\n'):'No unpaid bills.';
  if(/last|run out|how long|how many days/.test(q)&&/money|wallet|cash|run out/.test(q)) return daily?'At your 30-day average of '+fmt(Math.round(daily))+' a day, your wallet lasts about '+Math.floor(wallet/daily)+' days.':'Not enough spending recorded to estimate.';
  if(/balance|wallet|how much (money )?do i have/.test(q)) return 'Your wallet has '+fmt(wallet)+'.';
  if(/forecast|predict|end of (the )?month/.test(q)){
    const s=sum(entries(month,'expense')), d=n.getDate(), all=new Date(n.getFullYear(),n.getMonth()+1,0).getDate();
    return d<5||!s?'Not enough data yet this month.':'At this pace you will spend about '+fmt(Math.round(s/d*all))+' this month ('+fmt(s)+' so far).';
  }
  if(/compare|increas|decreas|went up|went down|more than|less than|\bvs\b/.test(q)){
    const d=n.getDate(), y=n.getFullYear(), m=n.getMonth();
    const prevP={a:new Date(y,m-1,1),b:new Date(y,m-1,Math.min(d,new Date(y,m,0).getDate())+1)};
    const cur=entries(month,'expense'), prev=entries(prevP,'expense');
    if(!prev.length) return 'Not enough data: no expenses in the same days last month.';
    const a=Object.fromEntries(cats(cur)), b=Object.fromEntries(cats(prev));
    const diff=[...new Set([...Object.keys(a),...Object.keys(b)])].map(c=>[c,(a[c]||0)-(b[c]||0)]).filter(x=>x[1]).sort((x,z)=>z[1]-x[1]);
    return 'This month '+fmt(sum(cur))+' vs '+fmt(sum(prev))+' in the same days last month.\n'+diff.slice(0,4).map(([c,v])=>'• '+cn(c)+(v>0?' up ':' down ')+fmt(Math.abs(v))).join('\n');
  }
  askMemory.per=per;
  const all=[...getAllExpenseCats(),...getAllIncomeCats()];
  const cat=all.find(c=>q.includes(c.name.toLowerCase())||q.includes(c.id.toLowerCase()));
  const word=(q.match(/(?:on|for) ([a-z][a-z ]*?)(?= today| yesterday| this| last| in |$)/)||[])[1];
  if(/income|earn|received|made/.test(q)){const l=entries(per,'income');return 'Income '+per.label+': '+fmt(sum(l))+' from '+l.length+' record(s).'+span(per);}
  const exp=entries(per,'expense');
  if(cat||(word&&!/what|money/.test(word))){
    const l=cat?exp.filter(e=>e.category===cat.id):exp.filter(e=>(e.note||'').toLowerCase().includes(word.trim()));
    askMemory.topic=cat?cat.name:word.trim();
    return 'Spent on '+askMemory.topic+' '+per.label+': '+fmt(sum(l))+' ('+l.length+' record(s)).'+span(per);
  }
  if(/biggest|largest|highest/.test(q)) return exp.length?'Biggest expenses '+per.label+':\n'+[...exp].sort((a,b)=>b.amount-a.amount).slice(0,3).map(e=>'• '+(e.note||cn(e.category))+' '+fmt(e.amount)+', '+fmtDate(e.date)).join('\n'):'No expenses '+per.label+'.';
  if(/where|top|most|categor|breakdown/.test(q)) return exp.length?'Where your money went '+per.label+':\n'+cats(exp).slice(0,5).map(([c,v])=>'• '+cn(c)+' '+fmt(v)+' ('+Math.round(v/sum(exp)*100)+'%)').join('\n')+span(per):'No expenses '+per.label+'.';
  if(/summary|report|how am i|health|advice|doing/.test(q)){
    const inc=sum(entries(per,'income')), out=sum(exp), top=cats(exp)[0];
    return 'Summary, '+per.label+'\nIncome '+fmt(inc)+', expenses '+fmt(out)+', net '+fmt(inc-out)+'\nWallet '+fmt(wallet)+'\nOwed to you '+fmt(tot(owed))+', you owe '+fmt(tot(owing))+(top?'\nBiggest category: '+cn(top[0])+' '+fmt(top[1]):'')+(inc&&out>inc?'\nYou spent more than you recorded earning.':'')+span(per);
  }
  if(/spen[dt]|expense|cost|used/.test(q)||(given&&/what about|and /.test(q))) return 'Spent '+per.label+': '+fmt(sum(exp))+' in '+exp.length+' record(s).'+span(per);
  return 'I did not understand that. Try a button above, or ask about spending, income, debts, a person, goals, bills or "can I afford 20000".';
}
const ASK_MENU=['Summary this month','Where did my money go','Compare with last month','Who owes me','What do I owe','How long will my money last','Biggest expenses','My goals','Unpaid bills','Forecast end of month','Net worth'];
function openAssistant(){
  const o=document.createElement('div');o.className='overlay';
  o.innerHTML='<div class="sheet" style="height:85vh;display:flex;flex-direction:column;"><div class="sheet-handle"></div><div class="sheet-title">💬 Ask Kwacha (offline)</div><div id="askLog" style="flex:1;overflow-y:auto;"></div><div class="form-group"><input id="askInput" placeholder="Type anything to start"></div><div class="btn-row"><button type="button" class="btn btn-secondary">Close</button><button type="button" class="btn btn-primary">Send</button></div></div>';
  const log=o.querySelector('#askLog'), input=o.querySelector('#askInput');
  let started=false;
  const say=(t,me)=>{const b=document.createElement('div');b.textContent=t;b.style.cssText='white-space:pre-line;font-size:14px;padding:10px 12px;border-radius:14px;margin:6px 0;border:1px solid var(--border);'+(me?'margin-left:40px;background:var(--accent);color:#fff;':'margin-right:24px;');log.appendChild(b);log.scrollTop=log.scrollHeight;return b;};
  const reply=t=>{try{say(answerQuestion(t));}catch(e){console.error(e);say('I could not work that out.');}};
  const menu=()=>{
    const box=say('What would you like to know? Tap one, or type exit to leave.');
    ASK_MENU.forEach(t=>{
      const c=document.createElement('button');c.type='button';c.className='chip';c.textContent=t;c.style.margin='6px 6px 0 0';
      c.addEventListener('click',()=>{
        box.querySelectorAll('button').forEach(x=>{x.disabled=true;if(x!==c)x.style.opacity='.35';});
        c.classList.add('active');c.style.cssText='display:block;width:100%;margin:10px 0;padding:14px;';
        say(t,true);reply(t);say('Type menu for more, or exit to leave.');
        c.scrollIntoView({block:'nearest'});log.scrollTop=log.scrollHeight;
      });
      box.appendChild(c);
    });
    log.scrollTop=log.scrollHeight;
  };
  const send=()=>{
    const t=input.value.trim();if(!t)return;input.value='';say(t,true);
    if(/^exit[.! ]*$/i.test(t)){started=false;say('Thank you for using Kwacha. Spend wisely! 👋');return;}
    if(!started||/^menu$/i.test(t)){started=true;menu();return;}
    let a='';try{a=answerQuestion(t);}catch(e){console.error(e);}
    if(!a||a.startsWith('I did not understand')) menu(); else say(a);
  };
  const [close,go]=o.querySelectorAll('.btn-row button');
  close.addEventListener('click',()=>o.remove());go.addEventListener('click',send);
  input.addEventListener('keydown',e=>{if(e.key==='Enter')send();});
  say('Hello! Type anything to start.');
  document.body.appendChild(o);
}
setTimeout(()=>{
  const h=document.querySelector('#homeScreen .app-header');if(!h)return;
  let bar=h.querySelector('.header-actions');if(!bar){bar=document.createElement('div');bar.className='header-actions';h.appendChild(bar);}
  const b=document.createElement('button');b.type='button';b.className='icon-btn';b.textContent='💬';b.setAttribute('aria-label','Ask Kwacha');b.addEventListener('click',openAssistant);bar.prepend(b);
},100);

/* ===== WIDGET AND QUICK ADD ===== */
(function(){
  const plugin=()=>window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.KwachaWidget;
  let shown=null;
  setInterval(()=>{
    const w=plugin();if(!w||loadFailed) return;
    const text=fmt(Number(state.settings.walletBalance)||0); // K•••• while balances are hidden
    if(text!==shown){shown=text;w.set({balance:text}).catch(()=>{shown=null;});}
  },2000);
  const check=()=>setTimeout(()=>{
    const w=plugin();if(!w) return;
    w.consume().then(r=>{
      if(r.action!=='add') return;
      const open=()=>{const ls=document.getElementById('lockScreen');
        if(ls&&!ls.classList.contains('hidden')) setTimeout(open,500); else openAddEntrySheet('expense');};
      open();
    }).catch(()=>{});
  },700);
  check();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) check();});
})();

/* ===== AUTO-LOCK ===== */
// Lock after 1 minute without touching the app
let lastActive=Date.now();
['pointerdown','touchstart','touchmove','keydown','input','scroll'].forEach(t=>
  document.addEventListener(t,()=>{lastActive=Date.now();},{capture:true,passive:true}));
setInterval(()=>{
  const ls=document.getElementById('lockScreen');
  if(!storedPin||!ls||!ls.classList.contains('hidden')||Date.now()-lastActive<60000) return;
  if(document.activeElement) document.activeElement.blur(); // close the keyboard
  pinBuffer=''; updatePinDots();
  ls.classList.remove('hidden');
},2000);
// Forms opened FROM the lock screen (forgot PIN, new PIN, recovery code) go above it
new MutationObserver(list=>{
  const ls=document.getElementById('lockScreen');
  if(!ls||ls.classList.contains('hidden')) return;
  list.forEach(m=>m.addedNodes.forEach(n=>{if(n.classList&&n.classList.contains('overlay'))n.style.zIndex='100001';}));
}).observe(document.body,{childList:true});
(function(){const t=document.getElementById('toast');if(t)t.style.zIndex='100002';})();
// The lock screen must cover any open form
(function(){const ls=document.getElementById('lockScreen');if(ls) ls.style.zIndex='100000';})();
let lastHidden=0;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    lastHidden = Date.now();
    return;
  }
  // Returning to the app
  // 1) Refresh the greeting sub-message every return
  try{ renderGreeting(); }catch(_){}
  // 2) Re-run time-aware processes (reminders, rollover) on return
  try{ checkBillReminders(); checkOverdueReminders(); processBudgetRollover(); }catch(_){}
  // 3) Auto-lock if away longer than 60s
  if(storedPin && Date.now()-lastHidden > 60000){
    pinBuffer=''; updatePinDots();
    document.getElementById('lockScreen').classList.remove('hidden');
    document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
    document.getElementById('homeScreen').classList.add('active');
  }
});

/* ===== RENDER ALL ===== */
function renderAll(){
  renderSummary();
  renderHomeNudges();
  if(document.getElementById('timelineScreen')?.classList.contains('active')) renderTimeline();
  if(document.getElementById('whatIfScreen')?.classList.contains('active')) renderWhatIf();
  renderTodayCard();
  renderHomeDashboard();
  renderAgents();
  renderOverdueBadge();
  renderEntries();
  renderBillsCard();
  renderGoals();
} 
  
/* ===== INIT ===== */
loadState();
initNotificationChannel();
processBudgetRollover();
processRecurring();
processGoalReminders();
checkBillReminders();
checkOverdueReminders();
applyTheme();
checkLock();
document.getElementById('sortLabel').textContent={recent:'Recent',name:'A-Z',balance:'Balance',oldest:'Oldest'}[state.settings.sortMode]||'Recent';
setInterval(()=>{if(state.settings.theme==='auto')applyTheme();},60000);
/* ===== TIMELINE & MONEY FLOW ===== */
let currentTimelineTab = 'timeline';
let currentTimelineFilter = 'month';

function openTimelineScreen(){
  const ts = document.getElementById('timelineScreen');
  if(!ts) return;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  ts.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  renderTimeline();
}

function closeTimelineScreen(){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('statsScreen').classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.screen === 'statsScreen'));
  window.scrollTo(0, 0);
}

function renderTimeline(){
  const container = document.getElementById('timelineContainer');
  if(!container) return;

  const now = new Date();
  let ms, me;
  if(currentTimelineFilter === 'today'){
    ms = startOfDay(now); me = endOfDay(now);
  } else if(currentTimelineFilter === 'week'){
    ms = startOfWeek(now); me = endOfWeek(now);
  } else {
    ms = startOfMonth(now); me = endOfMonth(now);
  }

  const entries = state.entries.filter(e => {
    const d = new Date(e.date);
    return d >= ms && d <= me;
  }).sort((a,b) => new Date(a.date) - new Date(b.date)); // Chronological

  if(currentTimelineTab === 'timeline'){
    if(entries.length === 0){
      container.innerHTML = `<div class="empty-state"><p>No transactions in this period.</p></div>`;
      return;
    }
    container.innerHTML = `<div class="timeline-wrapper">` + entries.map(e => {
      const cat = getCat(e.category);
      const isInc = e.type === 'income';
      const d = new Date(e.date);
const dateStr = d.toLocaleDateString('en-US',{day:'2-digit',month:'short'});
const isToday = isSameDay(d, new Date());
const timeStr = isToday ? ' · ' + d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'}) : '';
return `
  <div class="timeline-item">
    <div class="timeline-dot ${isInc ? 'income' : 'expense'}"></div>
    <div class="timeline-date">${dateStr}${timeStr}</div>
          <div class="timeline-card">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:18px;">${cat.emoji}</span>
              <div>
                <div class="timeline-desc">${escapeHtml(e.note || cat.name)}</div>
                <div style="font-size:11px;color:var(--text-2);">${cat.name}</div>
              </div>
            </div>
            <div class="timeline-amt ${isInc ? 'income' : 'expense'}">${isInc ? '+' : '-'}${fmt(e.amount)}</div>
          </div>
        </div>`;
    }).join('') + `</div>`;
  } 
  else if(currentTimelineTab === 'flow'){
    // Money Flow calculation
    const income = entries.filter(e => e.type === 'income').reduce((s,e) => s + e.amount, 0);
    const expenses = entries.filter(e => e.type === 'expense');
    
    if(income === 0 && expenses.length === 0){
      container.innerHTML = `<div class="empty-state"><p>No money flow in this period.</p></div>`;
      return;
    }

    // Group expenses by category
    const catTotals = {};
    expenses.forEach(e => {
      catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
    });
    const sortedCats = Object.entries(catTotals).map(([id, amt]) => ({cat: getCat(id), amt})).sort((a,b) => b.amt - a.amt);
    const totalExpense = expenses.reduce((s,e) => s + e.amount, 0);
    const remaining = income - totalExpense;

    // If income is 0, we can't really show a flow from income, so we just show expenses.
    const sourceAmount = Math.max(income, totalExpense);

    let html = `<div class="flow-wrapper">`;
    
    // Income Node
    html += `
      <div class="flow-node income-node">
        <span>💰 Total Income</span>
        <span>${fmt(income)}</span>
      </div>
      <div class="flow-bar" style="background:var(--green);width:100%;"></div>
    `;

    // Expense Nodes
    if(sortedCats.length > 0){
      html += `<div style="font-size:11px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.5px;margin-top:10px;">Allocated To</div>`;
      sortedCats.forEach(({cat, amt}) => {
        const pct = income > 0 ? (amt / income) * 100 : (amt / sourceAmount) * 100;
        html += `
          <div class="flow-node expense-node" style="margin-top:4px;">
            <span style="display:flex;align-items:center;gap:8px;">${cat.emoji} ${escapeHtml(cat.name)}</span>
            <span style="color:var(--red);">-${fmt(amt)}</span>
          </div>
          <div class="flow-bar" style="background:var(--red);width:${Math.min(pct,100)}%;"></div>
        `;
      });
    }

    // Remaining Node
    if(income > 0){
      const remPct = (remaining / income) * 100;
      html += `
        <div style="font-size:11px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.5px;margin-top:10px;">Remaining</div>
        <div class="flow-node remainder-node" style="margin-top:4px;">
          <span>📊 Unallocated Cash</span>
          <span>${remaining >= 0 ? '+' : ''}${fmt(remaining)}</span>
        </div>
        <div class="flow-bar" style="background:var(--accent);width:${Math.max(remPct, 0)}%;"></div>
      `;
    }

    html += `</div>`;
    container.innerHTML = html;
  }
}

// Wire up tabs and filters
document.getElementById('timelineTabs').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'); if(!chip) return;
  document.querySelectorAll('#timelineTabs .chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  currentTimelineTab = chip.dataset.tab;
  renderTimeline();
});

document.getElementById('timelineFilters').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'); if(!chip) return;
  document.querySelectorAll('#timelineFilters .chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  currentTimelineFilter = chip.dataset.tfilter;
  renderTimeline();
});

/* ===== WHAT-IF SCENARIO ENGINE ===== */
let simState = null;

function openWhatIfScreen(){
  const ws = document.getElementById('whatIfScreen');
  if(!ws) return;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  ws.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  
  // Deep clone the entire real state into the simulation state.
// Any mutation in What-If must go through simState, never `state`.
simState = JSON.parse(JSON.stringify({
  settings: state.settings,
  entries: state.entries,
  goals: state.goals,
  bills: state.bills,
  people: state.people,
  transactions: state.transactions,
  savingsContributions: state.savingsContributions
}));
renderWhatIf();
}

function closeWhatIfScreen(){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('statsScreen').classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.screen === 'statsScreen'));
  simState = null; // Wipe simulation
  window.scrollTo(0, 0);
}

function renderWhatIf(){
  const container = document.getElementById('whatIfContainer');
  if(!container || !simState) return;

const realWallet = state.settings.walletBalance;
const simWallet = simState.settings.walletBalance;
const diff = simWallet - realWallet;

  container.innerHTML = `
    <div class="report-card" style="background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent) 60%,#000));color:#fff;border:none;">
      <div style="font-size:11px;opacity:.85;text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:6px;">Simulation Mode</div>
      <div style="font-size:13px;opacity:.9;margin-bottom:12px;">Experiment freely. Your real data is safe.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div>
          <div style="font-size:10px;opacity:.75;text-transform:uppercase;font-weight:600;">Real Cash</div>
          <div style="font-size:18px;font-weight:800;">${fmt(realWallet)}</div>
        </div>
        <div>
          <div style="font-size:10px;opacity:.75;text-transform:uppercase;font-weight:600;">Projected Cash</div>
          <div style="font-size:18px;font-weight:800;color:${diff >= 0 ? '#fff' : '#ffcccc'};">${fmt(simWallet)}</div>
        </div>
      </div>
      ${diff !== 0 ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,.25);font-size:13px;font-weight:600;">Impact: ${diff > 0 ? '+' : ''}${fmt(diff)}</div>` : ''}
    </div>

    <div class="report-card">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Simulate a Decision</div>
      
      <div class="form-group">
        <label class="form-label">Scenario Type</label>
        <select id="simType">
          <option value="buy">Buy something (one-time expense)</option>
          <option value="save">Save regularly (recurring deposit)</option>
          <option value="loan">Take a loan (add debt)</option>
        </select>
      </div>

      <div class="form-group">
        <label class="form-label">Amount (K)</label>
        <input type="number" id="simAmount" placeholder="0" inputmode="decimal">
      </div>

      <div id="simExtraFields"></div>

      <button class="btn btn-primary" id="runSimBtn" style="margin-top:12px;">Run Simulation</button>
      <button class="btn btn-secondary" id="resetSimBtn" style="margin-top:8px;">Reset Simulation</button>
    </div>

    <div id="simResultCard"></div>
  `;

  // Dynamic fields based on scenario type
  const typeSel = document.getElementById('simType');
  const extraFields = document.getElementById('simExtraFields');
  
  function updateExtraFields(){
    const val = typeSel.value;
    if(val === 'save'){
      extraFields.innerHTML = `
        <div class="form-group">
          <label class="form-label">Frequency</label>
          <select id="simFreq">
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Duration (months)</label>
          <input type="number" id="simDuration" value="6" inputmode="numeric">
        </div>`;
    } else if(val === 'loan'){
      extraFields.innerHTML = `
        <div class="form-group">
          <label class="form-label">Interest Rate (%)</label>
          <input type="number" id="simInterest" value="5" inputmode="decimal">
        </div>`;
    } else {
      extraFields.innerHTML = '';
    }
  }
  
  typeSel.addEventListener('change', updateExtraFields);
  updateExtraFields();

  // Event Listeners
  document.getElementById('runSimBtn').addEventListener('click', () => {
    const type = typeSel.value;
    const amt = parseFloat(document.getElementById('simAmount').value);
    if(!amt || amt <= 0){ toast('Enter a valid amount'); return; }
// SAFETY: Real state must never be mutated in this handler.
const __realWalletBefore = state.settings.walletBalance;
// ...simulation runs below...
    if(type === 'buy'){
      simState.settings.walletBalance -= amt;
      showSimResult(`Buying this will reduce your cash to ${fmt(simState.settings.walletBalance)}.`);
    } 
    else if(type === 'save'){
      const freq = document.getElementById('simFreq').value;
      const months = parseInt(document.getElementById('simDuration').value) || 6;
      let totalSaved = 0;
      let periods = freq === 'weekly' ? (months * 4) : months;
      for(let i = 0; i < periods; i++){
        simState.settings.walletBalance -= amt;
        totalSaved += amt;
      }
      showSimResult(`Saving ${fmt(amt)}/${freq} for ${months} months.<br><br>Total saved: <strong>${fmt(totalSaved)}</strong><br>Projected Cash: <strong>${fmt(simState.settings.walletBalance)}</strong>`);
    }
    else if(type === 'loan'){
      const interest = parseFloat(document.getElementById('simInterest').value) || 0;
      const totalRepay = amt * (1 + (interest / 100));
      simState.settings.walletBalance += amt; // Cash injection
      simState.settings.walletBalance -= totalRepay; // Repayment
      showSimResult(`Loan of ${fmt(amt)} at ${interest}% interest.<br><br>Total Repayment: <strong>${fmt(totalRepay)}</strong><br>Projected Cash: <strong>${fmt(simState.settings.walletBalance)}</strong>`);
    }
    
      renderWhatIfSummary();

  // SAFETY CHECK — if real wallet changed, we have a leak
  if(state.settings.walletBalance !== __realWalletBefore){
    console.error('[What-If] ISOLATION BREACH — real wallet was modified!');
    state.settings.walletBalance = __realWalletBefore;
    toast('⚠️ Isolation error caught — real data restored');
  }
});

  document.getElementById('resetSimBtn').addEventListener('click', () => {
  simState = JSON.parse(JSON.stringify({
    settings: state.settings,
    entries: state.entries,
    goals: state.goals,
    bills: state.bills,
    people: state.people,
    transactions: state.transactions,
    savingsContributions: state.savingsContributions
  }));
  renderWhatIf();
  toast('Simulation reset');
});

  function showSimResult(text){
    document.getElementById('simResultCard').innerHTML = `
      <div class="report-card" style="border-left:4px solid var(--accent);">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:8px;">Projection Result</div>
        <div style="font-size:14px;line-height:1.5;">${text}</div>
      </div>`;
  }

  function renderWhatIfSummary(){
    // Re-render the top summary card to reflect new simState
    const realWallet = state.settings.walletBalance;
const simWallet = simState.settings.walletBalance;
const diff = simWallet - realWallet;
    const headerCard = container.querySelector('.report-card');
    if(headerCard){
      headerCard.innerHTML = `
        <div style="font-size:11px;opacity:.85;text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:6px;">Simulation Mode</div>
        <div style="font-size:13px;opacity:.9;margin-bottom:12px;">Experiment freely. Your real data is safe.</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <div style="font-size:10px;opacity:.75;text-transform:uppercase;font-weight:600;">Real Cash</div>
            <div style="font-size:18px;font-weight:800;">${fmt(realWallet)}</div>
          </div>
          <div>
            <div style="font-size:10px;opacity:.75;text-transform:uppercase;font-weight:600;">Projected Cash</div>
            <div style="font-size:18px;font-weight:800;color:${diff >= 0 ? '#fff' : '#ffcccc'};">${fmt(simWallet)}</div>
          </div>
        </div>
        ${diff !== 0 ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,.25);font-size:13px;font-weight:600;">Impact: ${diff > 0 ? '+' : ''}${fmt(diff)}</div>` : ''}
      `;
    }
  }
}
  function openDataHealthScreen(){
  const ds = document.getElementById('dataHealthScreen');
  if(!ds) return;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  ds.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  renderDataHealth();
}
function closeDataHealthScreen(){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('settingsScreen').classList.add('active');
  window.scrollTo(0, 0);
}

function renderDataHealth(){
  const container = document.getElementById('dataHealthContainer');
  if(!container) return;

  const issues = [];

  // Check 1: Orphaned transactions (referencing missing people)
  (state.transactions || []).forEach(t => {
    const pid = t.personId || t.agentId;
    if(pid && !state.people.find(p => p.id === pid)){
      issues.push({
        severity: 'error',
        title: 'Orphaned transaction',
        detail: `Transaction #${t.id} references person #${pid} which no longer exists.`
      });
    }
  });

  // Check 2: Invalid amounts in entries
  (state.entries || []).forEach(e => {
    if(typeof e.amount !== 'number' || isNaN(e.amount) || !isFinite(e.amount)){
      issues.push({
        severity: 'error',
        title: 'Invalid entry amount',
        detail: `Entry #${e.id} has an invalid amount.`
      });
    }
    if(e.amount < 0){
      issues.push({
        severity: 'warn',
        title: 'Negative entry amount',
        detail: `Entry #${e.id} has a negative amount (${e.amount}).`
      });
    }
  });

  // Check 3: Invalid dates
  const invalidDate = (d) => {
    if(!d) return false;
    const t = new Date(d).getTime();
    return isNaN(t);
  };
  (state.entries || []).forEach(e => {
    if(invalidDate(e.date)) issues.push({
      severity: 'error',
      title: 'Invalid date',
      detail: `Entry #${e.id} has an invalid date.`
    });
  });
  (state.bills || []).forEach(b => {
    if(invalidDate(b.dueDate)) issues.push({
      severity: 'error',
      title: 'Invalid bill date',
      detail: `Bill #${b.id} has an invalid due date.`
    });
  });
  (state.goals || []).forEach(g => {
    if(g.dueDate && invalidDate(g.dueDate)) issues.push({
      severity: 'error',
      title: 'Invalid goal date',
      detail: `Goal #${g.id} has an invalid due date.`
    });
  });

  // Check 4: Duplicate IDs
  const agentIds = (state.people || []).map(p => p.id);
  const dupPeople = agentIds.filter((id, i) => agentIds.indexOf(id) !== i);
  if(dupPeople.length > 0){
    issues.push({
      severity: 'error',
      title: 'Duplicate person IDs',
      detail: `Found duplicate person IDs: ${[...new Set(dupPeople)].join(', ')}`
    });
  }

  const entryIds = (state.entries || []).map(e => e.id);
  const dupEntries = entryIds.filter((id, i) => entryIds.indexOf(id) !== i);
  if(dupEntries.length > 0){
    issues.push({
      severity: 'error',
      title: 'Duplicate entry IDs',
      detail: `Found duplicate entry IDs: ${[...new Set(dupEntries)].join(', ')}`
    });
  }

  // Check 5: Bills without name or amount
  (state.bills || []).forEach(b => {
    if(!b.name || typeof b.name !== 'string' || b.name.trim() === '') issues.push({
      severity: 'warn',
      title: 'Empty bill name',
      detail: `Bill #${b.id} has no name.`
    });
    if(typeof b.amount !== 'number' || isNaN(b.amount)) issues.push({
      severity: 'error',
      title: 'Invalid bill amount',
      detail: `Bill #${b.id} has an invalid amount.`
    });
  });

  // Check 6: Goals with target <= 0
  (state.goals || []).forEach(g => {
    if(typeof g.target !== 'number' || g.target <= 0) issues.push({
      severity: 'warn',
      title: 'Invalid goal target',
      detail: `Goal #${g.id} has a target of ${g.target}.`
    });
  });

// Check 7: Recurring templates without frequency
(state.recurringTemplates || []).forEach(t => {
  if(!t.frequency || !['weekly','monthly','yearly'].includes(t.frequency)){
    issues.push({
      severity: 'warn',
      title: 'Invalid recurring frequency',
      detail: `Recurring template #${t.id} has frequency "${t.frequency}".`
    });
  }
  if(!t.nextDate || isNaN(new Date(t.nextDate).getTime())){
    issues.push({
      severity: 'error',
      title: 'Invalid recurring next date',
      detail: `Recurring template #${t.id} has an invalid next date.`
    });
  }
  if(typeof t.amount !== 'number' || isNaN(t.amount) || t.amount <= 0){
    issues.push({
      severity: 'error',
      title: 'Invalid recurring amount',
      detail: `Recurring template #${t.id} has amount ${t.amount}.`
    });
  }
});

// Check 8: Broken bill references in entries
(state.entries || []).forEach(e => {
  if(e.billId && !(state.bills || []).find(b => b.id === e.billId)){
    issues.push({
      severity: 'error',
      title: 'Broken bill reference',
      detail: `Entry #${e.id} references bill #${e.billId} which no longer exists.`
    });
  }
});

// Check 9: Broken goal references in savings contributions
(state.savingsContributions || []).forEach(c => {
  if(c.goalId && !(state.goals || []).find(g => g.id === c.goalId)){
    issues.push({
      severity: 'warn',
      title: 'Broken goal reference',
      detail: `Savings contribution #${c.id} references goal #${c.goalId} which no longer exists.`
    });
  }
  if(typeof c.amount !== 'number' || isNaN(c.amount) || c.amount <= 0){
    issues.push({
      severity: 'error',
      title: 'Invalid savings contribution amount',
      detail: `Savings contribution #${c.id} has amount ${c.amount}.`
    });
  }
});

// Check 10: ID-counter collision — next* counters must exceed max existing IDs
const checkCounter = (counterName, arr) => {
  const next = state[counterName] || 1;
  const maxId = arr.reduce((m, r) => Math.max(m, r.id || 0), 0);
  if(next <= maxId){
    issues.push({
      severity: 'error',
      title: 'ID-counter collision risk',
      detail: `state.${counterName} = ${next} but max existing ID = ${maxId}. Next insert could collide.`
    });
  }
};
checkCounter('nextPersonId', state.people || []);
checkCounter('nextEntryId', state.entries || []);
checkCounter('nextTxnId', state.transactions || []);
checkCounter('nextGoalId', state.goals || []);
checkCounter('nextBillId', state.bills || []);
checkCounter('nextTemplateId', state.recurringTemplates || []);

// Check 11: Wallet consistency — recompute from ledger vs stored balance
if((state.walletLedger || []).length > 0){
  const start = typeof state.settings.walletStartBalance === 'number' ? state.settings.walletStartBalance : 0;
  const ledgerSum = state.walletLedger.reduce((s, l) => s + (l.delta || 0), 0);
  const expected = start + ledgerSum;
  const actual = state.settings.walletBalance || 0;
  const drift = Math.round((actual - expected) * 100) / 100;
  if(Math.abs(drift) >= 1){
    issues.push({
      severity: 'error',
      title: 'Wallet balance mismatch',
      detail: `Expected ${fmt(expected)} from ledger, stored wallet = ${fmt(actual)} (drift ${fmt(drift)}).`
    });
  }
} else if(state.settings.walletInitialized && state.settings.walletBalance !== 0){
  issues.push({
    severity: 'warn',
    title: 'Wallet has no ledger history',
    detail: 'Wallet was initialized before ledger tracking existed. Consistency cannot be verified for past activity.'
  });
  }

  // ===== Render =====
  const errorCount = issues.filter(i => i.severity === 'error').length;
  const warnCount = issues.filter(i => i.severity === 'warn').length;

  const counts = {
    people: (state.people || []).length,
    entries: (state.entries || []).length,
    bills: (state.bills || []).length,
    goals: (state.goals || []).length,
    recurring: (state.recurringTemplates || []).length
  };

  let html = '';

  // Status card
  if(issues.length === 0){
    html += `
      <div class="report-card" style="background:linear-gradient(135deg,var(--green),color-mix(in srgb,var(--green) 60%,#000));color:#fff;border:none;">
        <div style="font-size:32px;margin-bottom:8px;">✅</div>
        <div style="font-size:20px;font-weight:800;margin-bottom:4px;">All healthy!</div>
        <div style="font-size:13px;opacity:.9;">No issues found in your data.</div>
      </div>`;
  } else {
    html += `
      <div class="report-card" style="background:linear-gradient(135deg,var(--red),color-mix(in srgb,var(--red) 60%,#000));color:#fff;border:none;">
        <div style="font-size:32px;margin-bottom:8px;">⚠️</div>
        <div style="font-size:20px;font-weight:800;margin-bottom:4px;">${issues.length} issue${issues.length === 1 ? '' : 's'} found</div>
        <div style="font-size:13px;opacity:.9;">${errorCount} error${errorCount === 1 ? '' : 's'} · ${warnCount} warning${warnCount === 1 ? '' : 's'}</div>
      </div>`;
  }

  // Database overview
  html += `
    <div class="report-card">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Database Overview</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">People</div>
          <div style="font-size:18px;font-weight:700;margin-top:3px;">${counts.people}</div>
        </div>
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Entries</div>
          <div style="font-size:18px;font-weight:700;margin-top:3px;">${counts.entries}</div>
        </div>
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Bills</div>
          <div style="font-size:18px;font-weight:700;margin-top:3px;">${counts.bills}</div>
        </div>
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Goals</div>
          <div style="font-size:18px;font-weight:700;margin-top:3px;">${counts.goals}</div>
        </div>
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Recurring</div>
          <div style="font-size:18px;font-weight:700;margin-top:3px;">${counts.recurring}</div>
        </div>
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Total records</div>
          <div style="font-size:18px;font-weight:700;margin-top:3px;">${counts.people + counts.entries + counts.bills + counts.goals + counts.recurring}</div>
        </div>
      </div>
    </div>`;

// Fix actions
const hasDupPeople = issues.some(i => i.title === 'Duplicate person IDs');
const hasWalletMismatch = issues.some(i => i.title === 'Wallet balance mismatch');
if(hasDupPeople || hasWalletMismatch){
  html += `
    <div class="report-card" style="border-left:4px solid var(--amber);">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:10px;">Automatic Repairs</div>
      ${hasDupPeople?`<button class="btn btn-secondary" id="dhFixDup" style="margin-bottom:8px;width:100%;">🧹 Remove Duplicate People</button>`:''}
      ${hasWalletMismatch?`<button class="btn btn-secondary" id="dhFixWallet" style="margin-bottom:8px;width:100%;">💰 Rebase Wallet Ledger</button>`:''}
      <div style="font-size:11px;color:var(--text-2);margin-top:8px;line-height:1.4;">These repairs only touch the flagged records. Your entries and payment history are preserved.</div>
    </div>`;
}

// Issue list
if(issues.length > 0){
  html += `
    <div class="report-card">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Issues</div>
  ${issues.map(i => `
          <div style="padding:12px 0;border-bottom:1px solid var(--border);">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="font-size:16px;">${i.severity === 'error' ? '🔴' : '🟡'}</span>
              <span style="font-size:14px;font-weight:700;">${escapeHtml(i.title)}</span>
            </div>
            <div style="font-size:12px;color:var(--text-2);padding-left:24px;">${escapeHtml(i.detail)}</div>
          </div>`).join('')}
      </div>`;
  }

  // Recurring audit log (last 20 events)
const audit = (state.recurringAuditLog || []).slice(0, 20);
if(audit.length > 0){
  html += `
    <div class="report-card">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Recurring Activity (last ${audit.length})</div>
      ${audit.map(a => {
        const cat = getCat(a.category);
        const isInc = a.type === 'income';
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
            <span style="font-size:16px;">${cat.emoji}</span>
            <div style="min-width:0;flex:1;">
              <div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(a.note || cat.name)}</div>
              <div style="font-size:10px;color:var(--text-2);">Scheduled ${fmtDate(a.scheduledDate)} · Fired ${fmtDate(a.firedAt)}</div>
            </div>
          </div>
          <div style="font-size:13px;font-weight:700;color:${isInc?'var(--green)':'var(--red)'};flex-shrink:0;">
            ${isInc?'+':'-'}${fmt(a.amount)}
          </div>
        </div>`;
      }).join('')}
    </div>`;
}

container.innerHTML = html;

// Wire up fix buttons
const fixDup = document.getElementById('dhFixDup');
if(fixDup) fixDup.addEventListener('click', () => {
  if(!confirm('Remove duplicate people (keeping the first entry of each ID)?\n\nOrphaned transactions and debts will also be cleaned.')) return;
  const removed = removeDuplicatePeople();
  renderDataHealth();
  renderAll();
  toast(`Removed ${removed} duplicate record(s)`);
});

const fixWallet = document.getElementById('dhFixWallet');
if(fixWallet) fixWallet.addEventListener('click', () => {
  if(!confirm('Rebase the wallet ledger to match the current wallet balance?\n\nThis fixes the drift warning without changing your wallet total.')) return;
  repairWalletLedger();
  renderDataHealth();
  toast('Wallet ledger rebased');
});
  }
  
  function openSearchScreen(){
  const ss = document.getElementById('searchScreen');
  if(!ss) return;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  ss.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  const inp = document.getElementById('globalSearchInput');
  if(inp){ inp.value = ''; setTimeout(() => inp.focus(), 100); }
  renderGlobalSearch('');
}
function closeSearchScreen(){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('homeScreen').classList.add('active');
  window.scrollTo(0, 0);
}

function renderGlobalSearch(query){
  const list = document.getElementById('globalSearchList');
  if(!list) return;
  const q = (query || '').toLowerCase().trim();

  if(!q){
    list.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <p>Type to search<br>people, entries, bills, or goals.</p></div>`;
    return;
  }

  // ===== People =====
  const people = (state.people || []).filter(p =>
    p.name.toLowerCase().includes(q) ||
    (p.phone || '').toLowerCase().includes(q) ||
    (p.email || '').toLowerCase().includes(q) ||
    (p.notes || '').toLowerCase().includes(q)
  ).slice(0, 8);

  // ===== Entries =====
  const entries = (state.entries || []).filter(e => {
    const cat = getCat(e.category);
    return (e.note || '').toLowerCase().includes(q) ||
           cat.name.toLowerCase().includes(q) ||
           String(e.amount).includes(q);
  }).slice(0, 8);

  // ===== Bills =====
  const bills = (state.bills || []).filter(b =>
    b.name.toLowerCase().includes(q)
  ).slice(0, 8);

  // ===== Goals =====
  const goals = (state.goals || []).filter(g =>
    g.name.toLowerCase().includes(q)
  ).slice(0, 8);

  const total = people.length + entries.length + bills.length + goals.length;

  if(total === 0){
    list.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
      <p>No matches found.</p></div>`;
    return;
  }

  function section(title, icon, rows){
    if(rows.length === 0) return '';
    return `<div class="day-header"><span>${icon} ${title} (${rows.length})</span></div>${rows.join('')}`;
  }

  const peopleRows = people.map(p => {
    const modeText = p.mode === 'owes_me' ? 'Owes you' : p.mode === 'i_owe' ? 'You owe' : 'Holding';
    const balColor = (p.mode === 'owes_me' && p.balance > 0) || (p.mode === 'i_owe' && p.balance < 0) ? 'value-green' : 'value-red';
    return `<div class="entry-card" data-search-action="person" data-search-id="${p.id}">
      <div class="entry-icon" style="background:color-mix(in srgb,var(--accent) 15%,transparent);color:var(--accent);">👤</div>
      <div class="entry-info">
        <div class="entry-cat">${escapeHtml(p.name)}</div>
        <div class="entry-note">${modeText}</div>
      </div>
      <div class="entry-amount ${balColor}">${fmt(p.balance)}</div>
    </div>`;
  });

  const entryRows = entries.map(e => {
    const cat = getCat(e.category);
    const isInc = e.type === 'income';
    return `<div class="entry-card" data-search-action="entry" data-search-id="${e.id}">
      <div class="entry-icon" style="background:${cat.color}20;color:${cat.color};">${cat.emoji}</div>
      <div class="entry-info">
        <div class="entry-cat">${cat.name}</div>
        <div class="entry-note">${e.note ? escapeHtml(e.note) : (isInc ? 'Income' : 'Expense')} · ${fmtDate(e.date)}</div>
      </div>
      <div class="entry-amount ${isInc ? 'value-green' : 'value-red'}">${isInc ? '+' : '-'}${fmt(e.amount)}</div>
    </div>`;
  });

  const billRows = bills.map(b => {
    const cat = getCat(b.category || 'other_e');
    return `<div class="entry-card" data-search-action="bill" data-search-id="${b.id}">
      <div class="entry-icon" style="background:${cat.color}20;color:${cat.color};">${cat.emoji}</div>
      <div class="entry-info">
        <div class="entry-cat">${escapeHtml(b.name)}</div>
        <div class="entry-note">${b.paid ? '✓ Paid' : 'Due ' + fmtDate(b.dueDate)}</div>
      </div>
      <div class="entry-amount">${fmt(b.amount)}</div>
    </div>`;
  });

  const goalRows = goals.map(g => {
    const pct = Math.min(100, g.current / g.target * 100);
    return `<div class="entry-card" data-search-action="goal" data-search-id="${g.id}">
      <div class="entry-icon" style="background:${(g.color || '#4CAF50')}20;color:${g.color || '#4CAF50'};">${g.emoji || '🎯'}</div>
      <div class="entry-info">
        <div class="entry-cat">${escapeHtml(g.name)}</div>
        <div class="entry-note">${pct.toFixed(0)}% · ${fmt(g.current)} / ${fmt(g.target)}</div>
      </div>
      <div class="entry-amount">${g.completed ? '✓' : ''}</div>
    </div>`;
  });

  list.innerHTML =
    section('People', '👤', peopleRows) +
    section('Transactions', '💸', entryRows) +
    section('Bills', '📄', billRows) +
    section('Goals', '🎯', goalRows);

  // Wire up taps
  list.querySelectorAll('[data-search-action]').forEach(el => {
    el.addEventListener('click', () => {
      const action = el.dataset.searchAction;
      const id = Number(el.dataset.searchId);
      if(action === 'person'){
        closeSearchScreen();
        openDetail(id);
      } else if(action === 'entry'){
        closeSearchScreen();
        openEditEntry(id);
      } else if(action === 'bill'){
        closeSearchScreen();
        openBillsScreen();
      } else if(action === 'goal'){
        closeSearchScreen();
        switchScreen('goalsScreen');
      }
    });
  });
}
  
function openUpcomingScreen(){
  const us = document.getElementById('upcomingScreen');
  if(!us) return;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  us.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  renderUpcoming();
}
function closeUpcomingScreen(){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('homeScreen').classList.add('active');
  window.scrollTo(0, 0);
}
function renderUpcoming(){
  const container = document.getElementById('upcomingList');
  const summaryEl = document.getElementById('upcomingSummary');
  if(!container) return;

  const now = new Date();
  const startToday = startOfDay(now);
  const endToday = endOfDay(now);
  const endWeek = endOfDay(new Date(now.getTime() + 7 * 86400000));

  const items = [];

  (state.bills || []).filter(b => !b.paid).forEach(b => {
    items.push({
      icon: '📄', title: b.name, amount: b.amount, direction: 'out',
      dueDate: b.dueDate, category: getCat(b.category || 'other_e'),
      source: 'bill', sourceId: b.id
    });
  });

  (state.goals || []).filter(g => g.dueDate && !g.completed).forEach(g => {
    items.push({
      icon: g.emoji || '🎯', title: g.name,
      amount: Math.max(g.target - g.current, 0), direction: 'out',
      dueDate: g.dueDate, category: null,
      source: 'goal', sourceId: g.id
    });
  });

  (state.people || []).filter(p => p.dueDate && p.status === 'active' && p.balance !== 0).forEach(p => {
    const isOwed = p.balance > 0;
    items.push({
      icon: '👤',
      title: isOwed ? `${p.name} owes you` : `You owe ${p.name}`,
      amount: Math.abs(p.balance), direction: isOwed ? 'in' : 'out',
      dueDate: p.dueDate, category: null,
      source: 'person', sourceId: p.id
    });
  });

  (state.recurringTemplates || []).filter(t => t.active && t.nextDate).forEach(t => {
    items.push({
      icon: '🔁',
      title: t.type === 'income' ? 'Recurring income' : 'Recurring expense',
      amount: t.amount, direction: t.type === 'income' ? 'in' : 'out',
      dueDate: t.nextDate, category: getCat(t.category),
      source: 'recurring', sourceId: t.id
    });
  });

  const showOverdue = state._upcomingShowOverdue === true;
  const overdueAll = items.filter(i => new Date(i.dueDate) < startToday);
  const filteredItems = showOverdue ? items : items.filter(i => new Date(i.dueDate) >= startToday);

  filteredItems.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

  const next7 = filteredItems.filter(i => {
    const d = new Date(i.dueDate);
    return d >= startToday && d <= endWeek;
  });
  const incoming = next7.filter(i => i.direction === 'in').reduce((s, i) => s + i.amount, 0);
  const outgoing = next7.filter(i => i.direction === 'out').reduce((s, i) => s + i.amount, 0);
  const net = incoming - outgoing;

  if(summaryEl){
    summaryEl.innerHTML = `
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;opacity:.85;font-weight:700;margin-bottom:6px;">Next 7 days</div>
      <div style="font-size:13px;opacity:.9;margin-bottom:12px;">${next7.length} upcoming event${next7.length===1?'':'s'}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div>
          <div style="font-size:10px;opacity:.75;text-transform:uppercase;font-weight:600;">Incoming</div>
          <div style="font-size:18px;font-weight:800;">+${fmt(incoming)}</div>
        </div>
        <div>
          <div style="font-size:10px;opacity:.75;text-transform:uppercase;font-weight:600;">Outgoing</div>
          <div style="font-size:18px;font-weight:800;">-${fmt(outgoing)}</div>
        </div>
      </div>
      <div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,.25);display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:11px;opacity:.85;text-transform:uppercase;font-weight:600;">Net</span>
        <span style="font-size:16px;font-weight:800;">${net>=0?'+':''}${fmt(net)}</span>
      </div>
      ${overdueAll.length > 0 ? `
        <div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,.25);display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:11px;opacity:.85;font-weight:600;">⚠️ ${overdueAll.length} overdue hidden</span>
          <button id="upcomingToggleOverdue" style="background:rgba(255,255,255,.2);color:#fff;border:none;padding:6px 12px;border-radius:8px;font-size:11px;font-weight:600;cursor:pointer;">${showOverdue?'Hide':'Show'}</button>
        </div>` : ''}`;
  }

  if(filteredItems.length === 0){
    container.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
      <p>All clear!<br>No upcoming events.</p></div>`;
    const tog = document.getElementById('upcomingToggleOverdue');
    if(tog) tog.addEventListener('click',()=>{ state._upcomingShowOverdue = !showOverdue; renderUpcoming(); });
    return;
  }

  const buckets = { overdue: [], today: [], tomorrow: [], week: [], later: [] };
  filteredItems.forEach(i => {
    const d = new Date(i.dueDate);
    if(d < startToday) buckets.overdue.push(i);
    else if(d <= endToday) buckets.today.push(i);
    else if(isSameDay(d, new Date(now.getTime() + 86400000))) buckets.tomorrow.push(i);
    else if(d <= endWeek) buckets.week.push(i);
    else buckets.later.push(i);
  });

  function renderItems(arr){
    return arr.map(i => {
      const d = new Date(i.dueDate);
      const isPast = d < now;
      const amountColor = i.direction === 'in' ? 'var(--green)' : 'var(--red)';
      const amountSign = i.direction === 'in' ? '+' : '-';
      const cat = i.category;
      return `<div class="entry-card" data-upcoming-source="${i.source}" data-upcoming-id="${i.sourceId}" style="${isPast ? 'border-left:3px solid var(--red);cursor:pointer;' : 'border-left:3px solid var(--accent);cursor:pointer;'}">
        <div class="entry-icon" style="background:color-mix(in srgb,var(--accent) 15%,transparent);color:var(--accent);font-size:20px;">${i.icon}</div>
        <div class="entry-info">
          <div class="entry-cat">${escapeHtml(i.title)}</div>
          <div class="entry-note" style="color:${isPast?'var(--red)':'var(--text-2)'};">${isPast?'⚠️ Overdue · ':''}${fmtDate(i.dueDate)}${cat?' · '+cat.emoji:''}</div>
        </div>
        <div class="entry-amount" style="color:${amountColor};">${amountSign}${fmt(i.amount)}</div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-2)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:.5;"><polyline points="9 18 15 12 9 6"/></svg>
      </div>`;
    }).join('');
  }

  let html = '';
  if(buckets.overdue.length){
    html += `<div class="day-header"><span style="color:var(--red);">⚠️ Overdue (${buckets.overdue.length})</span></div>${renderItems(buckets.overdue)}`;
  }
  if(buckets.today.length){
    html += `<div class="day-header" style="margin-top:12px;"><span style="color:var(--red);">📅 Today</span></div>${renderItems(buckets.today)}`;
  }
  if(buckets.tomorrow.length){
    html += `<div class="day-header" style="margin-top:12px;"><span>📅 Tomorrow</span></div>${renderItems(buckets.tomorrow)}`;
  }
  if(buckets.week.length){
    html += `<div class="day-header" style="margin-top:12px;"><span>📅 This week</span></div>${renderItems(buckets.week)}`;
  }
  if(buckets.later.length){
    html += `<div class="day-header" style="margin-top:12px;"><span>📅 Later</span></div>${renderItems(buckets.later)}`;
  }

  container.innerHTML = html;

  const tog = document.getElementById('upcomingToggleOverdue');
  if(tog) tog.addEventListener('click',()=>{ state._upcomingShowOverdue = !showOverdue; renderUpcoming(); });

  container.querySelectorAll('[data-upcoming-source]').forEach(el => {
    el.addEventListener('click', () => {
      const src = el.dataset.upcomingSource;
      const id = Number(el.dataset.upcomingId);
      if(src === 'bill'){
        closeUpcomingScreen();
        openBillsScreen();
      } else if(src === 'goal'){
        closeUpcomingScreen();
        switchScreen('goalsScreen');
        setTimeout(() => openGoalHistorySheet(id), 200);
      } else if(src === 'person'){
        closeUpcomingScreen();
        openDetail(id);
      } else if(src === 'recurring'){
        toast('Recurring — manage in Settings');
      }
    });
  });
}

    let reportDate = new Date();

function buildMonthlyReport(date){
  const y = date.getFullYear();
  const m = date.getMonth();
  const ms = new Date(y, m, 1);
  const me = new Date(y, m + 1, 0, 23, 59, 59, 999);
  const now = new Date();
  const isCurrentMonth = (y === now.getFullYear() && m === now.getMonth());

  const monthEntries = state.entries.filter(e => {
    const d = new Date(e.date);
    return d >= ms && d <= me;
  });
  const incomeEntries = monthEntries.filter(e => e.type === 'income');
  const expenseEntries = monthEntries.filter(e => e.type === 'expense');
  const totalIncome = incomeEntries.reduce((s, e) => s + e.amount, 0);
  const totalExpense = expenseEntries.reduce((s, e) => s + e.amount, 0);
  const net = totalIncome - totalExpense;

  const incomeByCat = {};
  incomeEntries.forEach(e => { incomeByCat[e.category] = (incomeByCat[e.category] || 0) + e.amount; });
  const incomeCats = Object.entries(incomeByCat).map(([id, total]) => ({ cat: getCat(id), total })).sort((a, b) => b.total - a.total);

  const expenseByCat = {};
  expenseEntries.forEach(e => { expenseByCat[e.category] = (expenseByCat[e.category] || 0) + e.amount; });
  const expenseCats = Object.entries(expenseByCat).map(([id, total]) => ({ cat: getCat(id), total })).sort((a, b) => b.total - a.total);

  // Structured debt activity
  let debtReceived = 0, debtPaid = 0;
  (state.debts || []).forEach(d => {
    d.payments.forEach(p => {
      if(p.reversed) return;
      const pd = new Date(p.date);
      if(pd < ms || pd > me) return;
      if(p.cashDirection === 'in') debtReceived += p.amount;
      else debtPaid += p.amount;
    });
  });

  // Savings contributions
  const savingsContrib = (state.savingsContributions || []).filter(c => {
    const d = new Date(c.date);
    return d >= ms && d <= me;
  }).reduce((s, c) => s + c.amount, 0);

  // Budget vs actual
  const budgets = state.settings.budgets || {};
  const budgetRows = Object.keys(budgets).map(catId => ({
    cat: getCat(catId),
    limit: budgets[catId],
    spent: expenseByCat[catId] || 0
  }));

  const currentWallet = state.settings.walletBalance;
  const startingWallet = isCurrentMonth ? (currentWallet - net) : null;
  const endingWallet = isCurrentMonth ? currentWallet : null;

  return {
    monthLabel: ms.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    ms, me, isCurrentMonth, isFutureMonth: ms > now,
    totalIncome, totalExpense, net,
    incomeCats, expenseCats, budgetRows,
    debtReceived, debtPaid, savingsContrib,
    startingWallet, endingWallet,
    entryCount: monthEntries.length,
    avgDailyExpense: totalExpense / Math.max(me.getDate(), 1)
  };
}

function openReportScreen(){
  const rs = document.getElementById('reportScreen');
  if(!rs) return;
  reportDate = new Date();
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  rs.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  window.scrollTo(0, 0);
  renderReport();
}
function closeReportScreen(){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('statsScreen').classList.add('active');
  window.scrollTo(0, 0);
}

function renderReport(){
  const container = document.getElementById('reportContainer');
  const labelEl = document.getElementById('reportMonthLabel');
  if(!container) return;

  const report = buildMonthlyReport(reportDate);
  const y = report.ms.getFullYear();
  const m = report.ms.getMonth();
  const ms = report.ms;
  const me = report.me;
  const now = new Date();
  const isCurrentMonth = report.isCurrentMonth;
  const isFutureMonth = report.isFutureMonth;

  if(labelEl){
    labelEl.textContent = ms.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

// Destructure from report
const totalIncome = report.totalIncome;
const totalExpense = report.totalExpense;
const net = report.net;
const incomeCats = report.incomeCats;
const expenseCats = report.expenseCats;
const startingWallet = report.startingWallet;
const endingWallet = report.endingWallet;
const monthEntries = state.entries.filter(e => {
  const d = new Date(e.date);
  return d >= report.ms && d <= report.me;
});
  if(isFutureMonth){
    container.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
      <p>Future month.<br>No data yet.</p></div>`;
    return;
  }

  if(monthEntries.length === 0){
    container.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
      <p>No activity this month.</p></div>`;
    return;
  }

  // Build HTML
  let html = '';

  // Starting position
  if(startingWallet !== null){
    html += `
      <div class="report-card">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:8px;">Starting Position</div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:14px;">💵 Wallet (Cash)</span>
          <span style="font-size:18px;font-weight:800;">${fmt(startingWallet)}</span>
        </div>
      </div>`;
  }

  // Income section
  html += `
    <div class="report-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">Income</div>
        <div style="font-size:16px;font-weight:800;color:var(--green);">+${fmt(totalIncome)}</div>
      </div>`;
  if(incomeCats.length === 0){
    html += `<div style="font-size:12px;color:var(--text-2);text-align:center;padding:8px;">No income this month</div>`;
  } else {
    html += incomeCats.map(c => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">${c.cat.emoji} ${escapeHtml(c.cat.name)}</span>
        <span style="font-size:13px;font-weight:600;color:var(--green);">+${fmt(c.total)}</span>
      </div>`).join('');
  }
  html += `</div>`;

  // Expense section
  html += `
    <div class="report-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;">Expenses</div>
        <div style="font-size:16px;font-weight:800;color:var(--red);">-${fmt(totalExpense)}</div>
      </div>`;
  if(expenseCats.length === 0){
    html += `<div style="font-size:12px;color:var(--text-2);text-align:center;padding:8px;">No expenses this month</div>`;
  } else {
    html += expenseCats.map(c => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid var(--border);">
        <span style="font-size:13px;">${c.cat.emoji} ${escapeHtml(c.cat.name)}</span>
        <span style="font-size:13px;font-weight:600;color:var(--red);">-${fmt(c.total)}</span>
      </div>`).join('');
  }
  html += `</div>`;

  // Net flow
  html += `
    <div class="report-card" style="background:linear-gradient(135deg,${net >= 0 ? 'var(--green)' : 'var(--red)'},color-mix(in srgb,${net >= 0 ? 'var(--green)' : 'var(--red)'} 60%,#000));color:#fff;border:none;">
      <div style="font-size:12px;opacity:.85;text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:6px;">Net Cash Flow</div>
      <div style="font-size:26px;font-weight:800;letter-spacing:-.5px;">${net >= 0 ? '+' : ''}${fmt(net)}</div>
      <div style="font-size:11px;opacity:.85;margin-top:4px;">${net >= 0 ? 'Saved this month' : 'Overspent this month'}</div>
    </div>`;

  // Ending position
  if(endingWallet !== null){
    html += `
      <div class="report-card">
        <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:8px;">Ending Position</div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:14px;">💵 Wallet (Cash)</span>
          <span style="font-size:18px;font-weight:800;">${fmt(endingWallet)}</span>
        </div>
      </div>`;
  }

  // Quick stats
  html += `
    <div class="report-card">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Quick Stats</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Entries</div>
          <div style="font-size:16px;font-weight:700;margin-top:3px;">${monthEntries.length}</div>
        </div>
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Avg Daily Exp</div>
          <div style="font-size:16px;font-weight:700;margin-top:3px;">${fmt(totalExpense / Math.max(me.getDate(), 1))}</div>
        </div>
        <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
          <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Top Expense</div>
          <div style="font-size:14px;font-weight:700;margin-top:3px;">${expenseCats[0] ? expenseCats[0].cat.emoji + ' ' + expenseCats[0].cat.name : '—'}</div>
        </div>
              <div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;">
        <div style="font-size:10px;color:var(--text-2);text-transform:uppercase;font-weight:600;">Top Income</div>
        <div style="font-size:14px;font-weight:700;margin-top:3px;">${incomeCats[0] ? incomeCats[0].cat.emoji + ' ' + incomeCats[0].cat.name : '—'}</div>
      </div>
    </div>
  </div>`;

// Debt & Savings activity (parity with shared report)
if(report.debtReceived > 0 || report.debtPaid > 0 || report.savingsContrib > 0){
  html += `
    <div class="report-card">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Debt & Savings Activity</div>
      ${report.debtReceived > 0 ? `
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);">
          <span style="font-size:13px;">💵 Debt collected</span>
          <span style="font-size:13px;font-weight:600;color:var(--green);">+${fmt(report.debtReceived)}</span>
        </div>` : ''}
      ${report.debtPaid > 0 ? `
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);">
          <span style="font-size:13px;">💸 Debt repaid</span>
          <span style="font-size:13px;font-weight:600;color:var(--red);">-${fmt(report.debtPaid)}</span>
        </div>` : ''}
      ${report.savingsContrib > 0 ? `
        <div style="display:flex;justify-content:space-between;padding:8px 0;">
          <span style="font-size:13px;">🎯 Savings contributions</span>
          <span style="font-size:13px;font-weight:600;color:var(--accent);">${fmt(report.savingsContrib)}</span>
        </div>` : ''}
    </div>`;
}

// Budget vs Actual
if(report.budgetRows.length > 0){
  html += `
    <div class="report-card">
      <div style="font-size:12px;color:var(--text-2);text-transform:uppercase;font-weight:700;letter-spacing:.8px;margin-bottom:12px;">Budget vs Actual</div>
      ${report.budgetRows.map(b => {
        const pct = b.limit > 0 ? Math.min(100, (b.spent / b.limit) * 100) : 0;
        const over = b.spent > b.limit;
        return `<div style="padding:8px 0;border-bottom:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;">
            <span>${b.cat.emoji} ${escapeHtml(b.cat.name)}</span>
            <span style="font-weight:600;color:${over?'var(--red)':'var(--text-2)'};">${fmt(b.spent)} / ${fmt(b.limit)}</span>
          </div>
          <div class="budget-bar"><div class="budget-fill" style="width:${pct}%;background:${over?'var(--red)':'var(--accent)'};"></div></div>
        </div>`;
      }).join('')}
    </div>`;
   }

  container.innerHTML = html;
}
  
function openBillsScreen(){
  const bs = document.getElementById('billsScreen');
  if(!bs) return;
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  bs.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
  window.scrollTo(0,0);
  renderBillsScreen();
}
function closeBillsScreen(){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById('txnScreen').classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>
    n.classList.toggle('active', n.dataset.screen==='txnScreen'));
  window.scrollTo(0,0);
}
    /* ===== HISTORY PAGE ===== */
function openHistory(){
  const hs = document.getElementById('historyScreen');
  if(!hs) return;
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  hs.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
  window.scrollTo(0,0);
  renderHistory();
}
function closeHistory(){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById('txnScreen').classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>
    n.classList.toggle('active', n.dataset.screen==='txnScreen'));
  window.scrollTo(0,0);
}
const hBack = document.getElementById('historyBack');
if(hBack) hBack.addEventListener('click', closeHistory);
const dhBack = document.getElementById('dataHealthBack');
if(dhBack) dhBack.addEventListener('click', closeDataHealthScreen);

const dhBtn = document.getElementById('dataHealthBtn');
if(dhBtn) dhBtn.addEventListener('click', openDataHealthScreen);

const dhRescan = document.getElementById('dataHealthRescan');
if(dhRescan) dhRescan.addEventListener('click', renderDataHealth);

  const sBack = document.getElementById('searchBack');
if(sBack) sBack.addEventListener('click', closeSearchScreen);
/* ===== PHASE 4B BACK BUTTONS ===== */
const whatIfBackBtn = document.getElementById('whatIfBack');
if(whatIfBackBtn) whatIfBackBtn.addEventListener('click', closeWhatIfScreen);

const timelineBackBtn = document.getElementById('timelineBack');
if(timelineBackBtn) timelineBackBtn.addEventListener('click', closeTimelineScreen);
const sBtn = document.getElementById('searchBtn');
if(sBtn) sBtn.addEventListener('click', openSearchScreen);

const sInp = document.getElementById('globalSearchInput');
if(sInp) sInp.addEventListener('input', (e) => renderGlobalSearch(e.target.value));

  const upBack = document.getElementById('upcomingBack');
if(upBack) upBack.addEventListener('click', closeUpcomingScreen);

const upBtn = document.getElementById('upcomingBtn');
if(upBtn) upBtn.addEventListener('click', openUpcomingScreen);
const rptBack = document.getElementById('reportBack');
if(rptBack) rptBack.addEventListener('click', closeReportScreen);

const rptBtn = document.getElementById('reportBtn');
if(rptBtn) rptBtn.addEventListener('click', openReportScreen);

const rptPrev = document.getElementById('reportPrev');
if(rptPrev) rptPrev.addEventListener('click', () => {
  reportDate = new Date(reportDate.getFullYear(), reportDate.getMonth() - 1, 1);
  renderReport();
});

const rptNext = document.getElementById('reportNext');
if(rptNext) rptNext.addEventListener('click', () => {
  reportDate = new Date(reportDate.getFullYear(), reportDate.getMonth() + 1, 1);
  renderReport();
});

const rptShare = document.getElementById('reportShareBtn');
if(rptShare) rptShare.addEventListener('click', () => {
  const r = buildMonthlyReport(reportDate);
  const lines = [];
  lines.push(`📊 Kwacha Report · ${r.monthLabel}`);
  lines.push('');
  if(r.startingWallet !== null) lines.push(`Opening position: ${fmt(r.startingWallet)}`);
  lines.push('');
  lines.push(`💰 Income: +${fmt(r.totalIncome)}`);
  if(r.incomeCats.length > 0){
    r.incomeCats.forEach(c => lines.push(`   ${c.cat.emoji} ${c.cat.name}: ${fmt(c.total)}`));
  }
  lines.push('');
  lines.push(`💸 Expenses: -${fmt(r.totalExpense)}`);
  if(r.expenseCats.length > 0){
    r.expenseCats.forEach(c => lines.push(`   ${c.cat.emoji} ${c.cat.name}: ${fmt(c.total)}`));
  }
  lines.push('');
  lines.push(`📈 Net: ${r.net >= 0 ? '+' : ''}${fmt(r.net)}`);
  lines.push('');
  if(r.debtReceived > 0 || r.debtPaid > 0 || r.savingsContrib > 0){
    lines.push('— Debt & Savings —');
    if(r.debtReceived > 0) lines.push(`💵 Debt collected: +${fmt(r.debtReceived)}`);
    if(r.debtPaid > 0) lines.push(`💸 Debt repaid: -${fmt(r.debtPaid)}`);
    if(r.savingsContrib > 0) lines.push(`🎯 Savings contributions: ${fmt(r.savingsContrib)}`);
    lines.push('');
  }
  if(r.budgetRows.length > 0){
    lines.push('— Budget vs Actual —');
    r.budgetRows.forEach(b => {
      const over = b.spent > b.limit ? ' ⚠️' : '';
      lines.push(`${b.cat.emoji} ${b.cat.name}: ${fmt(b.spent)} / ${fmt(b.limit)}${over}`);
    });
    lines.push('');
  }
  if(r.endingWallet !== null) lines.push(`Closing position: ${fmt(r.endingWallet)}`);

  const text = lines.join('\n');
  if(navigator.share){ navigator.share({ title: 'Kwacha Report', text }).catch(()=>{}); }
  else { navigator.clipboard.writeText(text).then(() => toast('Report copied to clipboard')); }
});
  
  const bBack = document.getElementById('billsBack');
if(bBack) bBack.addEventListener('click', closeBillsScreen);

const bAdd = document.getElementById('billsAddBtn');
if(bAdd) bAdd.addEventListener('click', openAddBillSheet);

const bfc = document.getElementById('billsFilterChips');
if(bfc) bfc.addEventListener('click',(e)=>{
  const chip = e.target.closest('.chip'); if(!chip) return;
  bfc.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
  chip.classList.add('active');
  billsScreenFilter = chip.dataset.bfilter;
  renderBillsScreen();
});
// Bills button → jump to History with Bills filter active
const obBtn = document.getElementById('openBillsBtn');
if(obBtn) obBtn.addEventListener('click', () => {
  billsScreenFilter = 'pending';
  openBillsScreen();
  const bfc = document.getElementById('billsFilterChips');
  if(bfc) bfc.querySelectorAll('.chip').forEach(c=>c.classList.toggle('active', c.dataset.bfilter==='pending'));
});
const mhBtn = document.getElementById('moneyHistoryBtn');
if(mhBtn) mhBtn.addEventListener('click', openHistory);

// History date chips
const hdc = document.getElementById('histDateChips');
if(hdc) hdc.addEventListener('click',(e)=>{
  const chip = e.target.closest('.chip'); if(!chip) return;
  hdc.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
  chip.classList.add('active');
  historyDateFilter = chip.dataset.hdate;
  renderHistory();
});

// History type chips
const htc = document.getElementById('histTypeChips');
if(htc) htc.addEventListener('click',(e)=>{
  const chip = e.target.closest('.chip'); if(!chip) return;
  htc.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
  chip.classList.add('active');
  historyTypeFilter = chip.dataset.htype;
  renderHistory();
});

// History search
const hs = document.getElementById('histSearch');
if(hs) hs.addEventListener('input',(e)=>{
  historyQuery = e.target.value.toLowerCase().trim();
  renderHistory();
});
  /* ===== HOME CARD TAP HANDLERS ===== */
(function(){
  const gc = document.getElementById('homeGoalsCard');
  if(gc) gc.addEventListener('click', () => switchScreen('goalsScreen'));
  const pc = document.getElementById('homePeopleCard');
  if(pc) pc.addEventListener('click', () => switchScreen('peopleScreen'));
})();
// Net Worth screen wiring
const nwBtn = document.getElementById('netWorthBack');
if(nwBtn) nwBtn.addEventListener('click', closeNetWorthScreen);
const nwSnap = document.getElementById('netWorthSnapshot');
if(nwSnap) nwSnap.addEventListener('click', () => {
  const nw = computeNetWorth();
  if(!state.netWorthHistory) state.netWorthHistory = [];
  state.netWorthHistory.push({ date: new Date().toISOString(), net: nw.net, assets: nw.assets, liabilities: nw.liabilities });
  if(state.netWorthHistory.length > 60) state.netWorthHistory = state.netWorthHistory.slice(-60);
  saveState();
  renderNetWorth();
  hapticSuccess();
  toast('Snapshot saved');
});
// Paste SMS wiring
const pasteSMSBtn = document.getElementById('openPasteSMSBtn');
if(pasteSMSBtn) pasteSMSBtn.addEventListener('click', openPasteSMSSheet);
// Forecast screen wiring
const fcBack = document.getElementById('forecastBack');
if(fcBack) fcBack.addEventListener('click', closeForecastScreen);
const fcTabs = document.getElementById('forecastTabs');
if(fcTabs) fcTabs.addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'); if(!chip) return;
  fcTabs.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  currentForecastTab = chip.dataset.ftab;
  renderForecastScreen();
});
// Challenges screen wiring
const chBack = document.getElementById('challengesBack');
if(chBack) chBack.addEventListener('click', closeChallengesScreen);
const chAdd = document.getElementById('challengesAddBtn');
if(chAdd) chAdd.addEventListener('click', openChallengeTemplatesSheet);
const chChips = document.getElementById('challengesFilterChips');
if(chChips) chChips.addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'); if(!chip) return;
  chChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  currentChallengeFilter = chip.dataset.cfilter;
  renderChallengesScreen();
});
const challengesChip = document.getElementById('openChallengesChip');
if(challengesChip) challengesChip.addEventListener('click', openChallengesScreen);
renderAll();
// Show onboarding on very first launch
if(shouldShowOnboarding()){
  showOnboarding();
}
updatePinDots();
  
  /* ===== PULL TO REFRESH ===== */
(function(){
  let startY = 0;
  let pullDist = 0;
  let isPulling = false;
  let indicator = null;

  function createIndicator(){
    const el = document.createElement('div');
    el.id = 'pullIndicator';
    el.style.cssText = 'position:fixed;top:0;left:50%;transform:translate(-50%,-60px);z-index:9998;width:44px;height:44px;border-radius:50%;background:var(--surface);box-shadow:0 4px 16px rgba(0,0,0,.15);display:flex;align-items:center;justify-content:center;color:var(--accent);transition:transform .2s ease;pointer-events:none;';
    el.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>';
    document.body.appendChild(el);
    return el;
  }

  function handleStart(e){
    const target = e.target;
    if(target.closest('.sheet') || target.closest('.overlay') || target.closest('input') || target.closest('textarea')) return;
    if(window.scrollY > 5) return;
    if(document.querySelector('.sheet')) return;
    startY = e.touches ? e.touches[0].clientY : e.clientY;
    pullDist = 0;
    isPulling = false;
  }

  function handleMove(e){
    if(!startY) return;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    pullDist = y - startY;
    if(pullDist > 40 && pullDist < 220 && window.scrollY <= 5){
      if(!isPulling){
        isPulling = true;
        if(!indicator) indicator = createIndicator();
      }
      const offset = Math.min(pullDist - 130, 20);
      indicator.style.transform = `translate(-50%, ${offset}px)`;
    }
  }

  function handleEnd(){
    if(!isPulling){
      startY = 0;
      return;
    }
    if(pullDist > 150){
      if(indicator){
        indicator.style.transform = 'translate(-50%, 20px)';
      }
      setTimeout(() => {
        if(indicator) indicator.style.transform = 'translate(-50%, -60px)';
        // Refresh cycle
        saveState();
        applyTheme();
        renderAll();
        
        if(document.getElementById('statsScreen')?.classList.contains('active')) renderStats();
        if(document.getElementById('timelineScreen')?.classList.contains('active')) renderTimeline();
        if(document.getElementById('dataHealthScreen')?.classList.contains('active')) renderDataHealth();
        processBudgetRollover();
        checkBillReminders();
        checkOverdueReminders();
        toast('Refreshed');
      }, 300);
    } else if(indicator){
      indicator.style.transform = 'translate(-50%, -60px)';
    }
    startY = 0;
    pullDist = 0;
    isPulling = false;
  }

  document.addEventListener('touchstart', handleStart, { passive: true });
  document.addEventListener('touchmove', handleMove, { passive: true });
  document.addEventListener('touchend', handleEnd);
  document.addEventListener('touchcancel', handleEnd);
})();
/* ===== SWIPE LEFT/RIGHT TO SWITCH TABS ===== */
(function(){
  const TAB_ORDER = ['homeScreen', 'peopleScreen', 'txnScreen', 'goalsScreen', 'statsScreen', 'settingsScreen'];
  // Screens where tab-swipe is disabled (sub-pages, or have their own swipe)
  const BLOCKED_SCREENS = new Set([
    'peopleScreen',       // has swipe-to-settle/delete on cards
    'detailScreen', 'historyScreen', 'billsScreen', 'reportScreen',
    'upcomingScreen', 'searchScreen', 'dataHealthScreen',
    'whatIfScreen', 'timelineScreen'
  ]);

  let startX = 0, startY = 0;
  let tracking = false;
  let isHorizontal = null; // null = undecided, true = horizontal swipe, false = vertical
  const MIN_DX = 40;       // px required for a swipe
  const MAX_DY = 90;       // if vertical movement exceeds this, abort

  function getActiveScreen(){
    const el = document.querySelector('.screen.active');
    return el ? el.id : null;
  }

  function getCurrentTabIndex(){
    const active = getActiveScreen();
    return TAB_ORDER.indexOf(active);
  }

  function handleStart(e){
    // Block if any sheet/overlay is open
    if(document.querySelector('.sheet') || document.querySelector('.overlay')) return;
    // Block if the touch starts on an element with its own horizontal swipe
    const t = e.touches ? e.touches[0] : e;
    const target = e.target;
    if(target.closest('.agent-card') || target.closest('.person-wrap')) return;
    if(target.closest('input, textarea, select, .chips-scroll, .donut-container, svg')) return;

    const active = getActiveScreen();
    if(!active || BLOCKED_SCREENS.has(active)) return;

    startX = t.clientX;
    startY = t.clientY;
    tracking = true;
    isHorizontal = null;
  }

  function handleMove(e){
    if(!tracking) return;
    const t = e.touches ? e.touches[0] : e;
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;

    // If vertical dominates early, abort tracking (user is scrolling)
    if(isHorizontal === null){
      if(Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)){
        isHorizontal = false;
        tracking = false;
        return;
      }
      if(Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)){
        isHorizontal = true;
      }
    }
  }

  function handleEnd(e){
    if(!tracking || !isHorizontal) { tracking = false; isHorizontal = null; return; }
    const t = (e.changedTouches ? e.changedTouches[0] : e);
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;

    if(Math.abs(dy) > MAX_DY) { tracking = false; isHorizontal = null; return; }
    if(Math.abs(dx) < MIN_DX) { tracking = false; isHorizontal = null; return; }

    const idx = getCurrentTabIndex();
    if(idx < 0) { tracking = false; isHorizontal = null; return; }

    // Swipe LEFT (dx < 0) → next tab. Swipe RIGHT (dx > 0) → previous tab.
    let nextIdx;
    if(dx < 0) nextIdx = Math.min(idx + 1, TAB_ORDER.length - 1);
    else nextIdx = Math.max(idx - 1, 0);

    if(nextIdx !== idx){
      exitSelectionMode && exitSelectionMode();
      switchScreen(TAB_ORDER[nextIdx]);
    }

    tracking = false;
    isHorizontal = null;
  }

  document.addEventListener('touchstart', handleStart, { passive: true });
  document.addEventListener('touchmove', handleMove, { passive: true });
  document.addEventListener('touchend', handleEnd);
  document.addEventListener('touchcancel', handleEnd);
})();
/* ===== ANDROID HARDWARE BACK BUTTON ===== */
let backPressCount = 0;
let backPressTimer = null;

function handleAndroidBack(){
  // 1. If any modal/sheet is open, close it first
  const openOverlay = document.querySelector('.overlay');
  if(openOverlay){ openOverlay.remove(); return; }

  const active = document.querySelector('.screen.active');
  if(!active) return;
  const id = active.id;

  // 2. Sub-pages → return to previous
  if(id === 'historyScreen'){ closeHistory(); return; }
if(id === 'billsScreen'){ closeBillsScreen(); return; }
if(id === 'reportScreen'){ closeReportScreen(); return; }
if(id === 'upcomingScreen'){ closeUpcomingScreen(); return; }
if(id === 'searchScreen'){ closeSearchScreen(); return; }
if(id === 'dataHealthScreen'){ closeDataHealthScreen(); return; }
if(id === 'whatIfScreen'){ closeWhatIfScreen(); return; }
if(id === 'timelineScreen'){ closeTimelineScreen(); return; }
  if(id === 'detailScreen'){ closeDetail(); return; }

  // 3. Any main tab that's not Home → go Home
  if(id !== 'homeScreen'){
    switchScreen('homeScreen');
    return;
  }

  // 4. On Home → double-tap to exit
  if(backPressCount === 0){
    backPressCount = 1;
    toast('Tap back again to exit');
    clearTimeout(backPressTimer);
    backPressTimer = setTimeout(()=>{ backPressCount = 0; }, 2000);
  } else {
    clearTimeout(backPressTimer);
    backPressCount = 0;
    const CapApp = window.Capacitor?.Plugins?.App;
    if(CapApp && CapApp.exitApp){ CapApp.exitApp(); }
    else if(window.navigator && window.navigator.app && window.navigator.app.exitApp){
      window.navigator.app.exitApp();
    }
  }
}

(function(){
  const CapApp = window.Capacitor?.Plugins?.App;
  if(CapApp && CapApp.addListener){
    CapApp.addListener('backButton', handleAndroidBack);
    console.log('Back button listener registered');
  }
})();
