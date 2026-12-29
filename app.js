/* ==========================================================================
   NEXUS · Personal OS — application logic
   Vanilla JS, local-first, no build step.
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Constants
     ------------------------------------------------------------------------ */
  const STORAGE_KEY = 'nexus.portal.v1';
  const VERSION = 1;
  const VIEWS = ['home', 'tasks', 'focus', 'notes'];
  const VIEW_TITLES = { home: '个人工作台', tasks: '任务', focus: '专注', notes: '便签' };
  const WEEK_SHORT = ['日', '一', '二', '三', '四', '五', '六'];
  const WEEK_FULL = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const COLOR_NAMES = ['cyan', 'violet', 'amber', 'pink', 'lime', 'blue'];
  const COLORS = { cyan: '#d4ff3f', violet: '#ff5b2e', amber: '#ffc24b', pink: '#ff8a62', lime: '#b7f5e6', blue: '#6bc9ff' };
  const COLOR_TITLES = { cyan: '荧光绿', violet: '熔岩橙', amber: '琥珀黄', pink: '珊瑚橙', lime: '薄荷冰', blue: '电光蓝' };
  const PRIORITIES = {
    high: { label: '高', color: '#ff5b2e' },
    medium: { label: '中', color: '#ffc24b' },
    low: { label: '低', color: '#a8b8ac' }
  };
  const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
  const TIMER_MODES = {
    focus: {
      minutes: 25, tab: '专注', title: '深度专注', short: '专注',
      copy: '关闭噪音，把注意力收回到一件事上。',
      caption: '一轮 25 分钟的深度工作。把手机放远一点，只做眼前这一件事。'
    },
    short: {
      minutes: 5, tab: '短休', title: '短时休息', short: '短休',
      copy: '离开屏幕，给大脑几分钟空白。',
      caption: '起身、远眺、喝口水。让注意力自然回充。'
    },
    long: {
      minutes: 15, tab: '长休', title: '长时休整', short: '长休',
      copy: '走一走、喝杯水，让状态重新归位。',
      caption: '十五分钟，足够让身体和思绪都换个频道。'
    }
  };
  const TASK_FILTERS = [
    { key: 'todo', label: '待办' },
    { key: 'today', label: '今天' },
    { key: 'week', label: '本周' },
    { key: 'done', label: '已完成' }
  ];
  const RING_RADIUS = 54;
  const RING_C = 2 * Math.PI * RING_RADIUS;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------------------------------
     DOM references
     ------------------------------------------------------------------------ */
  const viewEl = document.getElementById('view');
  const modal = document.getElementById('modal');
  const confirmDialog = document.getElementById('confirm');
  const modalTitleId = 'modalTitle';
  const topbarDateEl = document.getElementById('topbarDate');
  const topbarTimeEl = document.getElementById('topbarTime');
  const toastRegion = document.getElementById('toastRegion');
  const importFileInput = document.getElementById('importFile');

  /* ------------------------------------------------------------------------
     Runtime state
     ------------------------------------------------------------------------ */
  let state = null;
  let currentView = 'home';
  let taskFilter = 'todo';
  let booted = false;
  let toastElement = null;
  let toastTimeout = null;
  let confirmHandler = null;
  let netUrlCache = null;
  let audioCtx = null;
  let storageWarned = false;

  /* ------------------------------------------------------------------------
     Small utilities
     ------------------------------------------------------------------------ */
  const pad2 = (n) => String(n).padStart(2, '0');
  const uid = () => (window.crypto && typeof window.crypto.randomUUID === 'function')
    ? window.crypto.randomUUID()
    : `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function icon(name, cls = '') {
    return `<svg class="icon${cls ? ` ${cls}` : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function dateKey(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function parseDateKey(key) {
    const [y, m, d] = String(key).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function addDays(date, n) {
    const d = new Date(date);
    d.setDate(d.getDate() + n);
    return d;
  }
  function startOfDay(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  function todayKey() { return dateKey(new Date()); }
  function tomorrowKey() { return dateKey(addDays(new Date(), 1)); }
  function isValidDateKey(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    const d = parseDateKey(key);
    return !Number.isNaN(d.getTime()) && dateKey(d) === key;
  }
  function dayNumber(key) {
    const [y, m, d] = String(key).split('-').map(Number);
    return Date.UTC(y, m - 1, d) / 86400000;
  }
  function getWeekEndKey(now = new Date()) {
    const d = new Date(now);
    const diff = (7 - d.getDay()) % 7;
    d.setDate(d.getDate() + diff);
    return dateKey(d);
  }
  function formatMonthDay(d) {
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function getGreeting(hour) {
    if (hour < 5) return '夜深了';
    if (hour < 11) return '早上好';
    if (hour < 14) return '中午好';
    if (hour < 18) return '下午好';
    return '晚上好';
  }
  function formatTimer(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    return `${pad2(Math.floor(totalSeconds / 60))}:${pad2(totalSeconds % 60)}`;
  }
  function durationMs(mode) { return TIMER_MODES[mode].minutes * 60 * 1000; }
  function formatNoteTime(ts) {
    const d = new Date(ts);
    const now = new Date();
    const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    const key = dateKey(d);
    if (key === dateKey(now)) return `今天 ${time}`;
    if (key === dateKey(addDays(now, -1))) return `昨天 ${time}`;
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日 ${time}`;
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function shortHost(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch (_) {
      return url;
    }
  }
  function normalizeUrl(raw) {
    let text = String(raw == null ? '' : raw).trim();
    if (!text) return null;
    if (text.length > 2048) return null;
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(text)) text = `https://${text}`;
    try {
      const parsed = new URL(text);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      if (!parsed.hostname) return null;
      return parsed.href;
    } catch (_) {
      return null;
    }
  }
  function isPrivateHostname(hostname) {
    const host = String(hostname || '').toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1' ||
      host.startsWith('192.168.') || host.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  }
  function firstChar(text) {
    const chars = Array.from(String(text || '').trim());
    return (chars[0] || 'N').toUpperCase();
  }
  function sumMinutes(logs) {
    return logs.reduce((total, log) => total + (Number(log.minutes) || 0), 0);
  }
  function isEditableTarget(target) {
    return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"]');
  }
  function getRoute() {
    const raw = location.hash.replace(/^#\/?/, '').split('?')[0];
    return VIEWS.includes(raw) ? raw : 'home';
  }

  /* ------------------------------------------------------------------------
     Dates & grouping
     ------------------------------------------------------------------------ */
  function dueInfo(due, done) {
    const today = todayKey();
    if (due < today) {
      const days = dayNumber(today) - dayNumber(due);
      return { text: days === 1 ? '昨天到期' : `逾期 ${days} 天`, cls: done ? '' : 'is-overdue' };
    }
    if (due === today) return { text: '今天', cls: done ? '' : 'is-today' };
    if (due === tomorrowKey()) return { text: '明天', cls: '' };
    if (due <= getWeekEndKey()) return { text: `周${WEEK_SHORT[parseDateKey(due).getDay()]}`, cls: '' };
    return { text: formatMonthDay(parseDateKey(due)), cls: '' };
  }

  function sortPending(tasks) {
    return [...tasks].sort((a, b) =>
      String(a.due).localeCompare(String(b.due)) ||
      (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3) ||
      (a.createdAt || 0) - (b.createdAt || 0)
    );
  }
  function sortDone(tasks) {
    return [...tasks].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  }

  function groupPending(tasks) {
    const today = todayKey();
    const tomorrow = tomorrowKey();
    const weekEnd = getWeekEndKey();
    const buckets = [
      { key: 'overdue', label: '已逾期', tasks: [] },
      { key: 'today', label: '今天', tasks: [] },
      { key: 'tomorrow', label: '明天', tasks: [] },
      { key: 'week', label: '本周', tasks: [] },
      { key: 'later', label: '以后', tasks: [] }
    ];
    const byKey = Object.fromEntries(buckets.map((b) => [b.key, b]));
    sortPending(tasks).forEach((task) => {
      let target = 'later';
      if (task.due < today) target = 'overdue';
      else if (task.due === today) target = 'today';
      else if (task.due === tomorrow) target = 'tomorrow';
      else if (task.due <= weekEnd) target = 'week';
      byKey[target].tasks.push(task);
    });
    return buckets.filter((b) => b.tasks.length > 0);
  }

  /* ------------------------------------------------------------------------
     State creation, validation, persistence
     ------------------------------------------------------------------------ */
  function createEmptyState() {
    return {
      version: VERSION,
      user: { name: '' },
      settings: { sound: true },
      tasks: [],
      schedule: [],
      notes: [],
      links: [],
      focus: {
        mode: 'focus',
        remainingMs: durationMs('focus'),
        running: false,
        endAt: null,
        logs: []
      }
    };
  }

  function createSeedState() {
    const now = new Date();
    const nowMs = now.getTime();
    const today = dateKey(now);
    const inDays = (n) => dateKey(addDays(now, n));
    const base = {
      version: VERSION,
      user: { name: '' },
      settings: { sound: true },
      tasks: [
        { id: uid(), title: '整理本周项目进度，明确 3 个关键交付', done: false, priority: 'high', due: today, createdAt: nowMs - 60000, completedAt: null },
        { id: uid(), title: '回复合作方关于时间安排的邮件', done: true, priority: 'medium', due: today, createdAt: nowMs - 7200000, completedAt: nowMs - 5400000 },
        { id: uid(), title: '完成 30 分钟深度学习', done: true, priority: 'medium', due: today, createdAt: nowMs - 9000000, completedAt: nowMs - 3600000 },
        { id: uid(), title: '复盘今日工作，列出明日重点', done: false, priority: 'low', due: today, createdAt: nowMs - 3000000, completedAt: null },
        { id: uid(), title: '预约下周的体检', done: false, priority: 'low', due: inDays(2), createdAt: nowMs - 10800000, completedAt: null },
        { id: uid(), title: '整理本月阅读清单', done: false, priority: 'medium', due: inDays(5), createdAt: nowMs - 12600000, completedAt: null }
      ],
      schedule: [
        { id: uid(), time: '09:30', title: '晨间规划与邮件清理', done: true, date: today, createdAt: nowMs - 14400000 },
        { id: uid(), time: '14:00', title: '项目同步会', done: false, date: today, createdAt: nowMs - 14400000 },
        { id: uid(), time: '20:00', title: '阅读与复盘', done: false, date: today, createdAt: nowMs - 14400000 }
      ],
      notes: [
        { id: uid(), content: '把复杂的事拆成下一步，焦虑就会变成行动。', color: 'cyan', createdAt: nowMs - 26 * 60000 },
        { id: uid(), content: '本周关键词：聚焦、节奏、留白。\n少做一点，但把重要的做深。', color: 'violet', createdAt: nowMs - 5 * 3600000 },
        { id: uid(), content: '读书笔记 · 《深度工作》\n高质量的输出，来自不被打断的专注。', color: 'amber', createdAt: nowMs - 25 * 3600000 }
      ],
      links: [
        { id: uid(), title: 'DeepSeek', url: 'https://chat.deepseek.com/', color: 'cyan' },
        { id: uid(), title: 'GitHub', url: 'https://github.com/', color: 'violet' },
        { id: uid(), title: '少数派', url: 'https://sspai.com/', color: 'amber' },
        { id: uid(), title: 'Hacker News', url: 'https://news.ycombinator.com/', color: 'blue' }
      ],
      focus: {
        mode: 'focus',
        remainingMs: durationMs('focus'),
        running: false,
        endAt: null,
        logs: []
      }
    };

    // A lively, realistic 7-day focus history for the first-run demo.
    const history = [25, 50, 75, 0, 50, 25];
    history.forEach((minutes, index) => {
      const dayStart = startOfDay(addDays(now, -(6 - index)));
      let remaining = minutes;
      let session = 0;
      while (remaining > 0) {
        base.focus.logs.push({
          id: uid(),
          ts: dayStart.getTime() + (10 + session * 2) * 3600000,
          minutes: Math.min(25, remaining)
        });
        remaining -= 25;
        session += 1;
      }
    });
    base.focus.logs.push({ id: uid(), ts: nowMs - 90 * 60000, minutes: 25 });
    base.focus.logs.push({ id: uid(), ts: nowMs - 30 * 60000, minutes: 25 });

    return normalizeState(base, { preserveRuntime: false }) || createEmptyState();
  }

  function normalizeState(raw, { preserveRuntime = false } = {}) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (!Array.isArray(raw.tasks) || !Array.isArray(raw.notes) || !Array.isArray(raw.schedule) || !Array.isArray(raw.links)) return null;

    const today = todayKey();
    const tasks = [];
    raw.tasks.slice(0, 1000).forEach((item, index) => {
      if (!item || typeof item !== 'object') return;
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 180) : '';
      if (!title) return;
      const done = item.done === true;
      tasks.push({
        id: typeof item.id === 'string' && item.id ? item.id.slice(0, 80) : uid(),
        title,
        done,
        priority: ['high', 'medium', 'low'].includes(item.priority) ? item.priority : 'medium',
        due: isValidDateKey(item.due) ? item.due : today,
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now() - index,
        completedAt: done ? (Number.isFinite(item.completedAt) ? item.completedAt : Date.now()) : null
      });
    });

    const notes = [];
    raw.notes.slice(0, 1000).forEach((item, index) => {
      if (!item || typeof item !== 'object') return;
      const content = typeof item.content === 'string' ? item.content.trim().slice(0, 2000) : '';
      if (!content) return;
      notes.push({
        id: typeof item.id === 'string' && item.id ? item.id.slice(0, 80) : uid(),
        content,
        color: COLOR_NAMES.includes(item.color) ? item.color : COLOR_NAMES[index % COLOR_NAMES.length],
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now() - index
      });
    });

    const schedule = [];
    raw.schedule.slice(0, 500).forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 120) : '';
      const time = typeof item.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ? item.time : '';
      if (!title || !time) return;
      schedule.push({
        id: typeof item.id === 'string' && item.id ? item.id.slice(0, 80) : uid(),
        title,
        time,
        date: isValidDateKey(item.date) ? item.date : today,
        done: item.done === true,
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now()
      });
    });

    const links = [];
    raw.links.slice(0, 300).forEach((item, index) => {
      if (!item || typeof item !== 'object') return;
      const url = normalizeUrl(item.url);
      if (!url) return;
      const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim().slice(0, 40) : shortHost(url);
      links.push({
        id: typeof item.id === 'string' && item.id ? item.id.slice(0, 80) : uid(),
        title,
        url,
        color: COLOR_NAMES.includes(item.color) ? item.color : COLOR_NAMES[index % COLOR_NAMES.length]
      });
    });

    const name = raw.user && typeof raw.user.name === 'string' ? raw.user.name.trim().slice(0, 16) : '';
    const sound = raw.settings && typeof raw.settings.sound === 'boolean' ? raw.settings.sound : true;

    const rawFocus = raw.focus && typeof raw.focus === 'object' ? raw.focus : {};
    const mode = ['focus', 'short', 'long'].includes(rawFocus.mode) ? rawFocus.mode : 'focus';
    const maxDuration = durationMs(mode);
    const running = preserveRuntime && rawFocus.running === true && Number.isFinite(rawFocus.endAt) && rawFocus.endAt > 0;
    let remainingMs;
    if (preserveRuntime && running) {
      remainingMs = Math.max(0, rawFocus.endAt - Date.now());
    } else if (preserveRuntime && Number.isFinite(rawFocus.remainingMs)) {
      remainingMs = Math.min(maxDuration, Math.max(0, rawFocus.remainingMs));
    } else {
      remainingMs = maxDuration;
    }
    const logs = [];
    if (Array.isArray(rawFocus.logs)) {
      rawFocus.logs.slice(-4000).forEach((log) => {
        if (!log || typeof log !== 'object') return;
        if (!Number.isFinite(log.ts) || !Number.isFinite(log.minutes)) return;
        const minutes = Math.round(log.minutes);
        if (minutes <= 0 || minutes > 180) return;
        logs.push({ id: typeof log.id === 'string' && log.id ? log.id.slice(0, 80) : uid(), ts: log.ts, minutes });
      });
    }

    return {
      version: VERSION,
      user: { name },
      settings: { sound },
      tasks,
      schedule,
      notes,
      links,
      focus: {
        mode,
        remainingMs,
        running,
        endAt: running ? rawFocus.endAt : null,
        logs
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return normalizeState(parsed, { preserveRuntime: true });
    } catch (error) {
      console.warn('NEXUS: 无法读取本地数据', error);
      return null;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      console.warn('NEXUS: 无法保存到本地存储', error);
      if (booted && !storageWarned) {
        storageWarned = true;
        showToast('浏览器存储不可用，本次修改可能不会被保存。', { tone: 'error', duration: 4500 });
      }
      return false;
    }
  }

  /* ------------------------------------------------------------------------
     Small HTML fragments
     ------------------------------------------------------------------------ */
  function emptyState(title, text, iconName = 'sparkles', extra = '') {
    return `<div class="empty-state">
      <div class="empty-ico">${icon(iconName)}</div>
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(text)}</span>
      ${extra}
    </div>`;
  }

  function priorityTag(priority) {
    const info = PRIORITIES[priority] || PRIORITIES.medium;
    return `<span class="task-priority p-${escapeHtml(priority)}">${info.label}优先级</span>`;
  }

  function renderTaskRow(task) {
    const due = dueInfo(task.due, task.done);
    const title = escapeHtml(task.title);
    return `<div class="task-row${task.done ? ' is-done' : ''}">
      <button class="task-check" type="button" role="checkbox" aria-checked="${task.done}" aria-label="${task.done ? '标记为未完成' : '标记为已完成'}：${title}" data-action="toggle-task" data-id="${escapeHtml(task.id)}">${icon('check')}</button>
      <div class="task-body">
        <div class="task-title">${title}</div>
        <div class="task-meta">${priorityTag(task.priority)}<span class="meta-sep"></span><span class="task-due ${due.cls}">${escapeHtml(due.text)}</span></div>
      </div>
      <button class="task-remove" type="button" data-action="delete-task" data-id="${escapeHtml(task.id)}" aria-label="删除任务：${title}">${icon('x')}</button>
    </div>`;
  }

  function statusForTimer() {
    const f = state.focus;
    const paused = !f.running && f.remainingMs < durationMs(f.mode);
    const chipLabel = f.running
      ? (f.mode === 'focus' ? 'FOCUSING' : 'RECHARGING')
      : (paused ? 'PAUSED' : 'READY');
    const chipClass = f.running ? 'is-live' : (paused ? 'is-paused' : '');
    const stateLabel = f.running
      ? (f.mode === 'focus' ? 'DEEP WORK' : 'ON BREAK')
      : (paused ? 'PAUSED' : 'READY');
    return { paused, chipLabel, chipClass, stateLabel };
  }

  function timerRing({ large = false, suffix, label }) {
    const f = state.focus;
    const duration = durationMs(f.mode);
    const ratio = Math.min(1, Math.max(0, f.remainingMs / duration));
    const offset = RING_C * (1 - ratio);
    const gradientId = `timerGrad-${suffix}`;
    return `<div class="timer-ring${large ? ' timer-ring--lg' : ''}${f.running ? ' is-running' : ''}" role="group" aria-label="专注计时器，剩余 ${formatTimer(f.remainingMs)}">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="${gradientId}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f1ffa3"></stop>
            <stop offset="48%" stop-color="#d4ff3f"></stop>
            <stop offset="100%" stop-color="#ff6b32"></stop>
          </linearGradient>
        </defs>
        <circle class="ring-track" cx="60" cy="60" r="${RING_RADIUS}"></circle>
        <circle class="ring-value js-timer-ring" cx="60" cy="60" r="${RING_RADIUS}" stroke="url(#${gradientId})" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"></circle>
      </svg>
      <div class="timer-readout">
        <span class="timer-time js-timer-time">${formatTimer(f.remainingMs)}</span>
        <span class="timer-state">${escapeHtml(label)}</span>
      </div>
    </div>`;
  }

  function focusButtonLabel() {
    const f = state.focus;
    if (f.running) return '暂停';
    if (f.remainingMs < durationMs(f.mode)) return '继续';
    return f.mode === 'focus' ? '开始专注' : '开始休息';
  }

  function focusButtonIcon() {
    return state.focus.running ? 'pause' : 'play';
  }

  function renderQuickLink(link) {
    const color = COLORS[link.color] || COLORS.cyan;
    return `<a class="quick-link" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer" style="--link-color:${color}" aria-label="打开 ${escapeHtml(link.title)}（新窗口）">
      <span class="quick-link-top">
        <span class="link-ico">${escapeHtml(firstChar(link.title))}</span>
        <span class="link-arrow">${icon('external')}</span>
      </span>
      <span>
        <span class="quick-link-name">${escapeHtml(link.title)}</span>
        <span class="quick-link-host">${escapeHtml(shortHost(link.url))}</span>
      </span>
    </a>`;
  }

  function modalHead({ eyebrow, title, desc = '', closeAction = 'close-modal', titleId = modalTitleId }) {
    return `<div class="modal-head">
      <div class="modal-head-copy">
        <p class="eyebrow">${escapeHtml(eyebrow)}</p>
        <h2 class="modal-title" id="${escapeHtml(titleId)}">${escapeHtml(title)}</h2>
        ${desc ? `<p class="modal-desc">${escapeHtml(desc)}</p>` : ''}
      </div>
      <button class="modal-close" type="button" data-action="${escapeHtml(closeAction)}" aria-label="关闭弹窗">${icon('x')}</button>
    </div>`;
  }

  function showFieldError(form, key, message) {
    const error = form.querySelector(`[data-error="${key}"]`);
    if (!error) return;
    const text = error.querySelector('[data-error-text]');
    if (text) text.textContent = message;
    else error.textContent = message;
    error.hidden = false;
  }

  /* ------------------------------------------------------------------------
     Home view
     ------------------------------------------------------------------------ */
  function getLogsForDay(key) {
    return state.focus.logs.filter((log) => dateKey(new Date(log.ts)) === key);
  }
  function getWeekSeries() {
    const now = new Date();
    const today = todayKey();
    const series = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = startOfDay(addDays(now, -offset));
      const key = dateKey(day);
      const logs = getLogsForDay(key);
      series.push({
        key,
        label: WEEK_SHORT[day.getDay()],
        minutes: sumMinutes(logs),
        isToday: key === today,
        full: `${day.getMonth() + 1}月${day.getDate()}日`
      });
    }
    return series;
  }
  function getTodayOverview() {
    const today = todayKey();
    const todayTasks = state.tasks.filter((task) => task.due <= today);
    const doneTasks = todayTasks.filter((task) => task.done);
    const pendingTasks = todayTasks.filter((task) => !task.done);
    const todayDoneCount = doneTasks.length;
    const todayTotal = todayTasks.length;
    const percent = todayTotal ? Math.round((todayDoneCount / todayTotal) * 100) : 0;
    const todaySchedule = state.schedule.filter((item) => item.date === today).sort((a, b) => a.time.localeCompare(b.time));
    const scheduleDone = todaySchedule.filter((item) => item.done).length;
    const todayFocusLogs = getLogsForDay(today);
    return {
      todayTasks, doneTasks, pendingTasks, todayDoneCount, todayTotal, percent,
      todaySchedule, scheduleDone, focusMinutes: sumMinutes(todayFocusLogs)
    };
  }

  function renderHome() {
    const now = new Date();
    const today = todayKey();
    const overview = getTodayOverview();
    const f = state.focus;
    const modeInfo = TIMER_MODES[f.mode];
    const status = statusForTimer();
    const greeting = getGreeting(now.getHours());
    const titleHtml = state.user.name
      ? `${escapeHtml(greeting)}，<span class="name">${escapeHtml(state.user.name)}</span><span class="hero-period">.</span>`
      : `${escapeHtml(greeting)}<span class="hero-period">.</span>`;

    const pendingToday = sortPending(overview.pendingTasks);
    const doneToday = sortDone(overview.doneTasks);
    const displayTasks = [...pendingToday, ...doneToday].slice(0, 5);
    const futurePendingCount = state.tasks.filter((task) => !task.done && task.due > today).length;
    const nextTask = pendingToday[0] || sortPending(state.tasks.filter((task) => !task.done))[0];
    const nextTitle = nextTask ? nextTask.title : '清单已全部完成，给自己一点掌声。';

    let tasksContent;
    if (displayTasks.length) {
      tasksContent = displayTasks.map(renderTaskRow).join('');
      if (overview.todayTasks.length > 5) {
        tasksContent += `<div class="task-more"><a class="text-link" href="#tasks">查看全部 ${overview.todayTasks.length} 项${icon('arrow-right')}</a></div>`;
      }
    } else if (futurePendingCount > 0) {
      tasksContent = emptyState('今天没有待办', `还有 ${futurePendingCount} 项安排在未来，留点空间给当下。`, 'sparkles', `<a class="text-link" href="#tasks">查看全部任务${icon('arrow-right')}</a>`);
    } else {
      tasksContent = emptyState('今天没有待办', '给今天留一点空白，或添加一件重要的小事。', 'sparkles');
    }

    const scheduleContent = overview.todaySchedule.length
      ? overview.todaySchedule.map((item, index) => {
        const nextPending = overview.todaySchedule.find((entry) => !entry.done);
        const isNext = nextPending && nextPending.id === item.id && !item.done;
        return `<div class="schedule-item${item.done ? ' is-done' : ''}${isNext ? ' is-next' : ''}">
          <span class="sch-time">${escapeHtml(item.time)}</span>
          <button class="sch-node-btn" type="button" data-action="toggle-schedule" data-id="${escapeHtml(item.id)}" aria-label="${item.done ? '标记日程为未完成' : '标记日程为已完成'}：${escapeHtml(item.title)}" aria-pressed="${item.done}"><span class="sch-node"></span></button>
          <div class="sch-body">
            <div class="sch-title">${escapeHtml(item.title)}</div>
            <div class="sch-sub">${item.done ? '已完成' : (isNext ? '下一项 · 待进行' : '待进行')}</div>
          </div>
          <button class="sch-delete" type="button" data-action="delete-schedule" data-id="${escapeHtml(item.id)}" aria-label="删除日程：${escapeHtml(item.title)}">${icon('x')}</button>
        </div>`;
      }).join('')
      : emptyState('今天没有固定日程', '留一点空白，或者加上一件值得期待的事。', 'calendar');

    const latestNotes = [...state.notes].sort((a, b) => b.createdAt - a.createdAt).slice(0, 2);
    const notesContent = latestNotes.length
      ? latestNotes.map((note) => `<div class="home-note" style="--note-color:${COLORS[note.color] || COLORS.cyan}">
          <p>${escapeHtml(note.content)}</p>
          <time datetime="${new Date(note.createdAt).toISOString()}">${escapeHtml(formatNoteTime(note.createdAt))}</time>
        </div>`).join('')
      : '<div class="empty-inline">还没有便签。把此刻的想法留在这里。</div>';

    const visibleLinks = state.links.slice(0, 4);
    const linksContent = visibleLinks.map(renderQuickLink).join('') +
      (state.links.length < 4
        ? `<button class="quick-link quick-link-add" type="button" data-action="open-link-modal">
            <span class="link-ico">${icon('plus')}</span>
            <span class="quick-link-add-text">添加入口</span>
          </button>`
        : '');

    return `<div class="home-grid">
      <section class="panel hero-card" aria-labelledby="heroTitle">
        <div class="hero-main">
          <div class="hero-lead">
            <p class="eyebrow"><span class="eyebrow-dot"></span><span>MISSION CONTROL</span> <span class="slash">/</span> <span class="eyebrow-cn">今日概览</span></p>
            <h1 class="hero-title" id="heroTitle">${titleHtml}</h1>
          </div>
          <div class="hero-side">
            <div class="orb-stage" style="--progress:${overview.percent}">
              <span class="orb-ring orb-ticks"></span>
              <span class="orb-ring orb-orbit"></span>
              <span class="orb-ring orb-progress"></span>
              <span class="orb-core"></span>
              <span class="orb-center">
                <span class="orb-num">${overview.percent}<small>%</small></span>
                <span class="orb-label">LIVE SYNC</span>
              </span>
            </div>
          </div>
          <div class="hero-details">
            <p class="hero-sub">把注意力留给重要的事，今天继续向前。</p>
            <div class="hero-date">
              ${icon('calendar')}
              <span class="date-strong">${now.getMonth() + 1}月${now.getDate()}日</span>
              <span class="date-sep"></span>
              <span>${WEEK_FULL[now.getDay()]}</span>
              <span class="date-sep"></span>
              <span class="date-dim">${now.getFullYear()}</span>
            </div>
            <div class="hero-metrics">
              <div class="hero-metric">
                <span>今日完成</span>
                <strong>${overview.todayDoneCount}<small>/${overview.todayTotal}</small></strong>
              </div>
              <div class="hero-metric">
                <span>专注时长</span>
                <strong>${overview.focusMinutes}<small>min</small></strong>
              </div>
              <div class="hero-metric">
                <span>今日日程</span>
                <strong>${overview.scheduleDone}<small>/${overview.todaySchedule.length}</small></strong>
              </div>
            </div>
          </div>
        </div>
        <a class="hero-next" href="#tasks" aria-label="查看任务：${escapeHtml(nextTitle)}">
          <span class="hero-next-label">UP NEXT</span>
          <span class="hero-next-title">${escapeHtml(nextTitle)}</span>
          <span class="hero-next-arrow">${icon('arrow-right')}</span>
        </a>
      </section>

      <article class="panel focus-card" aria-labelledby="homeFocusTitle">
        <div class="panel-head">
          <div class="panel-head-copy">
            <p class="eyebrow">FOCUS TIMER</p>
            <h2 class="panel-title" id="homeFocusTitle">专注计时</h2>
          </div>
          <span class="status-chip ${status.chipClass}"><span class="chip-dot"></span>${status.chipLabel}</span>
        </div>
        <div class="focus-compact">
          ${timerRing({ suffix: 'home', label: status.stateLabel })}
          <div class="timer-info">
            <div class="focus-mode-name">${modeInfo.title}</div>
            <p class="focus-copy">${modeInfo.copy}</p>
            <div class="timer-actions">
              <button class="timer-btn-primary" type="button" data-action="timer-toggle" title="按空格键也可以开始或暂停">${icon(focusButtonIcon())}${focusButtonLabel()}</button>
              <button class="timer-btn-ghost" type="button" data-action="timer-reset" aria-label="重置计时" title="重置计时">${icon('reset')}</button>
            </div>
          </div>
        </div>
      </article>

      <article class="panel tasks-panel" aria-labelledby="homeTasksTitle">
        <div class="panel-head">
          <div class="panel-head-copy">
            <p class="eyebrow"><span class="eyebrow-dot"></span>TODAY'S FOCUS</p>
            <h2 class="panel-title" id="homeTasksTitle">今日任务 <span class="title-count">${overview.todayDoneCount}/${overview.todayTotal}</span></h2>
          </div>
          <div class="panel-actions">
            <button class="btn-add-soft" type="button" data-action="open-task-modal">${icon('plus')}新任务</button>
          </div>
        </div>
        <div class="task-progress" aria-hidden="true"><span style="--progress:${overview.percent}%"></span></div>
        <div class="task-list">${tasksContent}</div>
        <form class="quick-task" data-form="quick-task" autocomplete="off">
          <input name="title" data-draft="quick-task" type="text" maxlength="160" placeholder="快速添加今日任务，按回车保存" aria-label="快速添加今日任务">
          <button type="submit" aria-label="添加任务">${icon('plus')}</button>
        </form>
      </article>

      <article class="panel schedule-panel" aria-labelledby="homeScheduleTitle">
        <div class="panel-head">
          <div class="panel-head-copy">
            <p class="eyebrow">DAILY FLOW</p>
            <h2 class="panel-title" id="homeScheduleTitle">今日日程</h2>
          </div>
          <div class="panel-actions">
            <button class="icon-btn-sm" type="button" data-action="open-schedule-modal" aria-label="添加今日日程">${icon('plus')}</button>
          </div>
        </div>
        <div class="schedule-list${overview.todaySchedule.length ? '' : ' is-empty'}">${scheduleContent}</div>
      </article>

      <article class="panel notes-panel" aria-labelledby="homeNotesTitle">
        <div class="panel-head">
          <div class="panel-head-copy">
            <p class="eyebrow">QUICK NOTES</p>
            <h2 class="panel-title" id="homeNotesTitle">快速便签</h2>
          </div>
          <a class="text-link" href="#notes">全部${icon('arrow-right')}</a>
        </div>
        <form class="home-note-compose" data-form="quick-note">
          <textarea name="content" data-draft="quick-note" rows="1" maxlength="280" placeholder="记下此刻的想法…" aria-label="快速便签"></textarea>
          <button class="compose-send" type="submit" aria-label="保存便签">${icon('send')}</button>
        </form>
        <div class="home-notes">${notesContent}</div>
      </article>

      <article class="panel links-panel" aria-labelledby="homeLinksTitle">
        <div class="panel-head">
          <div class="panel-head-copy">
            <p class="eyebrow">SHORTCUTS</p>
            <h2 class="panel-title" id="homeLinksTitle">快捷入口</h2>
          </div>
          <button class="text-link text-link--button" type="button" data-action="open-link-modal">管理${icon('settings')}</button>
        </div>
        <div class="links-grid">${linksContent}</div>
      </article>
    </div>`;
  }

  /* ------------------------------------------------------------------------
     Tasks view
     ------------------------------------------------------------------------ */
  function renderTasks() {
    const today = todayKey();
    const weekEnd = getWeekEndKey();
    const pending = sortPending(state.tasks.filter((task) => !task.done));
    const done = sortDone(state.tasks.filter((task) => task.done));
    const counts = {
      todo: pending.length,
      today: pending.filter((task) => task.due <= today).length,
      week: pending.filter((task) => task.due <= weekEnd).length,
      done: done.length
    };
    const validFilter = TASK_FILTERS.some((entry) => entry.key === taskFilter) ? taskFilter : 'todo';
    taskFilter = validFilter;

    let groups = [];
    let emptyCopy = ['清单是空的', '写下第一件想完成的事，让今天有个清晰的起点。'];
    if (validFilter === 'done') {
      if (done.length) groups = [{ key: 'done', label: '已完成', tasks: done }];
      emptyCopy = ['还没有完成的任务', '完成一项后，它会出现在这里。'];
    } else {
      let selected = pending;
      if (validFilter === 'today') selected = pending.filter((task) => task.due <= today);
      else if (validFilter === 'week') selected = pending.filter((task) => task.due <= weekEnd);
      groups = groupPending(selected);
      if (validFilter === 'today') emptyCopy = ['今天没有待办', '享受一下清空的感觉，或为今天加一件重要的小事。'];
      else if (validFilter === 'week') emptyCopy = ['本周没有待办', '把重要的事提前一点，或者给自己留点呼吸的空间。'];
    }

    const todayTasks = state.tasks.filter((task) => task.due <= today);
    const todayDone = todayTasks.filter((task) => task.done);
    const pendingTodayCount = pending.filter((task) => task.due <= today).length;
    const completionRate = todayTasks.length ? Math.round((todayDone.length / todayTasks.length) * 100) : 0;
    const completedTotal = state.tasks.filter((task) => task.done).length;
    const selectedCount = groups.reduce((total, group) => total + group.tasks.length, 0);

    const filterHtml = TASK_FILTERS.map((entry) => `<button class="filter-chip${entry.key === validFilter ? ' active' : ''}" type="button" data-action="filter-tasks" data-filter="${entry.key}" aria-pressed="${entry.key === validFilter}">${entry.label}<span class="filter-count">${counts[entry.key]}</span></button>`).join('');

    const groupsHtml = groups.length
      ? groups.map((group) => `<section class="task-group" aria-label="${escapeHtml(group.label)}">
          <div class="task-group-label"><span>${escapeHtml(group.label)}</span><span class="group-count">${group.tasks.length}</span><span class="group-line"></span></div>
          ${group.tasks.map(renderTaskRow).join('')}
        </section>`).join('')
      : emptyState(emptyCopy[0], emptyCopy[1], validFilter === 'done' ? 'sparkles' : 'tasks', validFilter === 'done' ? '' : `<button class="btn-add-soft" type="button" data-action="open-task-modal">${icon('plus')}新建任务</button>`);

    return `<div class="view-head">
        <div class="view-head-main">
          <p class="eyebrow"><span class="eyebrow-dot"></span>TASK DECK <span class="slash">/</span> 任务</p>
          <h1 class="view-title">把待办，变成进展<span class="accent">.</span></h1>
          <p class="view-desc">只记录真正需要完成的事。完成一项，就向前一步。</p>
        </div>
        <div class="view-head-side">
          <button class="btn-primary" type="button" data-action="open-task-modal">${icon('plus')}新建任务</button>
        </div>
      </div>

      <div class="task-summary">
        <div class="summary-card" style="--stat-accent:var(--cyan)">
          <div class="summary-label">今日待办</div>
          <div class="summary-value">${pendingTodayCount}<small>项</small></div>
          <div class="summary-hint">今天到期及逾期未完成</div>
        </div>
        <div class="summary-card" style="--stat-accent:var(--violet)">
          <div class="summary-label">累计完成</div>
          <div class="summary-value">${completedTotal}<small>项</small></div>
          <div class="summary-hint">每一件完成的小事都算数</div>
        </div>
        <div class="summary-card" style="--stat-accent:var(--amber)">
          <div class="summary-label">今日完成率</div>
          <div class="summary-value">${completionRate}<small>%</small></div>
          <div class="summary-hint">按今天的任务计算</div>
        </div>
      </div>

      <section class="panel task-board" aria-label="任务清单">
        <div class="board-toolbar">
          <div class="filter-chips" role="group" aria-label="筛选任务">${filterHtml}</div>
          <span class="board-note">${selectedCount} ITEMS</span>
        </div>
        <div class="task-board-groups">${groupsHtml}</div>
      </section>`;
  }

  /* ------------------------------------------------------------------------
     Focus view
     ------------------------------------------------------------------------ */
  function renderFocus() {
    const f = state.focus;
    const modeInfo = TIMER_MODES[f.mode];
    const status = statusForTimer();
    const todayLogs = getLogsForDay(todayKey()).sort((a, b) => b.ts - a.ts);
    const todayMinutes = sumMinutes(todayLogs);
    const week = getWeekSeries();
    const weekTotal = week.reduce((total, day) => total + day.minutes, 0);
    const maxMinutes = Math.max(25, ...week.map((day) => day.minutes));

    const bars = week.map((day) => {
      const height = day.minutes > 0 ? Math.max(7, Math.round((day.minutes / maxMinutes) * 100)) : 2;
      return `<div class="week-col${day.isToday ? ' is-today' : ''}">
        <div class="week-bar-wrap"><span class="week-bar" style="height:${height}%" title="${escapeHtml(day.full)} · ${day.minutes} 分钟"></span></div>
        <span class="week-label">${day.label}</span>
      </div>`;
    }).join('');

    const tabs = Object.entries(TIMER_MODES).map(([key, info]) => `<button class="mode-tab${key === f.mode ? ' active' : ''}" type="button" data-action="set-mode" data-mode="${key}" aria-pressed="${key === f.mode}">${info.tab}<span>${pad2(info.minutes)} MIN</span></button>`).join('');

    const records = todayLogs.length
      ? todayLogs.map((log) => {
        const d = new Date(log.ts);
        return `<div class="record-row">
          <span class="record-dot"></span>
          <span class="record-text"><strong>${log.minutes} 分钟专注</strong><small>深度工作时段</small></span>
          <time>${pad2(d.getHours())}:${pad2(d.getMinutes())}</time>
        </div>`;
      }).join('')
      : '<div class="empty-inline">今天还没有完成的专注。开始第一轮吧。</div>';

    return `<div class="view-head">
        <div class="view-head-main">
          <p class="eyebrow"><span class="eyebrow-dot"></span>FOCUS MODE <span class="slash">/</span> 专注</p>
          <h1 class="view-title">把时间，交给当下<span class="accent">.</span></h1>
          <p class="view-desc">25 分钟深度专注，5 分钟短休。让节奏替你守住注意力。</p>
        </div>
      </div>

      <div class="focus-layout">
        <section class="panel focus-panel" aria-labelledby="focusTitle">
          <div class="focus-panel-head">
            <div>
              <p class="eyebrow">DEEP WORK SESSION</p>
              <h2 class="panel-title" id="focusTitle">${modeInfo.title}</h2>
            </div>
            <span class="status-chip ${status.chipClass}"><span class="chip-dot"></span>${status.chipLabel}</span>
          </div>
          <div class="focus-stage">
            <div class="mode-tabs" role="group" aria-label="计时模式">${tabs}</div>
            ${timerRing({ large: true, suffix: 'focus', label: status.stateLabel })}
            <div class="timer-actions timer-actions--lg">
              <button class="timer-btn-primary timer-btn-primary--lg" type="button" data-action="timer-toggle" title="按空格键也可以开始或暂停">${icon(focusButtonIcon())}${focusButtonLabel()}</button>
              <button class="timer-btn-ghost timer-btn-ghost--lg" type="button" data-action="timer-reset" aria-label="重置计时" title="重置计时">${icon('reset')}</button>
            </div>
            <p class="focus-caption">${modeInfo.caption}</p>
          </div>
        </section>

        <aside class="focus-side">
          <section class="panel stats-panel" aria-labelledby="statsTitle">
            <div class="side-panel-head">
              <div>
                <p class="eyebrow">TODAY'S OUTPUT</p>
                <h2 class="panel-title" id="statsTitle">专注战绩</h2>
              </div>
            </div>
            <div class="focus-stats">
              <div class="stat-tile">
                <span>今日专注</span>
                <strong>${todayLogs.length}<small>次</small></strong>
              </div>
              <div class="stat-tile">
                <span>专注时长</span>
                <strong>${todayMinutes}<small>min</small></strong>
              </div>
            </div>
            <div class="week-chart">
              <div class="chart-head"><span>近 7 天节奏</span><span>${weekTotal} MIN</span></div>
              <div class="week-bars" role="img" aria-label="近 7 天专注分钟数：${week.map((day) => `${day.full} ${day.minutes} 分钟`).join('，')}">${bars}</div>
            </div>
          </section>

          <section class="panel records-panel" aria-labelledby="recordsTitle">
            <div class="side-panel-head">
              <div>
                <p class="eyebrow">SESSION LOG</p>
                <h2 class="panel-title" id="recordsTitle">今日记录</h2>
              </div>
              <span class="status-chip"><span class="chip-dot"></span>${todayLogs.length} DONE</span>
            </div>
            <div class="record-list">${records}</div>
          </section>
        </aside>
      </div>`;
  }

  /* ------------------------------------------------------------------------
     Notes view
     ------------------------------------------------------------------------ */
  function renderNotes() {
    const notes = [...state.notes].sort((a, b) => b.createdAt - a.createdAt);
    const defaultColor = COLOR_NAMES[state.notes.length % COLOR_NAMES.length];
    const colorsHtml = COLOR_NAMES.map((name) => `<label class="color-swatch" title="${COLOR_TITLES[name]}">
      <input type="radio" name="color" value="${name}"${name === defaultColor ? ' checked' : ''} aria-label="${COLOR_TITLES[name]}">
      <span style="--c:${COLORS[name]}"></span>
    </label>`).join('');

    const notesHtml = notes.length
      ? `<div class="notes-grid">${notes.map((note) => {
        const color = COLORS[note.color] || COLORS.cyan;
        return `<article class="note-card" style="--note-color:${color}">
          <div class="note-card-head">
            <span class="note-color-dot"></span>
            <time datetime="${new Date(note.createdAt).toISOString()}">${escapeHtml(formatNoteTime(note.createdAt))}</time>
            <button class="note-remove" type="button" data-action="delete-note" data-id="${escapeHtml(note.id)}" aria-label="删除便签">${icon('x')}</button>
          </div>
          <p>${escapeHtml(note.content)}</p>
        </article>`;
      }).join('')}</div>`
      : `<div class="panel notes-empty">${emptyState('还没有便签', '把一闪而过的念头留在这里，过一阵再回来看。', 'note')}</div>`;

    return `<div class="view-head">
        <div class="view-head-main">
          <p class="eyebrow"><span class="eyebrow-dot"></span>THINKING SPACE <span class="slash">/</span> 便签</p>
          <h1 class="view-title">把灵感，留在此刻<span class="accent">.</span></h1>
          <p class="view-desc">随手记下想法、摘录与待办之外的思绪。所有内容只保存在这台设备。</p>
        </div>
      </div>

      <form class="panel notes-composer" data-form="note-composer" novalidate>
        <div class="composer-head">
          <div>
            <p class="eyebrow">NEW NOTE</p>
            <h2 class="panel-title">捕捉一个想法</h2>
          </div>
          <span class="composer-hint">ALL CONTENT STAYS LOCAL</span>
        </div>
        <textarea class="note-textarea" name="content" data-draft="note-composer" maxlength="1200" placeholder="写下一闪而过的念头、一段摘录，或今天想记住的事…" aria-label="便签内容"></textarea>
        <p class="form-error" data-error="note" hidden><span data-error-text>写点什么再保存吧。</span></p>
        <div class="composer-foot">
          <div class="composer-tools">
            <div class="color-picker" role="radiogroup" aria-label="便签标记色">
              <span class="color-picker-label">标记色</span>
              ${colorsHtml}
            </div>
            <span class="tool-note">仅保存在当前浏览器</span>
          </div>
          <button class="btn-primary composer-submit" type="submit">${icon('send')}保存便签</button>
        </div>
      </form>

      ${notesHtml}`;
  }

  /* ------------------------------------------------------------------------
     Modals: task / schedule / link manager / settings / connect
     ------------------------------------------------------------------------ */
  function renderLinkManager() {
    const rows = state.links.length
      ? `<div class="manage-links">${state.links.map((link) => `<div class="manage-link">
          <span class="link-ico" style="--link-color:${COLORS[link.color] || COLORS.cyan}">${escapeHtml(firstChar(link.title))}</span>
          <span class="manage-link-copy"><strong>${escapeHtml(link.title)}</strong><small>${escapeHtml(shortHost(link.url))}</small></span>
          <button class="manage-remove" type="button" data-action="delete-link" data-id="${escapeHtml(link.id)}" aria-label="删除入口：${escapeHtml(link.title)}">${icon('trash')}</button>
        </div>`).join('')}</div>`
      : '<div class="manage-empty">还没有快捷入口，从下面添加第一个。</div>';

    return `<div class="modal-inner">
      ${modalHead({
        eyebrow: 'QUICK ACCESS',
        title: '快捷入口',
        desc: '把每天都会打开的页面收进工作台。总览展示前 4 个，其余可以在这里管理。'
      })}
      <div class="modal-body">
        ${rows}
        <div class="manager-divider">添加新入口</div>
        <form data-form="link-modal" novalidate autocomplete="off">
          <div class="field">
            <label class="field-label" for="linkTitle">名称</label>
            <input class="input" id="linkTitle" name="title" type="text" maxlength="40" placeholder="例如：DeepSeek" autocomplete="off">
          </div>
          <div class="field">
            <label class="field-label" for="linkUrl">链接</label>
            <input class="input" id="linkUrl" name="url" type="text" inputmode="url" maxlength="2048" placeholder="https://example.com" autocomplete="url">
            <p class="form-error" data-error="link" hidden><span data-error-text></span></p>
          </div>
          <div class="modal-actions">
            <button class="btn-cancel" type="button" data-action="close-modal">取消</button>
            <button class="btn-primary btn-submit" type="submit">${icon('plus')}添加入口</button>
          </div>
        </form>
      </div>
    </div>`;
  }

  function openLinkManager(focusField = false) {
    const html = renderLinkManager();
    if (!modal.open) openModal(html, { autofocus: focusField ? '#linkTitle' : null });
    else fillModal(html);
  }

  function openTaskModal() {
    const dueChoices = `<label class="seg-option"><input type="radio" name="due" value="today" checked><span>今天</span></label>
      <label class="seg-option"><input type="radio" name="due" value="tomorrow"><span>明天</span></label>
      <label class="seg-option"><input type="radio" name="due" value="week"><span>本周</span></label>`;
    const priorityChoices = Object.entries(PRIORITIES).map(([key, info]) => `<label class="seg-option">
      <input type="radio" name="priority" value="${key}"${key === 'medium' ? ' checked' : ''}>
      <span><span class="seg-dot" style="--dot:${info.color}"></span>${info.label}优先级</span>
    </label>`).join('');

    openModal(`<div class="modal-inner">
      ${modalHead({ eyebrow: 'NEW TASK', title: '新建任务', desc: '写清楚下一步行动，比写下愿望更有用。' })}
      <div class="modal-body">
        <form data-form="task-modal" novalidate autocomplete="off">
          <div class="field">
            <label class="field-label" for="taskTitle">任务内容 <small>WHAT NEEDS TO BE DONE</small></label>
            <input class="input" id="taskTitle" name="title" type="text" maxlength="160" placeholder="例如：整理本周项目进度" autocomplete="off">
            <p class="form-error" data-error="task" hidden><span data-error-text>请先写下任务内容。</span></p>
          </div>
          <div class="field">
            <span class="field-label">截止时间</span>
            <div class="seg">${dueChoices}</div>
          </div>
          <div class="field">
            <span class="field-label">优先级</span>
            <div class="seg">${priorityChoices}</div>
          </div>
          <div class="modal-actions">
            <button class="btn-cancel" type="button" data-action="close-modal">取消</button>
            <button class="btn-primary btn-submit" type="submit">${icon('plus')}添加任务</button>
          </div>
        </form>
      </div>
    </div>`, { autofocus: '#taskTitle' });
  }

  function openScheduleModal() {
    openModal(`<div class="modal-inner">
      ${modalHead({ eyebrow: 'TODAY', title: '添加今日日程', desc: '给今天一个清晰的节奏。日程只显示在今天的总览里。' })}
      <div class="modal-body">
        <form data-form="schedule-modal" novalidate autocomplete="off">
          <div class="field">
            <label class="field-label" for="scheduleTitle">日程内容</label>
            <input class="input" id="scheduleTitle" name="title" type="text" maxlength="120" placeholder="例如：项目同步会" autocomplete="off">
            <p class="form-error" data-error="schedule" hidden><span data-error-text>请填写日程内容。</span></p>
          </div>
          <div class="field">
            <label class="field-label" for="scheduleTime">开始时间</label>
            <input class="input" id="scheduleTime" name="time" type="time" value="09:00">
          </div>
          <div class="modal-actions">
            <button class="btn-cancel" type="button" data-action="close-modal">取消</button>
            <button class="btn-primary btn-submit" type="submit">${icon('plus')}加入日程</button>
          </div>
        </form>
      </div>
    </div>`, { autofocus: '#scheduleTitle' });
  }

  function renderSettings() {
    return `<div class="modal-inner">
      ${modalHead({ eyebrow: 'SYSTEM SETTINGS', title: '设置与数据', desc: '把工作台调成你喜欢的样子。' })}
      <div class="modal-body">
        <form data-form="settings" novalidate autocomplete="off">
          <section class="settings-section">
            <h3 class="settings-section-title">${icon('user')}身份标识</h3>
            <div class="field">
              <label class="field-label" for="settingName">怎么称呼你 <small>MAX 16 CHARS</small></label>
              <input class="input" id="settingName" name="name" type="text" maxlength="16" placeholder="留空则只显示问候语" value="${escapeHtml(state.user.name)}" autocomplete="nickname">
            </div>
          </section>

          <section class="settings-section">
            <h3 class="settings-section-title">${icon('volume')}体验</h3>
            <div class="toggle-row">
              <div class="toggle-copy">
                <strong>完成提示音</strong>
                <small>专注或休息结束时，播放一段柔和的提示音</small>
              </div>
              <label class="toggle">
                <input type="checkbox" name="sound"${state.settings.sound ? ' checked' : ''} aria-label="完成提示音">
                <span class="toggle-track"></span>
              </label>
            </div>
          </section>

          <section class="settings-section">
            <h3 class="settings-section-title">${icon('shield')}数据保险库</h3>
            <div class="data-grid">
              <button class="data-btn" type="button" data-action="export-data">${icon('download')}导出备份</button>
              <button class="data-btn" type="button" data-action="import-data">${icon('upload')}导入备份</button>
              <button class="data-btn" type="button" data-action="reset-demo">${icon('sparkles')}恢复示例数据</button>
              <button class="data-btn is-danger" type="button" data-action="clear-data">${icon('trash')}清空所有数据</button>
            </div>
            <p class="settings-note">${icon('shield')}<span>所有内容保存在此设备的浏览器中，不会上传服务器。换设备前请先导出备份。</span></p>
            <p class="settings-version">NEXUS OS · ACID EDITION · V2.0</p>
          </section>

          <div class="modal-actions">
            <button class="btn-cancel" type="button" data-action="close-modal">取消</button>
            <button class="btn-primary btn-submit" type="submit">${icon('check')}保存设置</button>
          </div>
        </form>
      </div>
    </div>`;
  }

  function renderConnect(url) {
    let localNetwork = true;
    try {
      localNetwork = isPrivateHostname(new URL(url).hostname);
    } catch (_) { /* keep the local-first copy */ }
    const leadText = localNetwork
      ? '确保手机和这台电脑连接同一个 Wi-Fi。'
      : '手机扫描二维码，在任何网络下都能打开工作台。';
    const tipText = localNetwork
      ? '当前为同一局域网访问，仅在同一 Wi-Fi 下可用。不要把地址映射到公网；本应用没有登录验证。'
      : '这是公网地址，手机在任意网络下都可以访问。本应用没有登录验证，请勿放置敏感信息。';
    let qrSvg = '';
    try {
      if (typeof window.qrcode === 'function') {
        const qr = window.qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        qrSvg = qr.createSvgTag({ cellSize: 4, margin: 1, scalable: true, alt: { text: `在手机上打开 ${url}` } });
      }
    } catch (error) {
      console.warn('NEXUS: 二维码生成失败', error);
    }
    const qrHtml = qrSvg || '<div class="qr-fallback">二维码暂不可用<br>请复制下方链接</div>';
    return `<div class="modal-inner">
      ${modalHead({ eyebrow: 'MOBILE ACCESS', title: '把工作台装进口袋', desc: leadText })}
      <div class="modal-body">
        <div class="connect-qr">${qrHtml}</div>
        <div class="connect-url">
          <code>${escapeHtml(url)}</code>
          <button class="copy-btn" type="button" data-action="copy-connect-url">${icon('copy')}<span class="copy-label">复制</span></button>
        </div>
        <div class="connect-steps">
          <div class="connect-step"><span class="step-num">01</span><span>用手机相机或浏览器扫描二维码，打开 NEXUS。</span></div>
          <div class="connect-step"><span class="step-num">02</span><span>在浏览器菜单中选择「添加到主屏幕」，之后可以像 App 一样打开。</span></div>
          <div class="connect-step"><span class="step-num">03</span><span>任务、便签和专注记录只保存在各自设备的浏览器里；用「导出备份」在设备间迁移。</span></div>
        </div>
        <div class="connect-tip">${icon('shield')}<span>${tipText}</span></div>
      </div>
    </div>`;
  }

  async function getLanUrl() {
    if (netUrlCache) return netUrlCache;
    const currentUrl = location.origin && location.origin !== 'null'
      ? `${location.origin}${location.pathname}`
      : 'http://localhost:4173/';
    let localNetwork = false;
    try {
      localNetwork = location.protocol !== 'file:' && isPrivateHostname(location.hostname);
    } catch (_) {
      localNetwork = false;
    }
    // On a public HTTPS tunnel / static host the current URL is the correct share target.
    if (localNetwork) {
      try {
        const response = await fetch('api/info', { cache: 'no-store' });
        if (response.ok) {
          const data = await response.json();
          if (data && Array.isArray(data.urls) && data.urls.length) {
            netUrlCache = data.urls[0];
            return netUrlCache;
          }
        }
      } catch (_) {
        // Static hosting or opened from file: fall through to the current URL.
      }
    }
    netUrlCache = currentUrl;
    return netUrlCache;
  }

  async function openConnectModal() {
    if (modal.open) return;
    const url = await getLanUrl();
    openModal(renderConnect(url));
  }

  /* ------------------------------------------------------------------------
     Modal plumbing
     ------------------------------------------------------------------------ */
  function syncModalLock() {
    document.body.classList.toggle('modal-open', modal.open || confirmDialog.open);
  }
  function fillModal(html) {
    modal.innerHTML = html;
  }
  function openModal(html, { autofocus = null } = {}) {
    fillModal(html);
    if (!modal.open) modal.showModal();
    syncModalLock();
    if (autofocus) {
      requestAnimationFrame(() => {
        const target = modal.querySelector(autofocus);
        if (target) target.focus();
      });
    }
  }
  function closeModal(dialog = modal) {
    if (dialog && dialog.open) dialog.close();
    syncModalLock();
  }
  function openConfirm({ eyebrow, title, text, confirmLabel = '确认', danger = true, onConfirm }) {
    if (modal.open) closeModal(modal);
    confirmHandler = onConfirm;
    const meta = danger
      ? `<div class="confirm-meta">${icon('shield')}<span>此操作无法撤销，建议先在设置中导出备份。</span></div>`
      : '';
    confirmDialog.innerHTML = `<div class="modal-inner">
      ${modalHead({ eyebrow, title, closeAction: 'close-confirm', titleId: 'confirmTitle' })}
      <div class="modal-body">
        <p class="confirm-text">${escapeHtml(text)}</p>
        ${meta}
        <div class="modal-actions">
          <button class="btn-cancel" type="button" data-action="close-confirm" data-autofocus>取消</button>
          <button class="btn-primary btn-submit${danger ? ' btn-danger-solid' : ''}" type="button" data-action="confirm-yes">${escapeHtml(confirmLabel)}</button>
        </div>
      </div>
    </div>`;
    if (!confirmDialog.open) confirmDialog.showModal();
    syncModalLock();
    requestAnimationFrame(() => {
      const target = confirmDialog.querySelector('[data-autofocus]');
      if (target) target.focus();
    });
  }

  modal.addEventListener('close', syncModalLock);
  confirmDialog.addEventListener('close', () => {
    confirmHandler = null;
    syncModalLock();
  });
  [modal, confirmDialog].forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeModal(dialog);
    });
  });

  /* ------------------------------------------------------------------------
     Rendering & routing
     ------------------------------------------------------------------------ */
  const renderers = { home: renderHome, tasks: renderTasks, focus: renderFocus, notes: renderNotes };

  function captureDrafts() {
    const drafts = {};
    viewEl.querySelectorAll('[data-draft]').forEach((field) => {
      if (!field.value) return;
      drafts[field.dataset.draft] = {
        value: field.value,
        start: field.selectionStart,
        end: field.selectionEnd,
        focused: document.activeElement === field
      };
    });
    return drafts;
  }
  function restoreDrafts(drafts) {
    Object.keys(drafts).forEach((key) => {
      const field = viewEl.querySelector(`[data-draft="${key}"]`);
      if (!field) return;
      field.value = drafts[key].value;
      if (drafts[key].focused) {
        field.focus({ preventScroll: true });
        if (typeof field.setSelectionRange === 'function') {
          try { field.setSelectionRange(drafts[key].start, drafts[key].end); } catch (_) { /* noop */ }
        }
      }
    });
  }

  function renderView({ animate = false, preserveDrafts = true } = {}) {
    const route = getRoute();
    currentView = route;
    const drafts = preserveDrafts ? captureDrafts() : {};
    viewEl.classList.remove('view-enter');
    viewEl.innerHTML = renderers[route]();
    restoreDrafts(drafts);
    if (animate) {
      void viewEl.offsetWidth;
      viewEl.classList.add('view-enter');
    }
    updateNav(route);
    updateDocumentTitle();
  }

  function updateNav(view) {
    document.querySelectorAll('[data-nav]').forEach((node) => {
      const active = node.dataset.nav === view;
      node.classList.toggle('active', active);
      if (active) node.setAttribute('aria-current', 'page');
      else node.removeAttribute('aria-current');
    });
    const pendingTodayCount = state.tasks.filter((task) => !task.done && task.due <= todayKey()).length;
    document.querySelectorAll('[data-badge="tasks"]').forEach((node) => {
      node.textContent = pendingTodayCount > 99 ? '99+' : String(pendingTodayCount);
      node.hidden = pendingTodayCount === 0;
    });
  }

  function updateDocumentTitle() {
    const f = state.focus;
    if (f.running) {
      const remaining = Math.max(0, f.endAt - Date.now());
      document.title = `${formatTimer(remaining)} · ${f.mode === 'focus' ? '专注中' : '休息中'} — NEXUS`;
    } else {
      document.title = currentView === 'home' ? 'NEXUS · 个人工作台' : `${VIEW_TITLES[currentView] || '工作台'} · NEXUS`;
    }
  }

  /* ------------------------------------------------------------------------
     Timer
     ------------------------------------------------------------------------ */
  function updateTimerUI() {
    const f = state.focus;
    const duration = durationMs(f.mode);
    const remaining = Math.max(0, f.remainingMs);
    const time = formatTimer(remaining);
    document.querySelectorAll('.js-timer-time').forEach((node) => { node.textContent = time; });
    const offset = RING_C * (1 - Math.min(1, Math.max(0, remaining / duration)));
    document.querySelectorAll('.js-timer-ring').forEach((node) => {
      node.style.strokeDashoffset = offset.toFixed(2);
    });
  }

  function ensureAudio() {
    if (!state.settings.sound) return null;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function playChime(kind) {
    if (!state.settings.sound) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const notes = kind === 'focus' ? [523.25, 659.25, 783.99] : [659.25, 523.25];
    const start = ctx.currentTime + 0.04;
    notes.forEach((frequency, index) => {
      try {
        const when = start + index * 0.18;
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, when);
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(0.075, when + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.62);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start(when);
        oscillator.stop(when + 0.66);
      } catch (_) {
        // Audio is a progressive enhancement.
      }
    });
  }

  function finishTimer(silent = false) {
    const f = state.focus;
    const finishedMode = f.mode;
    const finishedAt = Number.isFinite(f.endAt) ? f.endAt : Date.now();
    if (finishedMode === 'focus') {
      f.logs.push({ id: uid(), ts: finishedAt, minutes: TIMER_MODES.focus.minutes });
      if (f.logs.length > 4000) f.logs = f.logs.slice(-4000);
    }
    const nextMode = finishedMode === 'focus' ? 'short' : 'focus';
    f.mode = nextMode;
    f.running = false;
    f.endAt = null;
    f.remainingMs = durationMs(nextMode);
    saveState();
    if (booted) {
      if (currentView === 'home' || currentView === 'focus') renderView();
      else updateDocumentTitle();
    }
    if (!silent) {
      const message = finishedMode === 'focus'
        ? '专注完成，休息一下。'
        : '休息结束，准备再次出发。';
      showToast(message);
      playChime(finishedMode);
    }
  }

  function tickTimer() {
    const f = state.focus;
    if (!f.running) return;
    const remaining = f.endAt - Date.now();
    if (remaining <= 0) {
      finishTimer(false);
      return;
    }
    f.remainingMs = remaining;
    updateTimerUI();
    updateDocumentTitle();
  }

  function toggleTimer() {
    const f = state.focus;
    const now = Date.now();
    if (f.running) {
      f.remainingMs = Math.max(0, f.endAt - now);
      f.running = false;
      f.endAt = null;
    } else {
      const duration = durationMs(f.mode);
      if (!Number.isFinite(f.remainingMs) || f.remainingMs <= 0 || f.remainingMs > duration) f.remainingMs = duration;
      f.running = true;
      f.endAt = now + f.remainingMs;
      ensureAudio();
    }
    saveState();
    renderView();
    updateDocumentTitle();
  }

  function resetTimer() {
    const f = state.focus;
    f.running = false;
    f.endAt = null;
    f.remainingMs = durationMs(f.mode);
    saveState();
    renderView();
    updateDocumentTitle();
  }

  function setTimerMode(mode) {
    if (!TIMER_MODES[mode] || state.focus.mode === mode) return;
    const f = state.focus;
    f.mode = mode;
    f.running = false;
    f.endAt = null;
    f.remainingMs = durationMs(mode);
    saveState();
    renderView();
    updateDocumentTitle();
  }

  /* ------------------------------------------------------------------------
     Toast
     ------------------------------------------------------------------------ */
  function removeToast() {
    if (!toastElement) return;
    const element = toastElement;
    toastElement = null;
    element.classList.add('is-leaving');
    setTimeout(() => element.remove(), 230);
  }
  function showToast(message, { action = null, onAction = null, tone = 'default', duration = 3200 } = {}) {
    if (toastTimeout) clearTimeout(toastTimeout);
    if (toastRegion.firstElementChild) toastRegion.innerHTML = '';
    toastElement = null;
    const toast = document.createElement('div');
    toast.className = `toast${tone === 'error' ? ' is-error' : ''}`;
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    const text = document.createElement('span');
    text.className = 'toast-msg';
    text.textContent = message;
    toast.append(dot, text);
    if (action && typeof onAction === 'function') {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'toast-action';
      button.textContent = action;
      button.addEventListener('click', () => {
        if (toastTimeout) clearTimeout(toastTimeout);
        toastElement = null;
        toast.remove();
        onAction();
      });
      toast.appendChild(button);
    }
    toastRegion.appendChild(toast);
    toastElement = toast;
    toastTimeout = setTimeout(removeToast, duration);
  }

  /* ------------------------------------------------------------------------
     Settings actions
     ------------------------------------------------------------------------ */
  function exportBackup() {
    const payload = { ...state, exportedAt: new Date().toISOString(), app: 'NEXUS' };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nexus-backup-${todayKey()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('备份文件已生成，请查看浏览器的下载。');
  }

  async function importBackupFromFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('备份文件太大，无法导入。', { tone: 'error' });
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = normalizeState(parsed, { preserveRuntime: false });
      if (!imported) throw new Error('Invalid backup format');
      closeModal(modal);
      openConfirm({
        eyebrow: 'IMPORT BACKUP',
        title: '导入并覆盖当前数据？',
        text: `即将用「${file.name}」中的 ${imported.tasks.length} 项任务、${imported.notes.length} 条便签、${imported.schedule.length} 项日程和 ${imported.links.length} 个快捷入口，覆盖当前工作台的全部内容。`,
        confirmLabel: '导入备份',
        danger: false,
        onConfirm: () => {
          state = imported;
          saveState();
          taskFilter = 'todo';
          renderView({ preserveDrafts: false });
          showToast('备份已导入。');
        }
      });
    } catch (error) {
      console.warn('NEXUS: 导入失败', error);
      showToast('备份文件格式不正确，未导入任何内容。', { tone: 'error' });
    }
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      // Fall through to the selection-based fallback.
    }
    try {
      const helper = document.createElement('textarea');
      helper.value = text;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.top = '-1000px';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      helper.setSelectionRange(0, helper.value.length);
      const ok = document.execCommand('copy');
      helper.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  /* ------------------------------------------------------------------------
     Form handlers
     ------------------------------------------------------------------------ */
  function handleTaskModal(form, data) {
    const title = String(data.get('title') || '').trim();
    if (!title) {
      showFieldError(form, 'task', '请先写下任务内容。');
      const field = form.querySelector('[name="title"]');
      if (field) field.focus();
      return;
    }
    const dueChoice = String(data.get('due') || 'today');
    let due = todayKey();
    if (dueChoice === 'tomorrow') due = tomorrowKey();
    else if (dueChoice === 'week') due = getWeekEndKey();
    const priority = ['high', 'medium', 'low'].includes(String(data.get('priority'))) ? String(data.get('priority')) : 'medium';
    state.tasks.push({
      id: uid(),
      title: title.slice(0, 160),
      done: false,
      priority,
      due,
      createdAt: Date.now(),
      completedAt: null
    });
    saveState();
    closeModal(modal);
    renderView();
    showToast('任务已添加到清单。');
  }

  function handleScheduleModal(form, data) {
    const title = String(data.get('title') || '').trim();
    const time = String(data.get('time') || '').trim();
    if (!title) {
      showFieldError(form, 'schedule', '请填写日程内容。');
      const field = form.querySelector('[name="title"]');
      if (field) field.focus();
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      showFieldError(form, 'schedule', '请选择有效的开始时间。');
      const field = form.querySelector('[name="time"]');
      if (field) field.focus();
      return;
    }
    state.schedule.push({
      id: uid(),
      title: title.slice(0, 120),
      time,
      date: todayKey(),
      done: false,
      createdAt: Date.now()
    });
    saveState();
    closeModal(modal);
    renderView();
    showToast('已加入今日日程。');
  }

  function handleLinkModal(form, data) {
    const title = String(data.get('title') || '').trim();
    const rawUrl = String(data.get('url') || '').trim();
    const url = normalizeUrl(rawUrl);
    if (!title && !rawUrl) {
      showFieldError(form, 'link', '请填写名称和链接。');
      const field = form.querySelector('[name="title"]');
      if (field) field.focus();
      return;
    }
    if (!title) {
      showFieldError(form, 'link', '请给这个入口起个名字。');
      const field = form.querySelector('[name="title"]');
      if (field) field.focus();
      return;
    }
    if (!url) {
      showFieldError(form, 'link', '请输入有效的网页链接，例如 https://example.com。');
      const field = form.querySelector('[name="url"]');
      if (field) field.focus();
      return;
    }
    state.links.unshift({
      id: uid(),
      title: title.slice(0, 40),
      url,
      color: COLOR_NAMES[state.links.length % COLOR_NAMES.length]
    });
    saveState();
    closeModal(modal);
    renderView();
    showToast('快捷入口已添加。');
  }

  function handleSettings(form, data) {
    const name = String(data.get('name') || '').trim().slice(0, 16);
    const sound = data.get('sound') !== null;
    state.user.name = name;
    state.settings.sound = sound;
    saveState();
    closeModal(modal);
    renderView();
    showToast('设置已保存。');
  }

  document.addEventListener('submit', (event) => {
    const form = event.target instanceof Element ? event.target.closest('form[data-form]') : null;
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    const kind = form.dataset.form;

    if (kind === 'quick-task') {
      const title = String(data.get('title') || '').trim();
      if (!title) return;
      state.tasks.push({ id: uid(), title: title.slice(0, 160), done: false, priority: 'medium', due: todayKey(), createdAt: Date.now(), completedAt: null });
      saveState();
      form.reset();
      renderView();
      const nextInput = viewEl.querySelector('[data-draft="quick-task"]');
      if (nextInput) nextInput.focus({ preventScroll: true });
      return;
    }

    if (kind === 'quick-note') {
      const content = String(data.get('content') || '').trim();
      if (!content) return;
      state.notes.push({
        id: uid(),
        content: content.slice(0, 280),
        color: COLOR_NAMES[state.notes.length % COLOR_NAMES.length],
        createdAt: Date.now()
      });
      saveState();
      form.reset();
      renderView();
      return;
    }

    if (kind === 'note-composer') {
      const content = String(data.get('content') || '').trim();
      if (!content) {
        showFieldError(form, 'note', '写点什么再保存吧。');
        const field = form.querySelector('[name="content"]');
        if (field) field.focus();
        return;
      }
      const chosen = String(data.get('color') || '');
      const color = COLOR_NAMES.includes(chosen) ? chosen : COLOR_NAMES[state.notes.length % COLOR_NAMES.length];
      state.notes.push({ id: uid(), content: content.slice(0, 1200), color, createdAt: Date.now() });
      saveState();
      form.reset();
      renderView();
      const field = viewEl.querySelector('[data-draft="note-composer"]');
      if (field) field.focus({ preventScroll: true });
      showToast('便签已保存。');
      return;
    }

    if (kind === 'task-modal') { handleTaskModal(form, data); return; }
    if (kind === 'schedule-modal') { handleScheduleModal(form, data); return; }
    if (kind === 'link-modal') { handleLinkModal(form, data); return; }
    if (kind === 'settings') { handleSettings(form, data); }
  });

  document.addEventListener('input', (event) => {
    const form = event.target instanceof Element ? event.target.closest('form') : null;
    if (!form) return;
    form.querySelectorAll('.form-error').forEach((error) => { error.hidden = true; });
  });

  /* ------------------------------------------------------------------------
     Click actions
     ------------------------------------------------------------------------ */
  document.addEventListener('click', async (event) => {
    const actionEl = event.target instanceof Element ? event.target.closest('[data-action]') : null;
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    switch (action) {
      case 'open-task-modal': {
        openTaskModal();
        break;
      }
      case 'open-schedule-modal': {
        openScheduleModal();
        break;
      }
      case 'open-link-modal': {
        openLinkManager(true);
        break;
      }
      case 'open-settings': {
        openModal(renderSettings());
        break;
      }
      case 'open-connect': {
        await openConnectModal();
        break;
      }
      case 'close-modal': {
        closeModal(modal);
        break;
      }
      case 'close-confirm': {
        confirmHandler = null;
        closeModal(confirmDialog);
        break;
      }
      case 'confirm-yes': {
        const handler = confirmHandler;
        confirmHandler = null;
        closeModal(confirmDialog);
        if (typeof handler === 'function') handler();
        break;
      }
      case 'timer-toggle': {
        toggleTimer();
        break;
      }
      case 'timer-reset': {
        resetTimer();
        break;
      }
      case 'set-mode': {
        setTimerMode(actionEl.dataset.mode);
        break;
      }
      case 'filter-tasks': {
        const next = actionEl.dataset.filter;
        if (TASK_FILTERS.some((entry) => entry.key === next)) {
          taskFilter = next;
          renderView();
        }
        break;
      }
      case 'toggle-task': {
        const task = state.tasks.find((entry) => entry.id === actionEl.dataset.id);
        if (!task) break;
        task.done = !task.done;
        task.completedAt = task.done ? Date.now() : null;
        saveState();
        renderView();
        if (task.done) {
          showToast('任务已完成，做得漂亮。', {
            action: '撤销',
            onAction: () => {
              const target = state.tasks.find((entry) => entry.id === task.id);
              if (!target) return;
              target.done = false;
              target.completedAt = null;
              saveState();
              renderView();
              showToast('已恢复为待办。');
            }
          });
        }
        break;
      }
      case 'delete-task': {
        const index = state.tasks.findIndex((entry) => entry.id === actionEl.dataset.id);
        if (index < 0) break;
        const [removed] = state.tasks.splice(index, 1);
        saveState();
        renderView();
        showToast('任务已删除。', {
          action: '撤销',
          onAction: () => {
            state.tasks.splice(Math.min(index, state.tasks.length), 0, removed);
            saveState();
            renderView();
          }
        });
        break;
      }
      case 'toggle-schedule': {
        const item = state.schedule.find((entry) => entry.id === actionEl.dataset.id);
        if (!item) break;
        item.done = !item.done;
        saveState();
        renderView();
        break;
      }
      case 'delete-schedule': {
        const index = state.schedule.findIndex((entry) => entry.id === actionEl.dataset.id);
        if (index < 0) break;
        const [removed] = state.schedule.splice(index, 1);
        saveState();
        renderView();
        showToast('日程已删除。', {
          action: '撤销',
          onAction: () => {
            state.schedule.splice(Math.min(index, state.schedule.length), 0, removed);
            saveState();
            renderView();
          }
        });
        break;
      }
      case 'delete-note': {
        const index = state.notes.findIndex((entry) => entry.id === actionEl.dataset.id);
        if (index < 0) break;
        const [removed] = state.notes.splice(index, 1);
        saveState();
        renderView();
        showToast('便签已删除。', {
          action: '撤销',
          onAction: () => {
            state.notes.splice(Math.min(index, state.notes.length), 0, removed);
            saveState();
            renderView();
          }
        });
        break;
      }
      case 'delete-link': {
        const index = state.links.findIndex((entry) => entry.id === actionEl.dataset.id);
        if (index < 0) break;
        const [removed] = state.links.splice(index, 1);
        saveState();
        renderView();
        if (modal.open) {
          fillModal(renderLinkManager());
        } else {
          showToast('快捷入口已删除。', {
            action: '撤销',
            onAction: () => {
              state.links.splice(Math.min(index, state.links.length), 0, removed);
              saveState();
              renderView();
            }
          });
        }
        break;
      }
      case 'copy-connect-url': {
        const code = modal.querySelector('.connect-url code');
        if (!code) break;
        const ok = await copyText(code.textContent.trim());
        if (ok) {
          const button = actionEl;
          const label = button.querySelector('.copy-label');
          button.innerHTML = `${icon('check')}<span class="copy-label">已复制</span>`;
          setTimeout(() => {
            if (button.isConnected) button.innerHTML = `${icon('copy')}<span class="copy-label">复制</span>`;
          }, 1600);
        } else {
          showToast('复制失败，请长按地址手动复制。', { tone: 'error' });
        }
        break;
      }
      case 'export-data': {
        exportBackup();
        break;
      }
      case 'import-data': {
        if (importFileInput) {
          importFileInput.value = '';
          importFileInput.click();
        }
        break;
      }
      case 'reset-demo': {
        openConfirm({
          eyebrow: 'RESET WORKSPACE',
          title: '恢复示例数据？',
          text: '当前的任务、便签、日程、快捷入口与专注记录将被替换为示例内容。',
          confirmLabel: '恢复示例',
          danger: true,
          onConfirm: () => {
            state = createSeedState();
            saveState();
            taskFilter = 'todo';
            renderView({ preserveDrafts: false });
            showToast('已恢复示例数据。');
          }
        });
        break;
      }
      case 'clear-data': {
        openConfirm({
          eyebrow: 'CLEAR WORKSPACE',
          title: '清空全部数据？',
          text: '任务、便签、日程、快捷入口与专注记录都会被移除，称呼设置也会重置。',
          confirmLabel: '清空数据',
          danger: true,
          onConfirm: () => {
            state = createEmptyState();
            saveState();
            taskFilter = 'todo';
            renderView({ preserveDrafts: false });
            showToast('已清空，从一张白纸开始。');
          }
        });
        break;
      }
      default:
        break;
    }
  });

  /* ------------------------------------------------------------------------
     File import, keyboard shortcuts, lifecycle
     ------------------------------------------------------------------------ */
  if (importFileInput) {
    importFileInput.addEventListener('change', async (event) => {
      const input = event.target;
      const file = input.files && input.files[0];
      input.value = '';
      if (file) await importBackupFromFile(file);
    });
  }

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (modal.open || confirmDialog.open) return;
    if (currentView !== 'home' && currentView !== 'focus') return;
    const target = event.target;
    if (isEditableTarget(target) || (target instanceof Element && target.closest('button, a'))) return;
    event.preventDefault();
    toggleTimer();
  });

  window.addEventListener('hashchange', () => {
    renderView({ animate: true });
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });

  window.addEventListener('pagehide', () => {
    if (state.focus.running && Number.isFinite(state.focus.endAt)) {
      state.focus.remainingMs = Math.max(0, state.focus.endAt - Date.now());
    }
    saveState();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (state.focus.running && Number.isFinite(state.focus.endAt)) {
        state.focus.remainingMs = Math.max(0, state.focus.endAt - Date.now());
      }
      saveState();
    } else {
      tickTimer();
    }
  });

  /* ------------------------------------------------------------------------
     Clock & service worker
     ------------------------------------------------------------------------ */
  function tickClock() {
    const now = new Date();
    if (topbarDateEl) topbarDateEl.textContent = `${pad2(now.getMonth() + 1)}.${pad2(now.getDate())} · 周${WEEK_SHORT[now.getDay()]}`;
    if (topbarTimeEl) topbarTimeEl.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
    if (!secure) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => {
        console.warn('NEXUS: Service Worker 注册失败', error);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  function init() {
    state = loadState();
    if (!state) {
      state = createSeedState();
      saveState();
    }
    currentView = getRoute();
    if (!VIEWS.includes(location.hash.replace(/^#\/?/, '').split('?')[0])) {
      history.replaceState(null, '', `${location.pathname}${location.search}#home`);
    }
    if (state.focus.running && Number.isFinite(state.focus.endAt) && state.focus.endAt <= Date.now()) {
      finishTimer(true);
    }
    if (state.focus.running) {
      state.focus.remainingMs = Math.max(0, state.focus.endAt - Date.now());
      updateTitleTimerOnly();
    }
    booted = true;
    renderView({ animate: false });
    tickClock();
    setInterval(tickClock, 1000);
    setInterval(tickTimer, 250);
    registerServiceWorker();
  }

  function updateTitleTimerOnly() {
    const f = state.focus;
    if (f.running) document.title = `${formatTimer(Math.max(0, f.endAt - Date.now()))} · ${f.mode === 'focus' ? '专注中' : '休息中'} — NEXUS`;
  }

  init();
})();
