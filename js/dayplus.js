/* ============================================
   ⚽ يومي — الواجبات بموعد + المراجعة المستحقة + الامتحانات + اللي فات
   ملف صغير مستقل: مفيش مكتبات، ومفيش شغل تقيل على الموبايل
============================================ */

'use strict';

/* ---------- أدوات ---------- */
function dpEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function dpDayLabel(due) {
  if (!due) return '';
  var t = todayKey();
  if (due === t) return 'النهارده';
  var diff = Math.round((keyToDate(due) - keyToDate(t)) / 86400000);
  if (diff === 1) return 'بكرة';
  if (diff === -1) return 'فات يوم';
  if (diff > 1 && diff < 7) return 'بعد ' + diff + ' أيام';
  if (diff < -1) return 'فات ' + Math.abs(diff) + ' أيام';
  return shortDate(due);
}

function dpHwList() {
  if (!Array.isArray(state.homework)) state.homework = [];
  return state.homework;
}

function dpEnsureHomework(name, due) {
  name = String(name || '').trim();
  if (!name) return null;
  due = due || todayKey();
  var found = dpHwList().filter(function(h) { return h.name === name && h.due === due; })[0];
  if (found) return found;
  var item = { id: eid('hw'), name: name, due: due, done: false, doneAt: null };
  dpHwList().push(item);
  return item;
}

/* أول فاضي بعد المدرسة، عشان الواجب مايتحطش فوق حصة أو تمرين */
function dpFindSlot(day, mins) {
  var se = timeToMinutes((state.inputs && state.inputs.schoolEnd) || '14:30');
  var from = Math.max(15 * 60, (se || 0) + 30);
  var to = 21 * 60;
  var busy = ((day && day.tasks) || []).map(function(t) { return [t.startMin, t.endMin]; })
    .sort(function(a, b) { return a[0] - b[0]; });
  for (var t = from; t + mins <= to; t += 15) {
    var clash = busy.some(function(b) { return t < b[1] && (t + mins) > b[0]; });
    if (!clash) return t;
  }
  return Math.max(from, to - mins);
}

function dpAddTaskToDay(key, title, mins, category, extra) {
  var day = getDay(key);
  if (!day) return null;
  if (!day.tasks) day.tasks = [];
  var start = (extra && typeof extra.startMin === 'number') ? extra.startMin : dpFindSlot(day, mins);
  var task = {
    id: eid('t'),
    title: title,
    desc: (extra && extra.desc) || '',
    category: category || 'study',
    start: minutesToTime(start),
    end: minutesToTime(start + mins),
    startMin: start,
    endMin: start + mins
  };
  if (extra && extra.hwId) task.hwId = extra.hwId;
  day.tasks.push(task);
  day.tasks.sort(function(a, b) { return a.startMin - b.startMin; });
  saveState();
  return task;
}

/* يحط كل واجب في خطة يوم تسليمه (النهارده أو أي يوم جاي بنشوفه) */
function dpSyncDay(key) {
  if (!key || key < todayKey()) return false;
  var day = getDay(key);
  if (!day) return false;
  var tasks = day.tasks || (day.tasks = []);
  var added = false;

  dpHwList().forEach(function(h) {
    if (h.done || h.due !== key) return;
    var has = tasks.some(function(t) { return t.hwId === h.id; });
    if (has) return;
    var start = dpFindSlot(day, 30);
    tasks.push({
      id: eid('t'),
      title: '📚 ' + (/^واجب/.test(h.name) ? h.name : 'واجب: ' + h.name),
      desc: 'التسليم ' + dpDayLabel(h.due),
      category: 'study',
      start: minutesToTime(start),
      end: minutesToTime(start + 30),
      startMin: start,
      endMin: start + 30,
      hwId: h.id
    });
    added = true;
  });

  if (added) {
    tasks.sort(function(a, b) { return a.startMin - b.startMin; });
    saveState();
  }
  return added;
}

/* ---------- كارت الواجبات ---------- */
function renderHomeworkCard() {
  var card = $('homeworkCard');
  if (!card) return;

  var list = dpHwList();
  var open = list.filter(function(h) { return !h.done; })
    .sort(function(a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
  var done = list.filter(function(h) { return h.done; })
    .sort(function(a, b) { return (a.doneAt || '') < (b.doneAt || '') ? 1 : -1; })
    .slice(0, 3);

  if (!open.length && !done.length) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');

  var html = '<h2><span class="title-text">📚 الواجبات</span>' +
    '<button class="hw-add" onclick="dpOpenQuick(\'homework\')">+ واجب</button></h2>';

  if (open.length) {
    html += '<div class="hw-list">' + open.map(function(h) {
      var late = h.due < todayKey();
      return '<div class="hw-row' + (late ? ' late' : '') + '">' +
        '<button class="hw-check" onclick="dpToggleHomework(\'' + h.id + '\')" title="خلصت"></button>' +
        '<div class="hw-main">' +
          '<div class="hw-name">' + dpEsc(h.name) + '</div>' +
          '<div class="hw-due">' + (late ? '⚠️ ' : '') + dpDayLabel(h.due) + '</div>' +
        '</div>' +
        (late ? '<button class="hw-later" onclick="dpPostponeHomework(\'' + h.id + '\')">أجّل لبكرة</button>' : '') +
        '<button class="hw-del" onclick="dpRemoveHomework(\'' + h.id + '\')" title="حذف">×</button>' +
      '</div>';
    }).join('') + '</div>';
  } else {
    html += '<p class="hw-empty">مفيش واجبات مفتوحة. ضيف واحد وأنا هحطه في خطة يوم التسليم.</p>';
  }

  if (done.length) {
    html += '<div class="hw-done-title">خلصت</div><div class="hw-list">' + done.map(function(h) {
      return '<div class="hw-row done">' +
        '<button class="hw-check on" onclick="dpToggleHomework(\'' + h.id + '\')">✓</button>' +
        '<div class="hw-main">' +
          '<div class="hw-name">' + dpEsc(h.name) + '</div>' +
          '<div class="hw-due">' + dpDayLabel(h.due) + '</div>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  card.innerHTML = html;
}

function dpToggleHomework(id) {
  var h = dpHwList().filter(function(x) { return x.id === id; })[0];
  if (!h) return;
  h.done = !h.done;
  h.doneAt = h.done ? new Date().toISOString() : null;

  var day = getDay(todayKey());
  var task = (day && day.tasks) ? day.tasks.filter(function(t) { return t.hwId === h.id; })[0] : null;
  saveState();

  if (task && !!day.completed[task.id] !== h.done) {
    toggleTask(task.id);
    return;
  }

  renderSchedule();
  showToast(h.done ? '✅ خلصت: ' + h.name : 'رجع مفتوح: ' + h.name);
  playTick();
}

function dpRemoveHomework(id) {
  var list = dpHwList();
  var idx = -1;
  for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
  if (idx < 0) return;
  var name = list[idx].name;
  list.splice(idx, 1);

  var day = getDay(todayKey());
  if (day && day.tasks) {
    day.tasks = day.tasks.filter(function(t) {
      if (t.hwId === id) { delete day.completed[t.id]; return false; }
      return true;
    });
  }

  saveState();
  renderSchedule();
  showToast('اتشال: ' + name);
}

/* الواجب اللي فات معاده: زحلقه لبكرة وامشي وراه في الخطة */
function dpPostponeHomework(id) {
  var h = dpHwList().filter(function(x) { return x.id === id; })[0];
  if (!h) return;
  var oldDue = h.due;
  h.due = keyMinusDays(todayKey(), -1);

  var oldDay = getDay(oldDue);
  if (oldDay && oldDay.tasks) {
    oldDay.tasks = oldDay.tasks.filter(function(t) {
      if (t.hwId === id) { delete oldDay.completed[t.id]; return false; }
      return true;
    });
  }

  saveState();
  dpSyncDay(h.due);
  renderSchedule();
  showToast('📚 اتأجل لبكرة: ' + h.name);
  playTick();
}

/* ---------- حصص المدرسة النهارده ---------- */
function dpSchoolMap() {
  if (!state.inputs || typeof state.inputs !== 'object') return {};
  if (!state.inputs.school || typeof state.inputs.school !== 'object') state.inputs.school = {};
  return state.inputs.school;
}

function dpSubjectsFor(key) {
  var map = dpSchoolMap();
  var dow = keyToDate(key).getDay();
  return dpSplitSubjects(map[String(dow)] || '');
}

function renderSchoolCard() {
  var card = $('schoolCard');
  if (!card) return;

  var today = todayKey();
  var tomorrow = keyMinusDays(today, -1);
  var now = dpSubjectsFor(today);
  var next = dpSubjectsFor(tomorrow);

  if (!now.length && !next.length) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');

  var html = '<h2><span class="title-text">🏫 حصص النهارده</span></h2>';

  if (now.length) {
    html += '<div class="class-chips">' + now.map(function(s, i) {
      return '<span class="class-chip"><b>' + (i + 1) + '</b>' + dpEsc(s) + '</span>';
    }).join('') + '</div>';
  } else {
    html += '<p class="hw-empty">مفيش حصص مسجّلة النهارده.</p>';
  }

  if (next.length) {
    html += '<p class="class-next">🎒 بكرة: ' + next.map(function(s) { return dpEsc(s); }).join(' · ') + '</p>';
  }

  card.innerHTML = html;
}

/* ---------- اللي فات من غير ما خلصه ---------- */
function dpCarriedMap() {
  if (!state.carried || typeof state.carried !== 'object') state.carried = {};
  return state.carried;
}

function dpIsWorkTask(t) {
  if (!t) return false;
  if (t.hwId || t.examFor) return true;
  return t.category === 'study';
}

function dpMissedList(daysBack) {
  daysBack = daysBack || 3;
  var carried = dpCarriedMap();
  var out = [];
  for (var i = 1; i <= daysBack; i++) {
    var key = keyMinusDays(todayKey(), i);
    var day = getDay(key);
    if (!day || !day.tasks) continue;
    var done = day.completed || {};
    day.tasks.forEach(function(t) {
      if (!t || done[t.id]) return;
      if (!dpIsWorkTask(t)) return;
      if (carried[t.id]) return;
      out.push({ key: key, task: t });
    });
  }
  return out;
}

function renderMissedCard() {
  var card = $('missedCard');
  if (!card) return;

  var missed = dpMissedList(3);
  if (!missed.length) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');

  var html = '<h2><span class="title-text">⏰ فات من غير ما تخلص</span></h2>' +
    '<div class="hw-list">' + missed.slice(0, 5).map(function(m) {
      return '<div class="hw-row">' +
        '<div class="hw-main">' +
          '<div class="hw-name">' + dpEsc(m.task.title) + '</div>' +
          '<div class="hw-due">' + dpDayLabel(m.key) + ' • ' + formatTime12(m.task.start) + '</div>' +
        '</div>' +
        '<button class="hw-later" onclick="dpCarryTask(\'' + m.key + '\',\'' + m.task.id + '\')">← النهارده</button>' +
      '</div>';
    }).join('') + '</div>';

  if (missed.length > 1) {
    html += '<button class="btn btn-small" style="margin-top:10px;" onclick="dpCarryAll()">ضيف الكل لخطة النهارده</button>';
  }

  card.innerHTML = html;
}

function dpCarryTask(fromKey, taskId) {
  var day = getDay(fromKey);
  if (!day || !day.tasks) return;
  var src = day.tasks.filter(function(t) { return t.id === taskId; })[0];
  if (!src) return;

  var carried = dpCarriedMap();
  if (carried[taskId]) { showToast('اتنقلت خلاص'); return; }

  var mins = Math.max(15, (src.endMin || 0) - (src.startMin || 0) || 30);
  var t = dpAddTaskToDay(todayKey(), src.title, mins, src.category || 'study',
    { desc: src.desc || ('فات من ' + dpDayLabel(fromKey)) });
  if (!t) return;
  t.carriedFrom = fromKey;
  if (src.hwId) t.hwId = src.hwId;
  if (src.examFor) t.examFor = src.examFor;

  carried[taskId] = todayKey();
  saveState();
  renderSchedule();
  showToast('⏰ اتنقلت لخطة النهارده: ' + src.title);
  playTick();
}

function dpCarryAll() {
  var missed = dpMissedList(3);
  if (!missed.length) return;
  var n = 0;
  missed.slice(0, 8).forEach(function(m) {
    var day = getDay(m.key);
    if (!day) return;
    var src = m.task;
    var carried = dpCarriedMap();
    if (carried[src.id]) return;
    var mins = Math.max(15, (src.endMin || 0) - (src.startMin || 0) || 30);
    var t = dpAddTaskToDay(todayKey(), src.title, mins, src.category || 'study',
      { desc: src.desc || ('فات من ' + dpDayLabel(m.key)) });
    if (!t) return;
    t.carriedFrom = m.key;
    if (src.hwId) t.hwId = src.hwId;
    if (src.examFor) t.examFor = src.examFor;
    carried[src.id] = todayKey();
    n++;
  });
  saveState();
  renderSchedule();
  showToast(n ? '⏰ ضفت ' + n + ' مهمة لخطة النهارده' : 'مفيش حاجة تتنقل');
}

/* ---------- الامتحانات القريبة ---------- */
function dpExamList() {
  if (!Array.isArray(state.exams)) state.exams = [];
  return state.exams;
}

function dpDaysToExam(date) {
  return Math.round((keyToDate(date) - keyToDate(todayKey())) / 86400000);
}

function dpExamLabel(date) {
  var d = dpDaysToExam(date);
  if (d === 0) return 'النهارده';
  if (d === 1) return 'بكرة';
  if (d === 2) return 'بعد يومين';
  if (d > 2 && d < 11) return 'فاضل ' + d + ' أيام';
  if (d > 10) return 'فاضل ' + d + ' يوم';
  return shortDate(date);
}

function renderExamCard() {
  var card = $('examCard');
  if (!card) return;

  var list = dpExamList().filter(function(ex) { return ex && ex.date; })
    .slice()
    .sort(function(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });

  var today = todayKey();
  var upcoming = list.filter(function(ex) { return ex.date >= today; });
  var recent = list.filter(function(ex) { return ex.date < today && dpDaysToExam(ex.date) >= -3; });

  if (!upcoming.length && !recent.length) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');

  var html = '<h2><span class="title-text">📅 امتحانات قريبة</span>' +
    '<button class="hw-add" onclick="switchTab(\'input\')">+ امتحان</button></h2>';

  if (upcoming.length) {
    html += '<div class="hw-list">' + upcoming.slice(0, 4).map(function(ex) {
      var d = dpDaysToExam(ex.date);
      var soon = d <= 2;
      var inPlan = dpExamInPlanToday(ex.subject);
      return '<div class="exam-row' + (soon ? ' soon' : '') + '">' +
        '<div class="hw-main">' +
          '<div class="hw-name">' + dpEsc(ex.subject) + '</div>' +
          '<div class="hw-due">' + (soon ? '⚠️ ' : '') + dpExamLabel(ex.date) + ' • ' + shortDate(ex.date) + '</div>' +
        '</div>' +
        (inPlan
          ? '<span class="exam-in">✅ في الخطة</span>'
          : (d <= 1
            ? '<button class="exam-rev" onclick="dpAddExamRevision(\'' + ex.id + '\')">➕ مراجعة</button>'
            : '<button class="exam-rev" onclick="dpSpreadExamRevision(\'' + ex.id + '\')">🗓️ وزّع المراجعة</button>')) +
        '<button class="hw-del" onclick="dpRemoveExam(\'' + ex.id + '\')" title="حذف">×</button>' +
      '</div>';
    }).join('') + '</div>';
  } else {
    html += '<p class="hw-empty">مفيش امتحانات جاية. ضيف امتحان وأنا هعدّ لك الأيام.</p>';
  }

  if (recent.length) {
    html += '<div class="hw-done-title">عدّت</div><div class="hw-list">' + recent.map(function(ex) {
      return '<div class="hw-row done">' +
        '<div class="hw-main"><div class="hw-name">' + dpEsc(ex.subject) + '</div>' +
        '<div class="hw-due">' + shortDate(ex.date) + '</div></div>' +
        '<button class="hw-del" onclick="dpRemoveExam(\'' + ex.id + '\')" title="حذف">×</button>' +
      '</div>';
    }).join('') + '</div>';
  }

  card.innerHTML = html;
}

function dpExamInPlanToday(subject) {
  var day = getDay(todayKey());
  var want = 'مراجعة ' + String(subject || '').trim();
  return !!(day && (day.tasks || []).some(function(t) { return t.examFor && t.examFor === subject; })) ||
    !!(day && (day.tasks || []).some(function(t) { return String(t.title || '').indexOf(want) === 0; }));
}

function dpAddExamRevision(id) {
  var ex = dpExamList().filter(function(x) { return x.id === id; })[0];
  if (!ex) return;
  if (dpExamInPlanToday(ex.subject)) {
    showToast('✅ مراجعة ' + ex.subject + ' في خطة النهارده');
    return;
  }

  var d = dpDaysToExam(ex.date);
  var mins = d <= 2 ? 45 : 30;
  var t = dpAddTaskToDay(todayKey(), '📅 مراجعة ' + ex.subject, mins, 'study',
    { desc: d > 0 ? 'قبل الامتحان بـ ' + dpExamLabel(ex.date) : 'امتحان النهارده' });
  if (t) t.examFor = ex.subject;

  saveState();
  renderSchedule();
  showToast('📅 ضفت مراجعة ' + ex.subject + ' لخطة النهارده');
  playTick();
}

/* وزّع المراجعة على الأيام اللي فاضلة قبل الامتحان */
function dpSpreadExamRevision(id) {
  var ex = dpExamList().filter(function(x) { return x.id === id; })[0];
  if (!ex) return;

  var days = dpDaysToExam(ex.date);
  if (days < 0) { showToast('الامتحان ده عدّى خلاص'); return; }

  var limit = Math.min(days, 6);
  var added = 0;

  for (var i = 0; i <= limit; i++) {
    var key = keyMinusDays(todayKey(), -i);
    var day = ensureDay(key);
    var exists = (day.tasks || []).some(function(t) { return t.examFor === ex.subject; });
    if (exists) continue;

    var mins = (days - i) <= 2 ? 45 : 30;
    var t = dpAddTaskToDay(key, '📅 مراجعة ' + ex.subject, mins, 'study',
      { desc: 'مراجعة قبل امتحان ' + shortDate(ex.date) });
    if (t) { t.examFor = ex.subject; added++; }
  }

  saveState();
  renderSchedule();
  showToast(added ? '📅 وزّعت ' + added + ' مراجعة قبل ' + ex.subject : 'المراجعة متوزّعة خلاص');
  playTick();
}

function dpRemoveExam(id) {
  var list = dpExamList();
  var idx = -1;
  for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
  if (idx < 0) return;
  var subject = list[idx].subject;
  list.splice(idx, 1);

  // شيل صف الإدخال بتاعه كمان عشان مايرجعش مع البناء الجاي
  var rows = document.querySelectorAll('#examList .exam-item');
  rows.forEach(function(row) {
    var n = row.querySelector('.exam-name');
    if (n && n.value.trim() === subject) row.remove();
  });

  saveState();
  renderSchedule();
  showToast('اتشال: ' + subject);
}

/* ---------- المراجعة المستحقة النهارده ---------- */
function dpHasQuranPlanToday() {
  var day = getDay(todayKey());
  return !!(day && (day.tasks || []).some(function(t) { return t.quranKind; }));
}

function dpTodayQuranPages() {
  var t = todayKey();
  var log = (state.quran && state.quran.log) ? state.quran.log : [];
  return log.reduce(function(n, e) {
    return n + (e.date === t ? (parseInt(e.amount, 10) || 0) : 0);
  }, 0);
}

function dpQuranTarget() {
  var i = state.inputs || {};
  return (parseInt(i.quranNew, 10) || 0) + (parseInt(i.quranRecent, 10) || 0) + (parseInt(i.quranOld, 10) || 0);
}

function dpLogQuranPage() {
  var due = (typeof quranDueToday === 'function') ? quranDueToday() : [];
  var kind = due[0] || 'new';
  if (typeof quranLog === 'function') quranLog(kind, 1);
  renderSchedule();
  renderQuranDueCard();
}

function renderQuranDueCard() {
  var card = $('quranDueCard');
  if (!card) return;
  if (typeof quranDueToday !== 'function' || typeof QURAN_KINDS === 'undefined') {
    card.classList.add('hidden');
    return;
  }

  var due = quranDueToday();
  var target = dpQuranTarget();
  var done = dpTodayQuranPages();

  if (!due.length && !target) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');

  var html = '<h2><span class="title-text">📖 الحفظ النهارده</span></h2>';

  if (target) {
    var pct = Math.min(100, Math.round(done / target * 100));
    html += '<div class="qdue-progress">' +
      '<div class="qdue-line"><span>صفحات النهارده</span><strong>' + done + ' من ' + target + '</strong></div>' +
      '<div class="qdue-bar"><i style="width:' + pct + '%"></i></div>' +
    '</div>';
  }

  if (due.length) {
    var names = due.map(function(k) { return QURAN_KINDS[k].label; }).join(' · ');
    html += '<p class="qdue-text">مستحق: ' + names + '</p>' +
      (dpHasQuranPlanToday()
        ? '<p class="qdue-note">✅ مضيفة في خطة النهارده</p>'
        : '<button class="btn btn-small" onclick="dpAddQuranPlan()">ضيفها لخطة النهارده</button>');
  }

  html += '<div class="qdue-actions"><button class="link-btn qdue-add" onclick="dpLogQuranPage()">+ سجّل صفحة</button></div>';
  card.innerHTML = html;
}

function dpAddQuranPlan() {
  var due = (typeof quranDueToday === 'function') ? quranDueToday() : [];
  if (!due.length) return;

  due.forEach(function(k) {
    var t = dpAddTaskToDay(todayKey(), '📖 مراجعة قرآن — ' + QURAN_KINDS[k].label, 20, 'quran',
      { desc: 'من متابعة الحفظ' });
    if (t) t.quranKind = k;
  });

  saveState();
  renderSchedule();
  showToast('📖 ضفت ' + due.length + ' مراجعة لخطة النهارده');
}

/* ---------- مهمة / واجب على السريع ---------- */
function dpOpenQuick(mode) {
  var ov = $('quickOverlay');
  if (!ov) return;

  ov.setAttribute('data-mode', mode);
  $('quickTitle').textContent = mode === 'homework' ? 'واجب جديد' : 'مهمة جديدة';
  $('quickName').value = '';
  $('quickName').placeholder = mode === 'homework' ? 'اسم المادة والواجب' : 'اسم المهمة';

  $('quickDateWrap').classList.toggle('hidden', mode !== 'homework');
  $('quickTimeWrap').classList.toggle('hidden', mode === 'homework');
  $('quickCatWrap').classList.toggle('hidden', mode === 'homework');

  $('quickDate').value = todayKey();
  $('quickTime').value = minutesToTime(dpFindSlot(getDay(todayKey()) || { tasks: [] }, 30));

  ov.classList.add('show');
  setTimeout(function() { try { $('quickName').focus(); } catch (e) {} }, 60);
}

function dpCloseQuick() {
  var ov = $('quickOverlay');
  if (ov) ov.classList.remove('show');
}

function dpSaveQuick() {
  var ov = $('quickOverlay');
  var mode = ov ? ov.getAttribute('data-mode') : 'task';
  var name = ($('quickName').value || '').trim();
  if (!name) { showToast('اكتب اسم الحاجة الأول'); return; }

  if (mode === 'homework') {
    var due = $('quickDate').value || todayKey();
    dpEnsureHomework(name, due);
    saveState();
    dpSyncDay(due);
    dpCloseQuick();
    renderSchedule();
    showToast('📚 اتضاف: ' + name + ' — ' + dpDayLabel(due));
    playTick();
    return;
  }

  var timeVal = $('quickTime').value || minutesToTime(dpFindSlot(getDay(todayKey()) || { tasks: [] }, 30));
  var start = timeToMinutes(timeVal);
  dpAddTaskToDay(todayKey(), name, 30, $('quickCat').value || 'study', { startMin: start });
  dpCloseQuick();
  renderSchedule();
  showToast('➕ اتضافت الساعة ' + formatTime12(timeVal));
  playTick();
}

function dpRemoveTask(id) {
  var key = todayKey();
  var day = getDay(key);
  if (!day || !day.tasks) return;
  var task = day.tasks.filter(function(t) { return t.id === id; })[0];
  if (!task) return;
  day.tasks = day.tasks.filter(function(t) { return t.id !== id; });
  delete day.completed[id];
  saveState();
  renderSchedule();
  showToast('اتشالت: ' + task.title);
}

/* زرار حذف في أدوات المهمة (النهارده بس) */
function dpDecorateDelete() {
  var timeline = $('timeline');
  if (!timeline) return;
  if (viewDayKey() !== todayKey()) return;

  var day = getDay(todayKey());
  var tasks = (day && day.tasks) || [];
  var cards = [].slice.call(timeline.querySelectorAll('.task'));

  cards.forEach(function(card, idx) {
    var task = tasks[idx];
    if (!task) return;
    var tools = card.querySelector('.task-tools');
    if (!tools || tools.querySelector('.dp-del')) return;
    var b = document.createElement('button');
    b.className = 'tool-btn dp-del';
    b.innerHTML = '🗑️ حذف';
    b.onclick = function() { dpRemoveTask(task.id); };
    tools.appendChild(b);
  });
}

/* الواجبات اللي اتكتبت في شاشة الإدخال تتسجل في المتابعة */
function dpHarvestForm() {
  try {
    if (typeof collectExams === 'function' && $('examList')) {
      var found = collectExams();
      if (found.length) {
        var have = dpExamList();
        found.forEach(function(ex) {
          var dup = have.some(function(h) { return h.subject === ex.subject && h.date === ex.date; });
          if (!dup) have.push(ex);
        });
        saveState();
      }
    }
  } catch (e) {}
  var list = (typeof collectHomeworks === 'function') ? collectHomeworks() : [];
  if (!list.length) return;
  var before = dpHwList().length;
  list.forEach(function(h) { if (h.name) dpEnsureHomework(h.name, h.due); });
  if (dpHwList().length !== before) {
    saveState();
    dpSyncDay(todayKey());
    renderSchedule();
  }
}

/* ---------- الربط ---------- */
var _dpRenderSchedule = renderSchedule;
renderSchedule = function() {
  try { dpSyncDay(viewDayKey() || todayKey()); } catch (e) {}
  _dpRenderSchedule.apply(null, arguments);
  try { renderSchoolCard(); renderMissedCard(); renderExamCard(); renderHomeworkCard(); renderQuranDueCard(); dpDecorateDelete(); } catch (e) {}
};

var _dpGenerate = generateSchedule;
generateSchedule = function() {
  var r = _dpGenerate.apply(null, arguments);
  try { dpHarvestForm(); } catch (e) {}
  return r;
};

var _dpQuickPlan = startQuickPlan;
startQuickPlan = function() {
  var r = _dpQuickPlan.apply(null, arguments);
  try { dpHarvestForm(); } catch (e) {}
  return r;
};

document.addEventListener('DOMContentLoaded', function() {
  try { renderSchoolCard(); renderMissedCard(); renderExamCard(); renderHomeworkCard(); renderQuranDueCard(); } catch (e) {}
});
