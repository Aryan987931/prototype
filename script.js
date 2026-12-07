/* ===== FitStreak – app logic (no frameworks, data saved in your browser) ===== */
'use strict';

// ---------- Settings you can change ----------
const ALERT_MESSAGE = "You're Still Sleeping? Your Goals Are Pending, Wakee Uppp!";
const ALERT_EVERY_MIN = 30;      // how often the warning repeats while the page is open
const XP_DAILY = 2;              // XP for completing a daily goal
const XP_WEEKLY = 5;             // XP for completing a weekly goal
const XP_PER_LEVEL = 10;         // every 10 XP = +1 level
const EMOJIS = ['🏃','🚴','🏋️','🧘','🏊','🚶','⚽','📚','💧','🥗','😴','🎯'];
const STORE_KEY = 'fitstreak_v1';

// ---------- State ----------
let state = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && s.activities) return s;
  } catch (e) {}
  return { activities: [], logs: [], awards: {}, xp: 0 };
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const dateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function weekStartStr(d = new Date()) {           // week runs Monday → Sunday
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return dateStr(x);
}
const fmtDate = (str) => new Date(str + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const level = () => Math.floor(state.xp / XP_PER_LEVEL) + 1;

function minsToday(id) {
  const t = dateStr();
  return state.logs.filter((l) => l.actId === id && l.date === t).reduce((a, l) => a + l.mins, 0);
}
function minsWeek(id) {
  const w = weekStartStr();
  return state.logs.filter((l) => l.actId === id && l.date >= w).reduce((a, l) => a + l.mins, 0);
}
function minsTotal(id) { return state.logs.filter((l) => l.actId === id).reduce((a, l) => a + l.mins, 0); }
function dailyHits(id) {
  const a = state.activities.find((x) => x.id === id); if (!a) return 0;
  const per = {};
  state.logs.filter((l) => l.actId === id).forEach((l) => (per[l.date] = (per[l.date] || 0) + l.mins));
  return Object.values(per).filter((m) => m >= a.daily).length;
}
function streak() {
  const days = new Set(state.logs.map((l) => l.date));
  let d = new Date(); let n = 0;
  if (!days.has(dateStr(d))) d.setDate(d.getDate() - 1);   // today not done yet? streak still alive until midnight
  while (days.has(dateStr(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------- Toast ----------
let toastTimer;
function toast(msg, warn = false) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast show' + (warn ? ' warn' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), 3800);
}

// ---------- Navigation ----------
function show(view) {
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  window.scrollTo({ top: 0 });
  renderAll();
}
document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));

// ---------- 1. Add activity ----------
$('emojiRow').innerHTML = EMOJIS.map((e) => `<button type="button" aria-label="Add ${e}">${e}</button>`).join('');
$('emojiRow').addEventListener('click', (e) => {
  if (e.target.tagName === 'BUTTON') {
    const i = $('aName'); i.value = (e.target.textContent + ' ' + i.value).trimEnd() + (i.value ? '' : ' ');
    i.focus();
  }
});
$('addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('aName').value.trim();
  const daily = parseInt($('aDaily').value, 10);
  const weekly = parseInt($('aWeekly').value, 10);
  const err = $('addError'); err.textContent = '';
  if (!name) return (err.textContent = 'Give your activity a name.');
  if (!(daily > 0) || !(weekly > 0)) return (err.textContent = 'Enter daily and weekly goals in minutes.');
  if (weekly < daily) return (err.textContent = 'Weekly goal should be at least as big as the daily goal.');
  if (state.activities.some((a) => a.name.toLowerCase() === name.toLowerCase())) return (err.textContent = 'You already track an activity with this name.');
  state.activities.push({ id: uid(), name, daily, weekly, desc: $('aDesc').value.trim(), created: dateStr() });
  save();
  $('addForm').reset();
  toast('Activity added ✨ Time to start your streak!');
  show('daily');
});

// ---------- 2. Daily tracker ----------
function renderDaily() {
  $('todayLabel').textContent = fmtDate(dateStr());
  const q = $('search').value.trim().toLowerCase();
  const list = state.activities.filter((a) => a.name.toLowerCase().includes(q));
  const box = $('dailyList');
  if (!state.activities.length) {
    box.innerHTML = `<div class="empty"><span class="big">🌹</span>No activities yet.<br>Add your first one to begin your streak.<br><button data-go="add">Add activity</button></div>`;
  } else if (!list.length) {
    box.innerHTML = `<div class="empty"><span class="big">🔍</span>No activity matches “${esc(q)}”.</div>`;
  } else {
    box.innerHTML = list.map((a) => {
      const d = minsToday(a.id), pct = Math.min(100, Math.round((d / a.daily) * 100));
      return `<div class="act ${d >= a.daily ? 'done' : ''}">
        <div class="act-main">
          <div class="act-name">${esc(a.name)}</div>
          <div class="act-meta">${d} / ${a.daily} mins today ${d >= a.daily ? '· ✅ goal done' : ''}</div>
          <div class="bar"><div style="width:${pct}%"></div></div>
        </div>
        <button class="upd-btn" data-update="${a.id}">Update</button>
      </div>`;
    }).join('');
  }
  checkSleepAlert(false);
}
$('search').addEventListener('input', renderDaily);
document.addEventListener('click', (e) => {
  const u = e.target.closest('[data-update]'); if (u) openUpdate(u.dataset.update);
  const g = e.target.closest('[data-go]'); if (g) show(g.dataset.go);
});

// Update modal
let currentId = null;
function openUpdate(id) {
  const a = state.activities.find((x) => x.id === id); if (!a) return;
  currentId = id;
  $('uTitle').textContent = a.name;
  $('uTime').value = ''; $('uError').textContent = '';
  $('uDesc').textContent = a.desc || 'No description added.';
  refreshModal();
  $('updateModal').hidden = false;
  setTimeout(() => $('uTime').focus(), 250);
}
function refreshModal() {
  const a = state.activities.find((x) => x.id === currentId); if (!a) return;
  const d = minsToday(a.id), w = minsWeek(a.id);
  $('uDone').textContent = d; $('uGoal').textContent = a.daily;
  $('uBar').style.width = Math.min(100, (d / a.daily) * 100) + '%';
  const full = w >= a.weekly;
  $('uExtraBlock').hidden = !full;           // only visible once the weekly goal is complete
  $('uExtra').textContent = Math.max(0, w - a.weekly);
}
$('quickMins').addEventListener('click', (e) => {
  const m = e.target.dataset.m; if (!m) return;
  $('uTime').value = (parseInt($('uTime').value, 10) || 0) + parseInt(m, 10);
});
$('uSubmit').addEventListener('click', submitUpdate);
$('uTime').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitUpdate(); });

function submitUpdate() {
  const a = state.activities.find((x) => x.id === currentId); if (!a) return;
  const mins = parseInt($('uTime').value, 10);
  if (!(mins > 0)) return ($('uError').textContent = 'Enter the minutes you completed.');
  const beforeLevel = level();
  const dBefore = minsToday(a.id), wBefore = minsWeek(a.id);
  const today = dateStr(), wk = weekStartStr();
  const now = new Date();
  const entry = { id: uid(), actId: a.id, actName: a.name, mins, date: today, time: `${pad(now.getHours())}:${pad(now.getMinutes())}`, xp: 0, extra: wBefore >= a.weekly };
  state.logs.push(entry);

  const dAfter = dBefore + mins, wAfter = wBefore + mins;
  const msgs = [];
  const dKey = `d:${a.id}:${today}`, wKey = `w:${a.id}:${wk}`;
  if (dAfter >= a.daily && !state.awards[dKey]) { state.awards[dKey] = true; entry.xp += XP_DAILY; msgs.push(`Daily goal done +${XP_DAILY} XP`); }
  if (wAfter >= a.weekly && !state.awards[wKey]) { state.awards[wKey] = true; entry.xp += XP_WEEKLY; msgs.push(`Weekly goal done +${XP_WEEKLY} XP`); }
  state.xp += entry.xp;
  save();

  $('updateModal').hidden = true;
  let text = `+${mins} mins added to ${a.name}`;
  if (msgs.length) text += ' · 🎉 ' + msgs.join(' · ');
  if (level() > beforeLevel) text = `🆙 Level ${level()} unlocked! ` + text;
  toast(text);
  renderAll();
}
$('deleteAct').addEventListener('click', () => {
  const a = state.activities.find((x) => x.id === currentId); if (!a) return;
  if (confirm(`Delete “${a.name}”? Your history stays saved.`)) {
    state.activities = state.activities.filter((x) => x.id !== a.id);
    save(); $('updateModal').hidden = true; renderAll();
  }
});

// ---------- 3. Weekly goals ----------
function renderWeekly() {
  const ws = new Date(weekStartStr() + 'T00:00:00'), we = new Date(ws); we.setDate(we.getDate() + 6);
  const f = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  $('weekLabel').textContent = `This week · ${f(ws)} – ${f(we)}`;
  const box = $('weeklyList');
  if (!state.activities.length) {
    box.innerHTML = `<div class="empty" style="grid-column:1/-1"><span class="big">🎯</span>Add an activity to see your weekly rings.<br><button data-go="add">Add activity</button></div>`;
    return;
  }
  const R = 58, C = 2 * Math.PI * R;
  box.innerHTML = state.activities.map((a) => {
    const w = minsWeek(a.id), pct = Math.min(100, Math.round((w / a.weekly) * 100)), extra = Math.max(0, w - a.weekly);
    return `<div class="ring-card ${pct >= 100 ? 'full' : ''}">
      <div class="ring">
        <svg width="140" height="140" viewBox="0 0 140 140" aria-hidden="true">
          <defs><linearGradient id="g${a.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0233c"/><stop offset="1" stop-color="#5b0a17"/></linearGradient></defs>
          <circle class="track" cx="70" cy="70" r="${R}" fill="none" stroke-width="12"/>
          <circle class="prog" cx="70" cy="70" r="${R}" fill="none" stroke-width="12" stroke="url(#g${a.id})" stroke-dasharray="${C}" stroke-dashoffset="${C - (C * pct) / 100}"/>
        </svg>
        <div class="ring-center"><b>${pct}%</b><span>${pct >= 100 ? 'complete' : 'of weekly goal'}</span></div>
      </div>
      <div class="ring-name">${esc(a.name)}</div>
      <div class="ring-sub">${w} / ${a.weekly} mins</div>
      ${extra ? `<span class="tag">🔥 +${extra} extra mins</span>` : ''}
    </div>`;
  }).join('');
}

// ---------- 4. Dashboard ----------
const BADGES = [
  { ic: '🌱', n: 'First step', d: 'Log your first activity', ok: (s) => s.logs >= 1 },
  { ic: '✅', n: 'Daily star', d: 'Hit 1 daily goal', ok: (s) => s.dailyHits >= 1 },
  { ic: '🏆', n: 'Weekly winner', d: 'Complete a weekly goal', ok: (s) => s.weeklyHits >= 1 },
  { ic: '🔥', n: '3-day streak', d: 'Show up 3 days in a row', ok: (s) => s.streak >= 3 },
  { ic: '⚡', n: '7-day streak', d: 'Show up 7 days in a row', ok: (s) => s.streak >= 7 },
  { ic: '💪', n: 'Consistent', d: 'Hit 10 daily goals', ok: (s) => s.dailyHits >= 10 },
  { ic: '🚀', n: 'Extra mile', d: 'Log extra mins past a weekly goal', ok: (s) => s.extra },
  { ic: '💎', n: 'Level 5', d: 'Reach level 5', ok: (s) => s.level >= 5 },
  { ic: '👑', n: 'Level 10', d: 'Reach level 10', ok: (s) => s.level >= 10 },
];
function renderDash() {
  const lv = level(), into = state.xp % XP_PER_LEVEL;
  $('dLevel').textContent = lv; $('dLevel2').textContent = lv;
  $('dXp').textContent = state.xp; $('dNext').textContent = XP_PER_LEVEL - into;
  $('xpFill').style.width = (into / XP_PER_LEVEL) * 100 + '%';

  // favourite task: most daily goals hit, then most minutes
  const ranked = state.activities.map((a) => ({ a, hits: dailyHits(a.id), mins: minsTotal(a.id) })).filter((r) => r.mins > 0)
    .sort((x, y) => y.hits - x.hits || y.mins - x.mins);
  $('favBox').innerHTML = ranked.length
    ? `<div class="fav-main"><span class="crown">👑</span><div><b>${esc(ranked[0].a.name)}</b><div class="muted small">${ranked[0].hits} daily goals hit · ${ranked[0].mins} mins in total</div></div></div>`
    : `<p class="muted">Log some minutes and your fastest-moving activity will appear here.</p>`;

  const stats = {
    logs: state.logs.length, dailyHits: Object.keys(state.awards).filter((k) => k[0] === 'd').length,
    weeklyHits: Object.keys(state.awards).filter((k) => k[0] === 'w').length, streak: streak(), level: lv,
    extra: state.logs.some((l) => l.extra),
  };
  let got = 0;
  $('badges').innerHTML = BADGES.map((b) => {
    const ok = b.ok(stats); if (ok) got++;
    return `<div class="badge ${ok ? 'got' : 'locked'}"><span class="b-ic">${b.ic}</span><b>${b.n}</b><small>${b.d}</small></div>`;
  }).join('');
  $('badgeCount').textContent = `${got} / ${BADGES.length} earned`;
}

// History
$('openHistory').addEventListener('click', () => {
  const body = $('historyBody');
  if (!state.logs.length) body.innerHTML = `<div class="empty"><span class="big">📜</span>Nothing here yet. Your first update starts the story.</div>`;
  else {
    const byDay = {};
    state.logs.slice().reverse().forEach((l) => (byDay[l.date] = byDay[l.date] || []).push(l));
    body.innerHTML = Object.keys(byDay).sort().reverse().map((d) => {
      const total = byDay[d].reduce((a, l) => a + l.mins, 0);
      return `<div class="h-day"><div class="h-date">${fmtDate(d)} · ${total} mins</div>` +
        byDay[d].map((l) => `<div class="h-row"><div>${esc(l.actName)}<small>${l.time}${l.extra ? ' · extra time' : ''}</small></div><div class="r">${l.mins} mins${l.xp ? `<span class="xp-pill">+${l.xp} XP</span>` : ''}</div></div>`).join('') + `</div>`;
    }).join('');
  }
  $('historyModal').hidden = false;
});

// Modals close
document.querySelectorAll('.modal').forEach((m) => {
  m.addEventListener('click', (e) => { if (e.target === m || e.target.hasAttribute('data-close')) m.hidden = true; });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.modal').forEach((m) => (m.hidden = true)); });

// ---------- Smart alert ----------
function loggedToday() { const t = dateStr(); return state.logs.some((l) => l.date === t); }
function checkSleepAlert(notify) {
  const need = state.activities.length > 0 && !loggedToday();
  $('sleepAlert').hidden = !need;
  $('alertText').textContent = ALERT_MESSAGE;
  $('enableNotif').hidden = !('Notification' in window) || Notification.permission !== 'default';
  if (need && notify) {
    toast('😴 ' + ALERT_MESSAGE, true);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('FitStreak 🔥', { body: ALERT_MESSAGE }); } catch (e) {}
    }
  }
}
$('enableNotif').addEventListener('click', () => {
  Notification.requestPermission().then(() => checkSleepAlert(false));
});

// ---------- Render all ----------
function renderAll() {
  $('levelChip').textContent = level();
  $('streakNum').textContent = streak();
  renderDaily(); renderWeekly(); renderDash();
}

renderAll();
setTimeout(() => checkSleepAlert(true), 1200);                       // warn right away if nothing is logged
setInterval(() => checkSleepAlert(true), ALERT_EVERY_MIN * 60 * 1000); // and keep nudging
