/* ============================================
   ⚽ يومي v4.2 — Extras: قرآن، تركيز، ملاحظات، أهداف، رسوم
   ملف إضافي بدون أي مكتبات — يعتمد على app.js
============================================ */
'use strict';

/* ---------- حالة إضافية ---------- */
function ensureExtrasState() {
  if (!state.quran || typeof state.quran !== 'object') state.quran = { log: [] };
  if (!Array.isArray(state.quran.log)) state.quran.log = [];
  if (!state.study || typeof state.study !== 'object') state.study = {};
  if (!state.taskFocus || typeof state.taskFocus !== 'object') state.taskFocus = {};
  if (!state.notes || typeof state.notes !== 'object') state.notes = {};
  if (!state.goals || typeof state.goals !== 'object') state.goals = {};
  if (!state.repeats || !Array.isArray(state.repeats)) state.repeats = [];
  if (!state.settings || typeof state.settings !== 'object') {
    state.settings = { fontSize: 1, notificationsAsked: false };
  }
  if (typeof state.settings.fontSize !== 'number') state.settings.fontSize = 1;
  if (state.focus === undefined) state.focus = null;
}

function eid(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* ---------- تواريخ ---------- */
function weekStartOf(key) {
  var d = keyToDate(key);
  d.setDate(d.getDate() - d.getDay());
  return dateKey(d);
}

function shortDate(key) {
  var d = keyToDate(key);
  return d.getDate() + '/' + (d.getMonth() + 1);
}

/* ============================================
   1. متابعة حفظ القرآن
   المستحق = آخر مراجعة + الفاصل (جديد 1 يوم، قريب 3، بعيد 7)
============================================ */
var QURAN_KINDS = {
  new:    { label: 'جديد',  interval: 1, cls: 'q-new' },
  recent: { label: 'قريب',  interval: 3, cls: 'q-recent' },
  old:    { label: 'بعيد',  interval: 7, cls: 'q-old' }
};

function quranLast(kind) {
  var log = state.quran.log;
  for (var i = log.length - 1; i >= 0; i--) {
    if (log[i].kind === kind) return log[i];
  }
  return null;
}

function quranDue(kind) {
  var last = quranLast(kind);
  var info = QURAN_KINDS[kind];
  if (!last) return { state: 'never', days: 0, text: 'لسه ما سجّلتش' };

  var days = daysBetweenKeys(last.date, todayKey());
  var left = info.interval - days;

  if (left <= 0) {
    return {
      state: 'due',
      days: -left,
      text: left === 0 ? 'المستحق النهارده' : 'متأخر ' + Math.abs(left) + ' يوم'
    };
  }
  return { state: 'wait', days: left, text: 'بعد ' + left + ' يوم' };
}

function quranLog(kind, amount) {
  amount = Math.max(1, parseInt(amount, 10) || 1);
  state.quran.log.push({
    id: eid('q'),
    date: todayKey(),
    kind: kind,
    amount: amount,
    at: new Date().toISOString()
  });
  if (state.quran.log.length > 400) state.quran.log = state.quran.log.slice(-400);
  saveState();
  renderQuran();
  showToast('✅ سجّلت مراجعة ' + QURAN_KINDS[kind].label + ' — ' + amount);
  playSuccess();
}

function quranDueToday() {
  return Object.keys(QURAN_KINDS).filter(function(k) {
    return quranDue(k).state === 'due';
  });
}

function renderQuran() {
  var card = $('quranCard');
  if (!card) return;

  var rows = Object.keys(QURAN_KINDS).map(function(k) {
    var info = QURAN_KINDS[k];
    var due = quranDue(k);
    var last = quranLast(k);
    var cls = due.state === 'due' ? 'due' : due.state === 'never' ? 'never' : 'wait';

    return '<div class="quran-row ' + cls + '">' +
      '<div class="quran-row-main">' +
        '<div class="quran-kind">' + info.label + '</div>' +
        '<div class="quran-meta">' +
          (last ? 'آخر مرة: ' + shortDate(last.date) + ' · ' + last.amount + ' صفحة' : 'مفيش سجل') +
        '</div>' +
        '<div class="quran-due ' + cls + '">' + due.text + '</div>' +
      '</div>' +
      '<button class="quran-add" onclick="quranLog(\'' + k + '\', 1)" title="سجّل مراجعة النهارده">+</button>' +
    '</div>';
  }).join('');

  var history = state.quran.log.slice(-5).reverse().map(function(e) {
    return '<li><span>' + QURAN_KINDS[e.kind].label + ' · ' + e.amount + ' صفحة</span><span>' + shortDate(e.date) + '</span></li>';
  }).join('');

  card.innerHTML =
    '<h2><span class="title-text">📖 متابعة الحفظ</span></h2>' +
    '<div class="quran-list">' + rows + '</div>' +
    (history ? '<div class="quran-history"><div class="qh-title">آخر المراجعات</div><ul>' + history + '</ul></div>' : '') +
    '<p class="quran-note">المستحق بيتحسب من آخر مراجعة: جديد بعد يوم، قريب بعد 3 أيام، بعيد بعد أسبوع.</p>';
}

function renderQuranChip() {
  var chip = $('quranChip');
  if (!chip) return;
  var due = quranDueToday();
  if (!due.length) { chip.classList.add('hidden'); return; }
  chip.classList.remove('hidden');
  chip.textContent = '📖 مراجعة مستحقة: ' + due.map(function(k) { return QURAN_KINDS[k].label; }).join(' + ');
  chip.onclick = function() { switchTab('stats'); };
}

/* ============================================
   2. مؤقّت التركيز + ساعات المذاكرة
============================================ */
var focusTicker = null;

function startFocus(taskId) {
  var day = getDay(todayKey());
  if (!day) return;
  var task = (day.tasks || []).find(function(t) { return t.id === taskId; });
  if (!task) return;

  if (state.focus) stopFocus();

  state.focus = { taskId: taskId, title: task.title, start: Date.now() };
  saveState();
  renderFocusBar();
  showToast('⏱️ بدأ التركيز على: ' + task.title);
  playTick();
}

function focusMinutes() {
  if (!state.focus) return 0;
  return Math.max(0, Math.round((Date.now() - state.focus.start) / 60000));
}

function stopFocus(silent) {
  if (!state.focus) return 0;

  var mins = Math.max(1, focusMinutes());
  var key = todayKey();

  state.study[key] = (state.study[key] || 0) + mins;
  if (!state.taskFocus[key]) state.taskFocus[key] = {};
  var tid = state.focus.taskId || 'free';
  state.taskFocus[key][tid] = (state.taskFocus[key][tid] || 0) + mins;

  state.focus = null;
  saveState();
  renderFocusBar();
  renderStudy();
  if (!silent) {
    showToast('✅ اتسجّل ' + mins + ' دقيقة تركيز');
    playSuccess();
  }
  return mins;
}

function renderFocusBar() {
  var bar = $('focusBar');
  if (!bar) return;

  if (!state.focus) {
    bar.innerHTML = '';
    bar.classList.add('hidden');
    if (focusTicker) { clearInterval(focusTicker); focusTicker = null; }
    return;
  }

  bar.classList.remove('hidden');

  function paint() {
    if (!state.focus) return;
    var mins = focusMinutes();
    var mm = String(mins).padStart(2, '0');
    var ss = String(Math.floor((Date.now() - state.focus.start) / 1000) % 60).padStart(2, '0');
    bar.innerHTML =
      '<div class="focus-bar">' +
        '<div class="focus-dot"></div>' +
        '<div class="focus-info">' +
          '<div class="focus-title">' + state.focus.title + '</div>' +
          '<div class="focus-time">' + mm + ':' + ss + '</div>' +
        '</div>' +
        '<button class="focus-stop" onclick="stopFocus()">إنهاء</button>' +
      '</div>';
  }

  paint();
  if (!focusTicker) focusTicker = setInterval(paint, 1000);
}

function studyTotal(keys) {
  var total = 0;
  keys.forEach(function(k) { total += state.study[k] || 0; });
  return total;
}

function studyWeekKeys() {
  var start = weekStartOf(todayKey());
  var out = [];
  for (var i = 0; i < 7; i++) out.push(keyMinusDays(start, -i));
  return out;
}

function fmtHours(mins) {
  if (!mins) return '0 س';
  var h = Math.floor(mins / 60);
  var m = mins % 60;
  if (h && m) return h + ' س ' + m + ' د';
  if (h) return h + ' ساعة';
  return m + ' دقيقة';
}

function renderStudy() {
  var card = $('studyCard');
  if (!card) return;

  var today = state.study[todayKey()] || 0;
  var week = studyTotal(studyWeekKeys());
  var last7 = [];
  for (var i = 6; i >= 0; i--) last7.push(keyMinusDays(todayKey(), i));
  var total7 = studyTotal(last7);

  card.innerHTML =
    '<h2><span class="title-text">⏱️ ساعات المذاكرة</span></h2>' +
    '<div class="study-grid">' +
      '<div class="study-cell"><div class="study-val">' + fmtHours(today) + '</div><div class="study-lbl">النهارده</div></div>' +
      '<div class="study-cell"><div class="study-val">' + fmtHours(week) + '</div><div class="study-lbl">الأسبوع ده</div></div>' +
      '<div class="study-cell"><div class="study-val">' + fmtHours(total7) + '</div><div class="study-lbl">آخر 7 أيام</div></div>' +
    '</div>' +
    '<p class="study-note">بيتحسب من مؤقّت التركيز اللي في كل مهمة.</p>';
}

/* ============================================
   3. ملاحظات اليوم + أهداف الأسبوع
============================================ */
var notesTimer = null;

function renderNotes() {
  var card = $('notesCard');
  if (!card) return;

  var key = todayKey();
  var text = state.notes[key] || '';

  card.innerHTML =
    '<h2><span class="title-text">📝 ملاحظات النهارده</span></h2>' +
    '<textarea id="notesInput" class="notes-input" rows="4" placeholder="اكتب أي حاجة: حاجة عايز تفتكرها، واجب، أو ملاحظة عن تمرينك...">' +
      text.replace(/</g, '&lt;') +
    '</textarea>' +
    '<div class="notes-foot"><span id="notesState">بتتحفظ لوحدها</span><button class="link-btn" onclick="clearNotes()">مسح</button></div>';

  var input = $('notesInput');
  if (input) {
    input.addEventListener('input', function() {
      clearTimeout(notesTimer);
      var st = $('notesState');
      if (st) st.textContent = 'بيتحفظ...';
      notesTimer = setTimeout(function() {
        state.notes[todayKey()] = input.value;
        saveState();
        var s2 = $('notesState');
        if (s2) s2.textContent = 'اتحفظ ✓';
      }, 600);
    });
  }
}

function clearNotes() {
  state.notes[todayKey()] = '';
  saveState();
  renderNotes();
  showToast('اتمسحت ملاحظات النهارده');
}

function currentGoals() {
  var wk = weekStartOf(todayKey());
  if (!Array.isArray(state.goals[wk])) state.goals[wk] = [];
  return state.goals[wk];
}

function addGoal() {
  var input = $('goalInput');
  if (!input) return;
  var text = input.value.trim();
  if (!text) return;
  currentGoals().push({ id: eid('g'), text: text, done: false });
  input.value = '';
  saveState();
  renderGoals();
}

function toggleGoal(id) {
  var g = currentGoals().find(function(x) { return x.id === id; });
  if (!g) return;
  g.done = !g.done;
  saveState();
  renderGoals();
  if (g.done) playSuccess();
}

function removeGoal(id) {
  var wk = weekStartOf(todayKey());
  state.goals[wk] = currentGoals().filter(function(x) { return x.id !== id; });
  saveState();
  renderGoals();
}

function renderGoals() {
  var card = $('goalsCard');
  if (!card) return;

  var goals = currentGoals();
  var done = goals.filter(function(g) { return g.done; }).length;

  var items = goals.map(function(g) {
    return '<li class="goal ' + (g.done ? 'done' : '') + '">' +
      '<button class="goal-check" onclick="toggleGoal(\'' + g.id + '\')">' + (g.done ? '✓' : '') + '</button>' +
      '<span class="goal-text">' + g.text.replace(/</g, '&lt;') + '</span>' +
      '<button class="goal-del" onclick="removeGoal(\'' + g.id + '\')" title="حذف">×</button>' +
    '</li>';
  }).join('');

  card.innerHTML =
    '<h2><span class="title-text">🎯 أهداف الأسبوع</span>' +
      '<span class="goals-count">' + done + '/' + goals.length + '</span></h2>' +
    (goals.length ? '<ul class="goals-list">' + items + '</ul>' : '<p class="goals-empty">مفيش أهداف للأسبوع ده — ضيف واحد.</p>') +
    '<div class="goal-add">' +
      '<input id="goalInput" type="text" placeholder="هدف جديد..." onkeydown="if(event.key===\'Enter\')addGoal()">' +
      '<button class="btn btn-small" onclick="addGoal()">إضافة</button>' +
    '</div>';
}

/* ============================================
   4. رسوم SVG (بدون مكتبات)
============================================ */
function barChartSVG(values, labels, opts) {
  opts = opts || {};
  var w = opts.width || 320;
  var h = opts.height || 120;
  var pad = 6;
  var max = Math.max.apply(null, values.concat([1]));
  var n = values.length || 1;
  var gap = 6;
  var bw = (w - pad * 2 - gap * (n - 1)) / n;
  var bars = '';

  for (var i = 0; i < n; i++) {
    var v = values[i] || 0;
    var bh = Math.max(2, Math.round((v / max) * (h - 26)));
    var x = pad + i * (bw + gap);
    var y = h - 18 - bh;
    bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) +
      '" height="' + bh + '" rx="4" class="chart-bar"></rect>';
    bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (h - 5) + '" text-anchor="middle" class="chart-label">' + labels[i] + '</text>';
    if (v > 0) {
      bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" class="chart-value">' + v + '</text>';
    }
  }

  return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + (opts.aria || 'رسم بياني') + '">' + bars + '</svg>';
}

function renderCharts() {
  var card = $('chartsCard');
  if (!card) return;

  var labels = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  var weekVals = [];
  var weekLabels = [];
  var start = weekStartOf(todayKey());

  for (var i = 0; i < 7; i++) {
    var k = keyMinusDays(start, -i);
    weekVals.push(dayDoneCount(k));
    weekLabels.push(labels[i]);
  }

  // آخر 4 أسابيع: مجموع المهام المكتملة في كل أسبوع
  var monthVals = [];
  var monthLabels = [];
  for (var w = 3; w >= 0; w--) {
    var ws = keyMinusDays(start, w * 7);
    var sum = 0;
    for (var d = 0; d < 7; d++) sum += dayDoneCount(keyMinusDays(ws, -d));
    monthVals.push(sum);
    monthLabels.push(w === 0 ? 'ده' : '-' + w);
  }

  // خريطة آخر 30 يوم — صفّين × 15
  var heat = '';
  var heatHas = false;
  var anyTasks = false;
  for (var j = 29; j >= 0; j--) {
    var hk = keyMinusDays(todayKey(), j);
    var done = dayDoneCount(hk);
    var total = dayTaskCount(hk);
    var ratio = total ? done / total : 0;
    var lvl = total === 0 ? 0 : ratio >= 0.999 ? 4 : ratio >= 0.6 ? 3 : ratio >= 0.25 ? 2 : 1;
    if (lvl > 0) heatHas = true;
    if (total > 0) anyTasks = true;
    var idx = 29 - j;
    var col = idx % 15;
    var row = Math.floor(idx / 15);
    heat += '<rect x="' + (col * 17) + '" y="' + (row * 17) + '" width="14" height="14" rx="3" class="heat-' + lvl + '"></rect>';
  }

  var weekHas = weekVals.some(function(v) { return v > 0; });
  var monthHas = monthVals.some(function(v) { return v > 0; });
  var anyData = weekHas || monthHas || heatHas;

  var partLine = '<p class="chart-empty small">مفيش بيانات في الفترة دي لسه.</p>';

  card.innerHTML =
    '<h2><span class="title-text">📈 إحصائيات</span></h2>' +
    (!anyData
      ? '<p class="chart-empty">' + (anyTasks
          ? 'مفيش مهام مكتملة لسه — أول مهمة تخلّصها هتظهر هنا.'
          : 'لسه مفيش بيانات — خلّص مهمة أو شغّل مؤقّت التركيز، والرسوم هتظهر هنا.') + '</p>'
      : '<div class="chart-block"><div class="chart-title">مهام الأسبوع</div>' + (weekHas ? barChartSVG(weekVals, weekLabels, { aria: 'مهام الأسبوع' }) : partLine) + '</div>' +
        '<div class="chart-block"><div class="chart-title">آخر 4 أسابيع</div>' + (monthHas ? barChartSVG(monthVals, monthLabels, { aria: 'آخر 4 أسابيع', height: 110 }) : partLine) + '</div>' +
        '<div class="chart-block"><div class="chart-title">آخر 30 يوم</div>' +
          (heatHas
            ? '<svg class="chart heat" viewBox="0 0 252 31" role="img" aria-label="نشاط آخر 30 يوم">' + heat + '</svg>' +
              '<div class="heat-legend"><span>أقل</span><i class="heat-0"></i><i class="heat-1"></i><i class="heat-2"></i><i class="heat-3"></i><i class="heat-4"></i><span>أكتر</span></div>'
            : partLine) +
        '</div>');
}

/* ---------- تحديث كل الإضافات ---------- */
function renderExtras() {
  ensureExtrasState();
  renderQuran();
  renderQuranChip();
  renderStudy();
  renderCharts();
  renderNotes();
  renderGoals();
  renderFocusBar();
  applyFontSize();
}
