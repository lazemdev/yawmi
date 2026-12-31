/* ============================================
   ⚽ يومي v4.2 — Extras 2: تذكير، إعدادات، تكرار، ترتيب بالسحب
============================================ */
'use strict';

/* ============================================
   5. تذكير محلي (Notification API)
============================================ */
function notifSupported() {
  return 'Notification' in window;
}

function explainNotifications() {
  showModal('🔔', 'إشعارات المهام', '', '' +
    '<p class="modal-line">هننبّهك قبل كل مهمة بـ5 دقايق. الإشعارات بتطلع من جهازك بس، ومفيش أي حاجة بتتبعت لأي مكان.</p>' +
    '<p class="modal-line muted">ملاحظة: التنبيه بيوصل والتطبيق مفتوح (حتى لو في الخلفية).</p>' +
    '<div class="modal-actions">' +
      '<button class="btn btn-success" onclick="requestNotifications()">تمام، فعّل الإشعارات</button>' +
      '<button class="btn btn-secondary" onclick="skipNotifications()">مش دلوقتي</button>' +
    '</div>');
}

function skipNotifications() {
  state.settings.notificationsAsked = true;
  saveState();
  closeModal();
  renderNotifPrompt();
}

function requestNotifications() {
  state.settings.notificationsAsked = true;
  saveState();

  if (!notifSupported()) {
    closeModal();
    showModal('🔕', 'المتصفح مش بيدعم الإشعارات', '', '<p class="modal-line">جرّب Chrome أو Edge، أو ثبّت التطبيق على الشاشة الرئيسية.</p>');
    return;
  }

  try {
    Notification.requestPermission().then(function(p) {
      closeModal();
      renderNotifPrompt();
      if (p === 'granted') {
        scheduleNotifications();
        showToast('✅ الإشعارات اتفعّلت');
        try { new Notification('يومي', { body: 'الإشعارات شغالة ✓' }); } catch (e) {}
      } else {
        showToast('الإشعارات مقفولة من إعدادات المتصفح');
      }
    }).catch(function() { closeModal(); });
  } catch (e) {
    closeModal();
  }
}

function renderNotifPrompt() {
  var el = $('notifPrompt');
  if (!el) return;

  if (!notifSupported() || state.settings.notificationsAsked) {
    el.innerHTML = '';
    el.classList.add('hidden');
    return;
  }

  el.classList.remove('hidden');
  el.innerHTML =
    '<div class="notif-prompt">' +
      '<div class="np-text">🔔 تفتح إشعارات المهام؟ هننبّهك قبل كل مهمة بـ5 دقايق.</div>' +
      '<div class="np-actions">' +
        '<button class="np-yes" onclick="explainNotifications()">فعّل</button>' +
        '<button class="np-no" onclick="skipNotifications()">بعدين</button>' +
      '</div>' +
    '</div>';
}

/* ============================================
   6. الإعدادات: الوضع الليلي + حجم الخط
============================================ */
var FONT_SIZES = [0.95, 1, 1.12];

function applyFontSize() {
  var idx = state.settings && typeof state.settings.fontSize === 'number' ? state.settings.fontSize : 1;
  var scale = FONT_SIZES[idx] || 1;
  document.documentElement.style.setProperty('--app-scale', scale);
  if (document.body) {
    document.body.style.zoom = scale === 1 ? '' : String(scale);
  }
}

function setFontSize(idx) {
  state.settings.fontSize = idx;
  saveState();
  applyFontSize();
  showSettings();
}

function setDark(on) {
  state.darkMode = !!on;
  document.body.classList.toggle('dark', state.darkMode);
  var btn = $('darkBtn');
  if (btn) btn.classList.toggle('alt', state.darkMode);
  saveState();
  showSettings();
}

function showSettings() {
  var badges = renderBadges();
  var fontIdx = state.settings.fontSize || 1;
  var notif = notifSupported() ? Notification.permission : 'unsupported';
  var notifLabel = notif === 'granted' ? 'مفعّلة ✓' : notif === 'denied' ? 'مقفولة من المتصفح' : notif === 'unsupported' ? 'المتصفح مش بيدعمها' : 'مقفولة';

  var fontBtns = ['صغير', 'عادي', 'كبير'].map(function(label, i) {
    return '<button class="seg-btn ' + (i === fontIdx ? 'on' : '') + '" onclick="setFontSize(' + i + ')">' + label + '</button>';
  }).join('');

  showModal('⚙️', 'الإعدادات', '', '' +
    '<div class="set-row"><span>🌙 الوضع الليلي</span>' +
      '<button class="switch-btn ' + (state.darkMode ? 'on' : '') + '" onclick="setDark(' + (!state.darkMode) + ')">' +
        (state.darkMode ? 'مفعّل' : 'مقفول') + '</button></div>' +
    '<div class="set-row"><span>🔊 الصوت</span>' +
      '<button class="switch-btn ' + (state.soundEnabled ? 'on' : '') + '" onclick="toggleSound();showSettings()">' +
        (state.soundEnabled ? 'مفعّل' : 'مقفول') + '</button></div>' +
    '<div class="set-row set-col"><span>🔤 حجم الخط</span><div class="seg">' + fontBtns + '</div></div>' +
    '<div class="set-row"><span>🔔 الإشعارات</span>' +
      '<button class="switch-btn ' + (notif === 'granted' ? 'on' : '') + '" onclick="' +
        (notif === 'granted' ? "showToast('الإشعارات مفعّلة')" : 'explainNotifications()') + '">' + notifLabel + '</button></div>' +
    '<div class="set-row"><span>📅 أيام في السجل</span><span class="set-val">' + Object.keys(dayStore()).length + '</span></div>' +
    '<div class="set-row"><span>🏆 الإنجازات</span><span class="set-val">' + badges.totalUnlocked + ' من ' + badges.totalBadges + '</span></div>' +
    '<div class="set-row"><span>📦 النسخة</span><span class="set-val">v' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '4.6') + '</span></div>');
}

/* ============================================
   7. تكرار المهام
============================================ */
function repeatTasksFor(key, existing) {
  var dow = keyToDate(key).getDay();
  var titles = {};
  (existing || []).forEach(function(t) { titles[t.title] = 1; });

  return (state.repeats || []).filter(function(r) {
    if (r.repeat === 'weekly' && r.weekday !== dow) return false;
    return !titles[r.title];
  }).map(function(r) {
    var startMin = timeToMinutes(r.startTime);
    var dur = r.minutes || 30;
    return {
      id: 'rep_' + r.id,
      start: minutesToTime(startMin),
      end: minutesToTime(startMin + dur),
      title: r.title,
      category: r.category || 'study',
      desc: '🔁 ' + (r.repeat === 'daily' ? 'كل يوم' : 'كل أسبوع'),
      startMin: startMin,
      endMin: startMin + dur,
      repeatId: r.id
    };
  });
}

function openRepeatMenu(taskId) {
  var day = getDay(todayKey());
  if (!day) return;
  var task = (day.tasks || []).find(function(t) { return t.id === taskId; });
  if (!task) return;

  var existing = (state.repeats || []).find(function(r) { return r.title === task.title; });

  showModal('🔁', 'تكرار المهمة', '', '' +
    '<p class="modal-line">' + task.title + '</p>' +
    '<div class="modal-actions modal-col">' +
      '<button class="btn ' + (existing && existing.repeat === 'daily' ? 'btn-success' : 'btn-secondary') + '" onclick="setRepeat(\'' + taskId + '\',\'daily\')">كل يوم</button>' +
      '<button class="btn ' + (existing && existing.repeat === 'weekly' ? 'btn-success' : 'btn-secondary') + '" onclick="setRepeat(\'' + taskId + '\',\'weekly\')">كل أسبوع (نفس اليوم)</button>' +
      (existing ? '<button class="btn btn-danger" onclick="setRepeat(\'' + taskId + '\',null)">إلغاء التكرار</button>' : '') +
    '</div>');
}

function setRepeat(taskId, kind) {
  var day = getDay(todayKey());
  if (!day) return;
  var task = (day.tasks || []).find(function(t) { return t.id === taskId; });
  if (!task) return;

  state.repeats = (state.repeats || []).filter(function(r) { return r.title !== task.title; });

  if (kind) {
    state.repeats.push({
      id: eid('r'),
      title: task.title,
      category: task.category,
      minutes: Math.max(5, task.endMin - task.startMin),
      startTime: task.start,
      repeat: kind,
      weekday: keyToDate(todayKey()).getDay(),
      desc: task.desc
    });
    task.repeat = kind;
    showToast(kind === 'daily' ? '🔁 هتتكرر كل يوم' : '🔁 هتتكرر كل أسبوع');
  } else {
    delete task.repeat;
    showToast('اتلغى التكرار');
  }

  saveState();
  closeModal();
  renderSchedule();
}

/* ============================================
   8. ترتيب المهام بالسحب
============================================ */
function applyOrder(ids) {
  var key = viewDayKey();
  if (key !== todayKey()) { showToast('الأيام القديمة للقراءة بس'); return; }

  var day = getDay(key);
  if (!day || !day.tasks) return;

  var map = {};
  day.tasks.forEach(function(t) { map[t.id] = t; });
  var ordered = ids.map(function(id) { return map[id]; }).filter(Boolean);
  if (ordered.length !== day.tasks.length) return;

  var startMin = Math.min.apply(null, ordered.map(function(t) { return t.startMin; }));
  ordered.forEach(function(t) {
    var dur = Math.max(5, t.endMin - t.startMin);
    t.startMin = startMin;
    t.endMin = startMin + dur;
    t.start = minutesToTime(t.startMin);
    t.end = minutesToTime(t.endMin);
    startMin += dur;
  });

  day.tasks = ordered;
  saveState();
  renderSchedule();
  showToast('↕️ اترتبت المهام واتظبطت أوقاتها');
}

function enableDrag() {
  var timeline = $('timeline');
  if (!timeline) return;

  [].slice.call(timeline.querySelectorAll('.task')).forEach(function(card) {
    var handle = card.querySelector('.drag-handle');
    if (!handle) return;

    handle.addEventListener('pointerdown', function(e) {
      if (viewDayKey() !== todayKey()) return;
      e.preventDefault();
      card.classList.add('dragging');

      var move = function(ev) {
        var others = [].slice.call(timeline.querySelectorAll('.task')).filter(function(c) {
          return c !== card;
        });
        var placed = false;

        for (var i = 0; i < others.length; i++) {
          var r = others[i].getBoundingClientRect();
          if (ev.clientY < r.top + r.height / 2) {
            timeline.insertBefore(card, others[i]);
            placed = true;
            break;
          }
        }

        if (!placed) timeline.appendChild(card);
      };

      var up = function() {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        card.classList.remove('dragging');
        var ids = [].slice.call(timeline.querySelectorAll('.task')).map(function(c) {
          return c.getAttribute('data-task-id');
        }).filter(Boolean);
        applyOrder(ids);
      };

      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
  });
}

/* ---------- تزيين كروت المهام ---------- */
function decorateTasks() {
  var timeline = $('timeline');
  if (!timeline) return;

  var key = viewDayKey();
  var day = getDay(key);
  var tasks = (day && day.tasks) || [];
  var isToday = key === todayKey();
  var cards = [].slice.call(timeline.querySelectorAll('.task'));

  cards.forEach(function(card, idx) {
    var task = tasks[idx];
    if (!task) return;
    card.setAttribute('data-task-id', task.id);

    if (isToday && !card.querySelector('.drag-handle')) {
      var handle = document.createElement('button');
      handle.className = 'drag-handle';
      handle.setAttribute('title', 'اسحب لترتيب المهام');
      handle.innerHTML = '<svg viewBox="0 0 24 24" class="ico"><use href="#i-drag"/></svg>';
      card.appendChild(handle);
    }

    if (isToday && !card.querySelector('.task-tools')) {
      var tools = document.createElement('div');
      tools.className = 'task-tools';

      var focusBtn = document.createElement('button');
      focusBtn.className = 'tool-btn';
      focusBtn.innerHTML = '⏱️ تركيز';
      focusBtn.onclick = function() { startFocus(task.id); };
      tools.appendChild(focusBtn);

      var repBtn = document.createElement('button');
      repBtn.className = 'tool-btn' + (task.repeat || task.repeatId ? ' on' : '');
      repBtn.innerHTML = '🔁';
      repBtn.title = 'تكرار';
      repBtn.onclick = function() { openRepeatMenu(task.id); };
      tools.appendChild(repBtn);

      card.appendChild(tools);
    }
  });

  enableDrag();
}

/* ============================================
   9. التهيئة والربط مع app.js
============================================ */
var _renderScheduleBase = renderSchedule;
renderSchedule = function() {
  _renderScheduleBase();
  decorateTasks();
  renderExtras();
  renderNotifPrompt();
};

var _renderStatsBase = renderStats;
renderStats = function() {
  _renderStatsBase();
  renderExtras();
};

var _commitDayBase = commitDay;
commitDay = function(key, tasks, meta) {
  var extra = repeatTasksFor(key, tasks);
  return _commitDayBase(key, tasks.concat(extra), meta);
};

var _buildWeekBase = buildWeekFromInputs;
buildWeekFromInputs = function(inputs) {
  var n = _buildWeekBase(inputs);
  var key = todayKey();
  var end = keyMinusDays(key, -(6 - keyToDate(key).getDay()));
  var cursor = key;

  while (cursor <= end) {
    var day = getDay(cursor);
    if (day && day.tasks && day.tasks.length) {
      var extra = repeatTasksFor(cursor, day.tasks);
      if (extra.length) day.tasks = day.tasks.concat(extra);
    }
    cursor = keyMinusDays(cursor, -1);
  }

  saveState();
  return n;
};

document.addEventListener('DOMContentLoaded', function() {
  ensureExtrasState();
  applyFontSize();
  renderExtras();
  renderNotifPrompt();
  if (state.focus) renderFocusBar();
  if (notifSupported() && Notification.permission === 'granted' && state.schedule.length) {
    scheduleNotifications();
  }
});
