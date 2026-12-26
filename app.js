(function () {
  'use strict';
  var R = window.Recur;
  var KEY = 'gagyebu-data-v1';
  var COLORS = ['#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#14b8a6', '#06b6d4',
    '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899', '#78716c', '#64748b'];
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var FREQ = { monthly: '매월', weekly: '매주', yearly: '매년' };
  var TYPE = { expense: '지출', income: '수입' };
  var NOCAT = { id: null, name: '미분류', color: '#9ca3af', type: '', budget: 0 };

  /* ---------- 도구 ---------- */
  var seq = 0;
  function uid() { return Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6); }
  function today() { return R.ymd(new Date()); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function trim1(x) { return String(Math.round(x * 10) / 10); }
  function compact(n) {
    if (n >= 100000000) return trim1(n / 100000000) + '억';
    if (n >= 10000) return trim1(n / 10000) + '만';
    return Number(n).toLocaleString('ko-KR');
  }
  function safeColor(c) { return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#9ca3af'; }
  function isYmd(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function digits(v) { return String(v || '').replace(/\D/g, '').slice(0, 12); }
  function fmtInput(v) { var d = digits(v); return d ? Number(d).toLocaleString('ko-KR') : ''; }
  function dateLabel(ds, full) {
    var d = R.parseYmd(ds);
    var w = WD[d.getDay()];
    if (full) return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + ' (' + w + ')';
    return d.getDate() + '일 (' + w + ')';
  }
  function $(s) { return document.querySelector(s); }

  /* ---------- 저장 ---------- */
  function defaults() {
    var exp = ['식비', '카페·간식', '생활용품', '교통', '주거·관리비', '통신', '의료', '교육', '문화·여가', '경조사', '의류·미용', '보험', '기타지출'];
    var inc = ['급여', '부수입', '용돈', '이자', '기타수입'];
    var cats = [], i = 0;
    exp.forEach(function (n) { cats.push({ id: uid(), type: 'expense', name: n, color: COLORS[i++ % COLORS.length], budget: 0 }); });
    inc.forEach(function (n) { cats.push({ id: uid(), type: 'income', name: n, color: COLORS[i++ % COLORS.length], budget: 0 }); });
    return { version: 1, categories: cats, methods: ['현금', '체크카드', '신용카드', '계좌이체'], tx: [], recurs: [], occ: {} };
  }

  function normalize(d) {
    var base = defaults();
    if (!d || typeof d !== 'object') return base;
    var cats = Array.isArray(d.categories) ? d.categories.filter(function (c) {
      return c && c.id && typeof c.name === 'string' && (c.type === 'expense' || c.type === 'income');
    }).map(function (c) {
      return { id: String(c.id), type: c.type, name: c.name.slice(0, 30), color: safeColor(c.color), budget: Math.max(0, Number(c.budget) || 0) };
    }) : [];
    var tx = Array.isArray(d.tx) ? d.tx.filter(function (t) {
      return t && isYmd(t.date) && (t.type === 'expense' || t.type === 'income') && isFinite(Number(t.amount));
    }).map(function (t) {
      return { id: t.id ? String(t.id) : uid(), type: t.type, date: t.date, amount: Math.abs(Math.round(Number(t.amount))),
        catId: t.catId == null ? null : String(t.catId), method: String(t.method || ''), memo: String(t.memo || '').slice(0, 100),
        auto: !!t.auto, recurId: t.recurId ? String(t.recurId) : undefined, occKey: t.occKey ? String(t.occKey) : undefined,
        createdAt: Number(t.createdAt) || 0 };
    }) : [];
    var recurs = Array.isArray(d.recurs) ? d.recurs.filter(function (r) {
      return r && r.id && FREQ[r.freq] && (r.type === 'expense' || r.type === 'income') && isYmd(r.start);
    }).map(function (r) {
      return { id: String(r.id), name: String(r.name || '').slice(0, 30), type: r.type, amount: Math.abs(Math.round(Number(r.amount) || 0)),
        catId: r.catId == null ? null : String(r.catId), method: String(r.method || ''), freq: r.freq,
        day: Math.min(31, Math.max(1, Number(r.day) || 1)), month: Math.min(12, Math.max(1, Number(r.month) || 1)),
        weekday: Math.min(6, Math.max(0, Number(r.weekday) || 0)), start: r.start, end: isYmd(r.end) ? r.end : '',
        active: r.active !== false, activeFrom: isYmd(r.activeFrom) ? r.activeFrom : null };
    }) : [];
    return {
      version: 1,
      categories: cats.length ? cats : base.categories,
      methods: Array.isArray(d.methods) ? d.methods.filter(function (m) { return typeof m === 'string' && m; }) : base.methods,
      tx: tx, recurs: recurs,
      occ: d.occ && typeof d.occ === 'object' && !Array.isArray(d.occ) ? d.occ : {}
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { /* 손상되면 기본값 */ }
    return defaults();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { alert('저장하지 못했습니다. 휴대폰 저장 공간을 확인하고 백업 파일을 내보내 두세요.'); }
  }

  var state = load();
  if (!localStorage.getItem(KEY)) save();

  function runRecurring() {
    var n = R.run(state, today(), uid);
    if (n) save();
    return n;
  }

  /* ---------- 화면 상태 ---------- */
  var now = new Date();
  var ui = { tab: 'list', y: now.getFullYear(), m: now.getMonth() + 1, calSel: null, calShown: null,
    statType: 'expense', search: null, catTab: 'expense' };

  function prefix(y, m) { return y + '-' + R.pad(m); }
  function monthTx(y, m) { var p = prefix(y, m); return state.tx.filter(function (t) { return t.date.slice(0, 7) === p; }); }
  function sortTx(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }
  function cat(id) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === id) return state.categories[i];
    return NOCAT;
  }
  function sums(list) {
    var s = { inc: 0, exp: 0 };
    list.forEach(function (t) { if (t.type === 'income') s.inc += t.amount; else s.exp += t.amount; });
    return s;
  }

  /* ---------- 공통 조각 ---------- */
  function summaryHTML(list, label) {
    var s = sums(list), net = s.inc - s.exp;
    return '<div class="card">' + (label ? '<div class="muted" style="margin-bottom:6px">' + esc(label) + '</div>' : '') +
      '<div class="summary">' +
      '<div><div class="label">수입</div><div class="num income">' + won(s.inc) + '</div></div>' +
      '<div><div class="label">지출</div><div class="num expense">' + won(s.exp) + '</div></div>' +
      '<div><div class="label">합계</div><div class="num">' + (net < 0 ? '-' : '') + won(Math.abs(net)) + '</div></div>' +
      '</div></div>';
  }
  function txRow(t) {
    var c = cat(t.catId);
    var sub = [t.memo, t.method].filter(Boolean).map(esc).join(' · ');
    return '<button class="tx" data-action="edit-tx" data-id="' + esc(t.id) + '">' +
      '<span class="dot" style="background:' + safeColor(c.color) + '"></span>' +
      '<div class="tx-main"><div class="tx-title">' + esc(c.name) + (t.auto ? '<span class="badge">자동</span>' : '') + '</div>' +
      (sub ? '<div class="tx-sub">' + sub + '</div>' : '') + '</div>' +
      '<div class="tx-amt ' + t.type + '">' + (t.type === 'income' ? '+' : '-') + won(t.amount) + '</div></button>';
  }
  function txListHTML(list, full) {
    if (!list.length) return '<div class="empty">내역이 없습니다.</div>';
    var groups = [], map = {};
    sortTx(list).forEach(function (t) {
      if (!map[t.date]) { map[t.date] = []; groups.push(t.date); }
      map[t.date].push(t);
    });
    return groups.map(function (d) {
      var s = sums(map[d]);
      return '<div class="day-group"><div class="day-head"><span>' + dateLabel(d, full) + '</span><span>' +
        (s.inc ? '<span class="income">+' + won(s.inc) + '</span> ' : '') +
        (s.exp ? '<span class="expense">-' + won(s.exp) + '</span>' : '') + '</span></div>' +
        map[d].map(txRow).join('') + '</div>';
    }).join('');
  }

  /* ---------- 탭: 내역 ---------- */
  function viewList() {
    var list = monthTx(ui.y, ui.m);
    return summaryHTML(list) + txListHTML(list, false);
  }

  /* ---------- 탭: 달력 ---------- */
  function viewCalendar() {
    var y = ui.y, m = ui.m, p = prefix(y, m), t = today();
    var list = monthTx(y, m);
    var byDay = {};
    list.forEach(function (x) {
      var s = byDay[x.date] || (byDay[x.date] = { inc: 0, exp: 0 });
      if (x.type === 'income') s.inc += x.amount; else s.exp += x.amount;
    });
    var sel = ui.calSel && ui.calSel.slice(0, 7) === p ? ui.calSel : (t.slice(0, 7) === p ? t : null);
    ui.calShown = sel;
    var first = new Date(y, m - 1, 1).getDay(), nd = R.lastDay(y, m);
    var h = '<div class="cal"><div class="cal-grid">' + WD.map(function (w) { return '<div class="cal-wd">' + w + '</div>'; }).join('');
    for (var i = 0; i < first; i++) h += '<div class="cal-day other"></div>';
    for (var d = 1; d <= nd; d++) {
      var ds = p + '-' + R.pad(d), wd = (first + d - 1) % 7, s = byDay[ds];
      var cls = 'cal-day' + (wd === 0 ? ' sun' : '') + (wd === 6 ? ' sat' : '') + (ds === t ? ' today' : '') + (ds === sel ? ' sel' : '');
      h += '<button class="' + cls + '" data-action="cal-day" data-date="' + ds + '"><span class="d">' + d + '</span>' +
        (s && s.inc ? '<span class="s income">+' + compact(s.inc) + '</span>' : '') +
        (s && s.exp ? '<span class="s expense">-' + compact(s.exp) + '</span>' : '') + '</button>';
    }
    h += '</div></div>';
    h += summaryHTML(list);
    if (sel) {
      var dayList = list.filter(function (x) { return x.date === sel; });
      h += '<div class="muted" style="margin:0 4px 6px">' + dateLabel(sel, true) + '</div>' +
        (dayList.length ? txListHTML(dayList, true) : '<div class="card empty">이날 내역이 없습니다. + 를 누르면 이 날짜로 입력합니다.</div>');
    } else {
      h += '<div class="card muted">날짜를 누르면 그날 내역이 보입니다.</div>';
    }
    return h;
  }

  /* ---------- 탭: 통계 ---------- */
  function viewStats() {
    var type = ui.statType;
    var list = monthTx(ui.y, ui.m).filter(function (t) { return t.type === type; });
    var total = 0, by = {};
    list.forEach(function (t) { total += t.amount; var k = t.catId || ''; by[k] = (by[k] || 0) + t.amount; });
    var items = Object.keys(by).map(function (k) { var c = cat(k || null); return { c: c, sum: by[k] }; })
      .sort(function (a, b) { return b.sum - a.sum; });

    var h = '<div class="card"><div class="card-head"><h3>분류별 ' + TYPE[type] + '</h3>' +
      '<div class="seg"><button data-action="stat-type" data-type="expense" class="' + (type === 'expense' ? 'on' : '') + '">지출</button>' +
      '<button data-action="stat-type" data-type="income" class="' + (type === 'income' ? 'on' : '') + '">수입</button></div></div>';
    if (!total) {
      h += '<div class="empty">이달 ' + TYPE[type] + ' 내역이 없습니다.</div>';
    } else {
      var acc = 0, circles = items.map(function (it) {
        var pct = it.sum / total * 100;
        var c = '<circle r="15.9155" cx="21" cy="21" fill="none" stroke="' + safeColor(it.c.color) + '" stroke-width="6" stroke-dasharray="' +
          pct.toFixed(3) + ' ' + (100 - pct).toFixed(3) + '" stroke-dashoffset="' + (25 - acc).toFixed(3) + '"></circle>';
        acc += pct; return c;
      }).join('');
      h += '<div class="donut-wrap"><svg class="donut" viewBox="0 0 42 42">' + circles +
        '<text x="21" y="20" text-anchor="middle" font-size="3.2" fill="#6b7280">합계</text>' +
        '<text x="21" y="25" text-anchor="middle" font-size="4" font-weight="700" fill="#1f2328">' + esc(compact(total)) + '원</text></svg></div>';
      h += items.map(function (it) {
        return '<div class="legend-row"><span class="dot" style="background:' + safeColor(it.c.color) + '"></span><span class="name">' + esc(it.c.name) +
          '</span><span class="pct">' + (it.sum / total * 100).toFixed(1) + '%</span><span class="tx-amt">' + won(it.sum) + '</span></div>';
      }).join('');
    }
    h += '</div>';

    // 최근 6개월 추이
    var rows = [], max = 0;
    for (var i = 5; i >= 0; i--) {
      var d = new Date(ui.y, ui.m - 1 - i, 1), y = d.getFullYear(), m = d.getMonth() + 1;
      var s = sums(monthTx(y, m));
      max = Math.max(max, s.inc, s.exp);
      rows.push({ y: y, m: m, s: s });
    }
    h += '<div class="card"><h3>월별 추이 (최근 6개월)</h3>' + rows.map(function (r) {
      var wi = max ? r.s.inc / max * 70 : 0, we = max ? r.s.exp / max * 70 : 0;
      return '<div class="trend-row"><div class="m">' + (r.m === 1 || r === rows[0] ? String(r.y).slice(2) + '.' : '') + r.m + '월</div><div>' +
        '<div class="bar-line"><div class="bar in" style="width:' + wi + '%"></div><span>' + compact(r.s.inc) + '</span></div>' +
        '<div class="bar-line"><div class="bar out" style="width:' + we + '%"></div><span>' + compact(r.s.exp) + '</span></div></div></div>';
    }).join('') + '<div class="muted" style="margin-top:6px"><span class="income">■</span> 수입 <span class="expense">■</span> 지출</div></div>';
    return h;
  }

  /* ---------- 탭: 예산 ---------- */
  function viewBudget() {
    var list = monthTx(ui.y, ui.m).filter(function (t) { return t.type === 'expense'; });
    var spent = {}, allExp = 0;
    list.forEach(function (t) { spent[t.catId || ''] = (spent[t.catId || ''] || 0) + t.amount; allExp += t.amount; });
    var cats = state.categories.filter(function (c) { return c.type === 'expense'; });
    var withB = cats.filter(function (c) { return c.budget > 0; }), noB = cats.filter(function (c) { return !(c.budget > 0); });
    var tb = 0, ts = 0;
    withB.forEach(function (c) { tb += c.budget; ts += spent[c.id] || 0; });
    var h = '<div class="card"><div class="summary">' +
      '<div><div class="label">예산 합계</div><div class="num">' + won(tb) + '</div></div>' +
      '<div><div class="label">예산 분류 지출</div><div class="num expense">' + won(ts) + '</div></div>' +
      '<div><div class="label">남은 금액</div><div class="num ' + (tb - ts < 0 ? 'expense' : 'income') + '">' + (tb - ts < 0 ? '-' : '') + won(Math.abs(tb - ts)) + '</div></div>' +
      '</div><div class="muted" style="margin-top:8px;text-align:center">이달 전체 지출 ' + won(allExp) + '</div></div>';
    function row(c) {
      var s = spent[c.id] || 0, b = c.budget || 0;
      var r = '<button class="budget-row" data-action="edit-budget" data-id="' + esc(c.id) + '"><div class="budget-top"><span class="name"><span class="dot" style="background:' +
        safeColor(c.color) + '"></span>' + esc(c.name) + '</span><span>' + won(s) + (b ? ' <span class="muted">/ ' + won(b) + '</span>' : '') + '</span></div>';
      if (b) {
        var pct = s / b * 100;
        r += '<div class="progress' + (s > b ? ' over' : '') + '"><div style="width:' + Math.min(100, pct) + '%"></div></div>' +
          '<div class="budget-bottom"><span>' + Math.round(pct) + '% 사용</span><span class="' + (s > b ? 'expense' : '') + '">' +
          (s > b ? won(s - b) + ' 초과' : won(b - s) + ' 남음') + '</span></div>';
      } else {
        r += '<div class="budget-bottom"><span>예산 없음 · 눌러서 정하기</span><span></span></div>';
      }
      return r + '</button>';
    }
    h += '<div class="card"><h3>분류별 예산</h3>' + (withB.length ? withB.map(row).join('') : '<div class="muted" style="padding:6px 0">아래 분류를 눌러 월 예산을 정하세요.</div>') + '</div>';
    if (noB.length) h += '<div class="card"><h3>예산 없는 분류</h3>' + noB.map(row).join('') + '</div>';
    return h;
  }

  /* ---------- 탭: 설정 ---------- */
  function recurDesc(r) {
    var when = r.freq === 'monthly' ? '매월 ' + r.day + '일' : r.freq === 'weekly' ? '매주 ' + WD[r.weekday] + '요일' : '매년 ' + r.month + '월 ' + r.day + '일';
    var period = r.start + ' ~ ' + (r.end || '');
    return when + ' · ' + period;
  }
  function viewSettings() {
    var h = '<div class="card"><div class="card-head"><h3>고정 수입·지출</h3><button class="btn small primary" data-action="add-recur">추가</button></div>';
    if (!state.recurs.length) h += '<div class="muted">월급, 월세, 통신비처럼 정해진 날마다 들어오고 나가는 돈을 등록하면 앱을 열 때 자동으로 입력됩니다.</div>';
    h += state.recurs.map(function (r) {
      return '<div class="row"><button class="grow" data-action="edit-recur" data-id="' + esc(r.id) + '"><div class="tx-title">' + esc(r.name || cat(r.catId).name) +
        ' <span class="' + r.type + '">' + (r.type === 'income' ? '+' : '-') + won(r.amount) + '</span></div><div class="tx-sub">' + esc(recurDesc(r)) + '</div></button>' +
        '<label class="switch" aria-label="켜기 끄기"><input type="checkbox" data-recur-toggle="' + esc(r.id) + '"' + (r.active ? ' checked' : '') + '><span></span></label></div>';
    }).join('') + '</div>';

    var cats = state.categories.filter(function (c) { return c.type === ui.catTab; });
    h += '<div class="card"><div class="card-head"><h3>분류</h3><div class="seg">' +
      '<button data-action="cat-tab" data-type="expense" class="' + (ui.catTab === 'expense' ? 'on' : '') + '">지출</button>' +
      '<button data-action="cat-tab" data-type="income" class="' + (ui.catTab === 'income' ? 'on' : '') + '">수입</button></div></div>' +
      cats.map(function (c) {
        return '<div class="row"><span class="dot" style="background:' + safeColor(c.color) + '"></span><button class="grow" data-action="edit-cat" data-id="' + esc(c.id) + '">' +
          esc(c.name) + (c.budget ? ' <span class="muted">예산 ' + won(c.budget) + '</span>' : '') + '</button><span class="muted">&#8250;</span></div>';
      }).join('') + '<div style="margin-top:10px"><button class="btn small" data-action="add-cat">분류 추가</button></div></div>';

    h += '<div class="card"><div class="card-head"><h3>결제수단</h3><button class="btn small" data-action="add-method">추가</button></div><div class="chips">' +
      state.methods.map(function (m, i) {
        return '<span class="chip">' + esc(m) + '<button class="x" data-action="del-method" data-i="' + i + '" aria-label="삭제">&#215;</button></span>';
      }).join('') + '</div></div>';

    h += '<div class="card"><h3>데이터</h3><div class="btn-col">' +
      '<button class="btn" data-action="export-csv">전체 내역 CSV 내보내기 (엑셀)</button>' +
      '<button class="btn" data-action="export-backup">백업 파일 내보내기</button>' +
      '<button class="btn" data-action="import-backup">백업 파일 불러오기</button></div>' +
      '<p class="muted">장부는 이 휴대폰의 브라우저 안에만 저장되고 서버로 보내지 않습니다. 앱을 지우거나 브라우저 데이터를 지우면 사라지니, 가끔 백업 파일을 내보내 두세요. 기기를 바꿀 때도 백업 파일로 옮깁니다.</p>' +
      '<p class="muted">저장된 내역 ' + state.tx.length + '건</p></div>';

    h += '<div class="card"><h3>홈 화면에 추가</h3><p class="muted" style="margin:0">아이폰: Safari로 열고 공유 버튼 → 홈 화면에 추가<br>안드로이드: Chrome으로 열고 오른쪽 위 메뉴 → 홈 화면에 추가(또는 앱 설치)</p></div>';
    return h;
  }

  /* ---------- 검색 ---------- */
  function viewSearch() {
    var s = ui.search;
    var catOpts = '<option value="">전체 분류</option>' + state.categories.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (s.catId === c.id ? ' selected' : '') + '>' + (c.type === 'income' ? '[수입] ' : '') + esc(c.name) + '</option>';
    }).join('');
    var methodOpts = '<option value="">전체 결제수단</option>' + state.methods.map(function (m) {
      return '<option' + (s.method === m ? ' selected' : '') + '>' + esc(m) + '</option>';
    }).join('');
    return '<div class="card">' +
      '<div class="field"><input type="text" id="s-q" placeholder="메모, 분류, 결제수단, 금액" value="' + esc(s.q) + '"></div>' +
      '<div class="chips" style="margin-bottom:10px">' +
      ['this', 'last', '3m', 'year', 'all'].map(function (k) {
        var n = { this: '이번 달', last: '지난 달', '3m': '최근 3개월', year: '올해', all: '전체' }[k];
        return '<button class="chip" data-action="s-range" data-k="' + k + '">' + n + '</button>';
      }).join('') + '</div>' +
      '<div class="two"><div class="field"><label>시작일</label><input type="date" id="s-from" value="' + esc(s.from) + '"></div>' +
      '<div class="field"><label>종료일</label><input type="date" id="s-to" value="' + esc(s.to) + '"></div></div>' +
      '<div class="two"><div class="field"><select id="s-type"><option value="all">수입·지출</option><option value="expense"' + (s.type === 'expense' ? ' selected' : '') +
      '>지출</option><option value="income"' + (s.type === 'income' ? ' selected' : '') + '>수입</option></select></div>' +
      '<div class="field"><select id="s-method">' + methodOpts + '</select></div></div>' +
      '<div class="field" style="margin-bottom:0"><select id="s-cat">' + catOpts + '</select></div></div>' +
      '<div id="s-result"></div>';
  }
  function searchTx(s) {
    var q = s.q.trim().toLowerCase();
    return state.tx.filter(function (t) {
      if (s.from && t.date < s.from) return false;
      if (s.to && t.date > s.to) return false;
      if (s.type !== 'all' && t.type !== s.type) return false;
      if (s.catId && t.catId !== s.catId) return false;
      if (s.method && t.method !== s.method) return false;
      if (q) {
        var hay = (t.memo + ' ' + cat(t.catId).name + ' ' + t.method + ' ' + t.amount).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function renderSearchResult() {
    var list = searchTx(ui.search);
    var label = (ui.search.from || '처음') + ' ~ ' + (ui.search.to || '끝') + ' · ' + list.length + '건';
    $('#s-result').innerHTML = summaryHTML(list, label) +
      (list.length ? '<div style="margin:0 0 10px"><button class="btn small" data-action="export-search">검색 결과 CSV 내보내기</button></div>' : '') +
      txListHTML(list, true);
  }
  function bindSearch() {
    function upd() {
      ui.search.q = $('#s-q').value;
      ui.search.from = $('#s-from').value;
      ui.search.to = $('#s-to').value;
      ui.search.type = $('#s-type').value;
      ui.search.method = $('#s-method').value;
      ui.search.catId = $('#s-cat').value;
      renderSearchResult();
    }
    ['#s-q', '#s-from', '#s-to', '#s-type', '#s-method', '#s-cat'].forEach(function (id) {
      $(id).addEventListener('input', upd);
      $(id).addEventListener('change', upd);
    });
    renderSearchResult();
  }
  function setRange(k) {
    var t = new Date(), y = t.getFullYear(), m = t.getMonth() + 1, s = ui.search;
    if (k === 'this') { s.from = prefix(y, m) + '-01'; s.to = prefix(y, m) + '-' + R.pad(R.lastDay(y, m)); }
    else if (k === 'last') { var d = new Date(y, m - 2, 1); s.from = R.ymd(d); s.to = R.ymd(new Date(y, m - 1, 0)); }
    else if (k === '3m') { s.from = R.ymd(new Date(y, m - 3, 1)); s.to = prefix(y, m) + '-' + R.pad(R.lastDay(y, m)); }
    else if (k === 'year') { s.from = y + '-01-01'; s.to = y + '-12-31'; }
    else { s.from = ''; s.to = ''; }
    $('#s-from').value = s.from; $('#s-to').value = s.to;
    renderSearchResult();
  }

  /* ---------- 그리기 ---------- */
  function render() {
    var inSearch = !!ui.search;
    document.querySelectorAll('#tabbar button').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === ui.tab && !inSearch); });
    var titled = inSearch || ui.tab === 'settings';
    $('#monthNav').hidden = titled;
    $('#pageTitle').hidden = !titled;
    $('#pageTitle').textContent = inSearch ? '검색' : '설정';
    $('#searchBtn').hidden = titled;
    $('#backBtn').hidden = !inSearch;
    $('#fab').hidden = titled;
    $('#monthLabel').textContent = ui.y + '년 ' + ui.m + '월';
    var v = $('#view');
    if (inSearch) { v.innerHTML = viewSearch(); bindSearch(); return; }
    v.innerHTML = ui.tab === 'calendar' ? viewCalendar() : ui.tab === 'stats' ? viewStats() :
      ui.tab === 'budget' ? viewBudget() : ui.tab === 'settings' ? viewSettings() : viewList();
  }

  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ---------- 입력창(시트) ---------- */
  function openSheet(html, onClick) {
    var sh = $('#sheet');
    sh.innerHTML = html;
    sh.onclick = onClick || null;
    sh.hidden = false; $('#sheetBackdrop').hidden = false;
    document.body.style.overflow = 'hidden';
    sh.scrollTop = 0;
  }
  function closeSheet() {
    $('#sheet').hidden = true; $('#sheetBackdrop').hidden = true;
    $('#sheet').innerHTML = ''; $('#sheet').onclick = null;
    document.body.style.overflow = '';
  }
  function bindAmount(el) {
    el.addEventListener('input', function () { el.value = fmtInput(el.value); });
  }
  function catChips(type, selId) {
    return state.categories.filter(function (c) { return c.type === type; }).map(function (c) {
      return '<button type="button" class="chip' + (c.id === selId ? ' on' : '') + '" data-cat="' + esc(c.id) + '">' + esc(c.name) + '</button>';
    }).join('');
  }
  function methodOptions(sel) {
    var list = state.methods.slice();
    if (sel && list.indexOf(sel) < 0) list.push(sel);
    return '<option value="">선택 안 함</option>' + list.map(function (m) {
      return '<option' + (m === sel ? ' selected' : '') + '>' + esc(m) + '</option>';
    }).join('');
  }
  function typeToggle(type) {
    return '<div class="type-toggle"><button type="button" data-type="expense" class="' + (type === 'expense' ? 'on expense-on' : '') + '">지출</button>' +
      '<button type="button" data-type="income" class="' + (type === 'income' ? 'on income-on' : '') + '">수입</button></div>';
  }

  // 내역 입력·수정
  function openTxForm(t) {
    var isNew = !t;
    var d = t ? Object.assign({}, t) : { type: 'expense', date: defaultDate(), amount: 0, catId: null, method: state.methods[0] || '', memo: '' };
    function html() {
      return '<h2>' + (isNew ? '내역 추가' : '내역 수정') + '</h2>' +
        (d.auto ? '<div class="note">고정 항목에서 자동으로 입력된 내역입니다. 여기서 고치면 이 내역만 바뀝니다.</div>' : '') +
        typeToggle(d.type) +
        '<div class="field"><label>금액</label><input id="f-amount" class="amount-input" inputmode="numeric" autocomplete="off" placeholder="0" value="' + (d.amount ? fmtInput(d.amount) : '') + '"></div>' +
        '<div class="field"><label>날짜</label><input type="date" id="f-date" value="' + esc(d.date) + '"></div>' +
        '<div class="field"><label>분류</label><div class="chips" id="f-cats">' + catChips(d.type, d.catId) + '</div></div>' +
        '<div class="field"><label>결제수단</label><select id="f-method">' + methodOptions(d.method) + '</select></div>' +
        '<div class="field"><label>메모</label><input type="text" id="f-memo" maxlength="100" value="' + esc(d.memo) + '" placeholder="예: 마트 장보기"></div>' +
        '<div class="sheet-actions">' + (isNew ? '<button class="btn" data-act="cancel">취소</button>' : '<button class="btn danger" data-act="delete">삭제</button>') +
        '<button class="btn primary" data-act="save">저장</button></div>';
    }
    function keep() {
      d.amount = Number(digits($('#f-amount').value)) || 0;
      d.date = $('#f-date').value; d.method = $('#f-method').value; d.memo = $('#f-memo').value;
    }
    function redraw() { openSheet(html(), onClick); bindAmount($('#f-amount')); }
    function onClick(e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.type) {
        keep();
        if (d.type !== b.dataset.type) { d.type = b.dataset.type; d.catId = null; }
        redraw(); return;
      }
      if (b.dataset.cat) {
        d.catId = b.dataset.cat;
        document.querySelectorAll('#f-cats .chip').forEach(function (c) { c.classList.toggle('on', c.dataset.cat === d.catId); });
        return;
      }
      var act = b.dataset.act;
      if (act === 'cancel') closeSheet();
      else if (act === 'delete') {
        if (!confirm('이 내역을 삭제할까요?')) return;
        state.tx = state.tx.filter(function (x) { return x.id !== t.id; });
        save(); closeSheet(); render(); toast('삭제했습니다.');
      } else if (act === 'save') {
        keep();
        if (!d.amount) { alert('금액을 입력하세요.'); return; }
        if (!isYmd(d.date)) { alert('날짜를 고르세요.'); return; }
        if (!d.catId) { alert('분류를 고르세요.'); return; }
        d.memo = d.memo.trim();
        if (isNew) { d.id = uid(); d.createdAt = Date.now(); state.tx.push(d); }
        else { var i = state.tx.findIndex(function (x) { return x.id === t.id; }); if (i >= 0) state.tx[i] = d; }
        save(); closeSheet();
        // 입력한 날짜의 달로 이동
        var dd = R.parseYmd(d.date); ui.y = dd.getFullYear(); ui.m = dd.getMonth() + 1;
        if (ui.tab === 'calendar') ui.calSel = d.date;
        render(); toast(isNew ? '입력했습니다.' : '고쳤습니다.');
      }
    }
    redraw();
    if (isNew) setTimeout(function () { var a = $('#f-amount'); if (a) a.focus(); }, 50);
  }
  function defaultDate() {
    if (ui.tab === 'calendar' && ui.calShown) return ui.calShown;
    return today();
  }

  // 고정 항목 입력·수정
  function openRecurForm(r) {
    var isNew = !r;
    var t = today(), td = R.parseYmd(t);
    var d = r ? Object.assign({}, r) : { id: uid(), name: '', type: 'expense', amount: 0, catId: null, method: state.methods[0] || '',
      freq: 'monthly', day: td.getDate(), month: td.getMonth() + 1, weekday: td.getDay(), start: t, end: '', active: true, activeFrom: null };
    function opts(n1, n2, sel, fmt) { var s = ''; for (var i = n1; i <= n2; i++) s += '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + fmt(i) + '</option>'; return s; }
    function html() {
      return '<h2>' + (isNew ? '고정 항목 추가' : '고정 항목 수정') + '</h2>' + typeToggle(d.type) +
        '<div class="field"><label>이름</label><input type="text" id="r-name" maxlength="30" value="' + esc(d.name) + '" placeholder="예: 월세, 통신비, 월급"></div>' +
        '<div class="field"><label>금액</label><input id="r-amount" class="amount-input" inputmode="numeric" autocomplete="off" placeholder="0" value="' + (d.amount ? fmtInput(d.amount) : '') + '"></div>' +
        '<div class="field"><label>분류</label><div class="chips" id="r-cats">' + catChips(d.type, d.catId) + '</div></div>' +
        '<div class="field"><label>결제수단</label><select id="r-method">' + methodOptions(d.method) + '</select></div>' +
        '<div class="two"><div class="field"><label>주기</label><select id="r-freq">' +
        ['monthly', 'weekly', 'yearly'].map(function (f) { return '<option value="' + f + '"' + (d.freq === f ? ' selected' : '') + '>' + FREQ[f] + '</option>'; }).join('') + '</select></div>' +
        '<div class="field" id="r-month-wrap"' + (d.freq === 'yearly' ? '' : ' hidden') + '><label>월</label><select id="r-month">' + opts(1, 12, d.month, function (i) { return i + '월'; }) + '</select></div>' +
        '<div class="field" id="r-wd-wrap"' + (d.freq === 'weekly' ? '' : ' hidden') + '><label>요일</label><select id="r-weekday">' + opts(0, 6, d.weekday, function (i) { return WD[i] + '요일'; }) + '</select></div></div>' +
        '<div class="field" id="r-day-wrap"' + (d.freq === 'weekly' ? ' hidden' : '') + '><label>날짜</label><select id="r-day">' + opts(1, 31, d.day, function (i) { return i + '일'; }) + '</select>' +
        '<div class="hint">그 달에 없는 날짜(예: 31일, 2월 30일)는 그 달 말일에 입력합니다.</div></div>' +
        '<div class="two"><div class="field"><label>시작일</label><input type="date" id="r-start" value="' + esc(d.start) + '"></div>' +
        '<div class="field"><label>종료일 (없으면 비움)</label><input type="date" id="r-end" value="' + esc(d.end) + '"></div></div>' +
        '<div class="hint" style="margin-top:-6px;margin-bottom:12px">시작일이 오늘보다 앞이면 그사이 지난 회차도 저장할 때 바로 입력됩니다. <button type="button" class="btn small" data-act="clear-end">종료일 지우기</button></div>' +
        '<div class="row"><span class="grow">자동 입력 켜기</span><label class="switch"><input type="checkbox" id="r-active"' + (d.active ? ' checked' : '') + '><span></span></label></div>' +
        '<div class="sheet-actions">' + (isNew ? '<button class="btn" data-act="cancel">취소</button>' : '<button class="btn danger" data-act="delete">삭제</button>') +
        '<button class="btn primary" data-act="save">저장</button></div>';
    }
    function keep() {
      d.name = $('#r-name').value.trim();
      d.amount = Number(digits($('#r-amount').value)) || 0;
      d.method = $('#r-method').value; d.freq = $('#r-freq').value;
      d.month = Number($('#r-month').value); d.weekday = Number($('#r-weekday').value); d.day = Number($('#r-day').value);
      d.start = $('#r-start').value; d.end = $('#r-end').value; d.active = $('#r-active').checked;
    }
    function redraw() {
      openSheet(html(), onClick);
      bindAmount($('#r-amount'));
      $('#r-freq').addEventListener('change', function () {
        var f = $('#r-freq').value;
        $('#r-month-wrap').hidden = f !== 'yearly';
        $('#r-wd-wrap').hidden = f !== 'weekly';
        $('#r-day-wrap').hidden = f === 'weekly';
      });
    }
    function onClick(e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.type) { keep(); if (d.type !== b.dataset.type) { d.type = b.dataset.type; d.catId = null; } redraw(); return; }
      if (b.dataset.cat) {
        d.catId = b.dataset.cat;
        document.querySelectorAll('#r-cats .chip').forEach(function (c) { c.classList.toggle('on', c.dataset.cat === d.catId); });
        return;
      }
      var act = b.dataset.act;
      if (act === 'clear-end') { $('#r-end').value = ''; return; }
      if (act === 'cancel') { closeSheet(); return; }
      if (act === 'delete') {
        if (!confirm('이 고정 항목을 삭제할까요? 이미 입력된 내역은 그대로 남습니다.')) return;
        state.recurs = state.recurs.filter(function (x) { return x.id !== r.id; });
        Object.keys(state.occ).forEach(function (k) { if (k.indexOf(r.id + '|') === 0) delete state.occ[k]; });
        save(); closeSheet(); render(); toast('삭제했습니다.');
        return;
      }
      if (act === 'save') {
        keep();
        if (!d.amount) { alert('금액을 입력하세요.'); return; }
        if (!d.catId) { alert('분류를 고르세요.'); return; }
        if (!isYmd(d.start)) { alert('시작일을 고르세요.'); return; }
        if (d.end && d.end < d.start) { alert('종료일이 시작일보다 앞입니다.'); return; }
        if (!d.name) d.name = cat(d.catId).name;
        if (isNew) {
          d.activeFrom = null;
          state.recurs.push(d);
        } else {
          if (d.start !== r.start) d.activeFrom = null;        // 시작일을 바꾸면 그 시작일부터 다시 계산
          if (d.freq !== r.freq) {                             // 주기를 바꾸면 회차 열쇠 모양이 달라져 지난 회차가 다시 들어가므로 오늘부터
            var last = '';                                     // 오늘 회차가 이미 들어갔으면 같은 날 두 번 들어가지 않게 내일부터
            Object.keys(state.occ).forEach(function (k) { if (k.indexOf(r.id + '|') === 0 && state.occ[k] > last) last = state.occ[k]; });
            state.tx.forEach(function (x) { if (x.recurId === r.id && x.date > last) last = x.date; });
            if (last >= t) { var nx = R.parseYmd(last); nx.setDate(nx.getDate() + 1); d.activeFrom = R.ymd(nx); }
            else d.activeFrom = t;
          }
          if (d.active && !r.active && d.freq === r.freq) d.activeFrom = t;   // 꺼져 있던 기간은 채우지 않음 (주기도 바꿨으면 위에서 정한 날짜를 그대로 씀)
          var i = state.recurs.findIndex(function (x) { return x.id === r.id; });
          if (i >= 0) state.recurs[i] = d;
        }
        save();
        var n = runRecurring();
        closeSheet(); render();
        toast(n ? '저장했습니다. 지난 회차 ' + n + '건을 입력했습니다.' : '저장했습니다.');
      }
    }
    redraw();
  }

  // 분류 입력·수정
  function openCatForm(c) {
    var isNew = !c;
    var d = c ? Object.assign({}, c) : { id: uid(), type: ui.catTab, name: '', color: COLORS[state.categories.length % COLORS.length], budget: 0 };
    var html = '<h2>' + (isNew ? TYPE[d.type] + ' 분류 추가' : '분류 수정') + '</h2>' +
      '<div class="field"><label>이름</label><input type="text" id="c-name" maxlength="30" value="' + esc(d.name) + '"></div>' +
      '<div class="field"><label>색</label><div class="color-row" id="c-colors">' + COLORS.map(function (col) {
        return '<button type="button" data-color="' + col + '" style="background:' + col + '" class="' + (col === d.color ? 'on' : '') + '" aria-label="색"></button>';
      }).join('') + '</div></div>' +
      (d.type === 'expense' ? '<div class="field"><label>월 예산 (없으면 비움)</label><input id="c-budget" class="amount-input" inputmode="numeric" placeholder="0" value="' + (d.budget ? fmtInput(d.budget) : '') + '"></div>' : '') +
      '<div class="sheet-actions">' + (isNew ? '<button class="btn" data-act="cancel">취소</button>' : '<button class="btn danger" data-act="delete">삭제</button>') +
      '<button class="btn primary" data-act="save">저장</button></div>';
    openSheet(html, function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.color) {
        d.color = b.dataset.color;
        document.querySelectorAll('#c-colors button').forEach(function (x) { x.classList.toggle('on', x.dataset.color === d.color); });
        return;
      }
      var act = b.dataset.act;
      if (act === 'cancel') closeSheet();
      else if (act === 'delete') {
        var used = state.tx.filter(function (t) { return t.catId === c.id; }).length;
        var usedR = state.recurs.filter(function (r) { return r.catId === c.id; }).length;
        var msg = '"' + c.name + '" 분류를 삭제할까요?';
        if (used || usedR) msg += '\n이 분류를 쓴 내역 ' + used + '건, 고정 항목 ' + usedR + '건은 "미분류"로 바뀝니다.';
        if (!confirm(msg)) return;
        state.categories = state.categories.filter(function (x) { return x.id !== c.id; });
        state.tx.forEach(function (t) { if (t.catId === c.id) t.catId = null; });
        state.recurs.forEach(function (r) { if (r.catId === c.id) r.catId = null; });
        save(); closeSheet(); render(); toast('삭제했습니다.');
      } else if (act === 'save') {
        d.name = $('#c-name').value.trim();
        if (!d.name) { alert('이름을 입력하세요.'); return; }
        var dup = state.categories.some(function (x) { return x.type === d.type && x.name === d.name && x.id !== d.id; });
        if (dup) { alert('같은 이름의 분류가 있습니다.'); return; }
        if ($('#c-budget')) d.budget = Number(digits($('#c-budget').value)) || 0;
        if (isNew) state.categories.push(d);
        else { var i = state.categories.findIndex(function (x) { return x.id === c.id; }); if (i >= 0) state.categories[i] = d; }
        save(); closeSheet(); render(); toast('저장했습니다.');
      }
    });
    if ($('#c-budget')) bindAmount($('#c-budget'));
  }

  // 예산만 고치기
  function openBudgetForm(c) {
    openSheet('<h2>' + esc(c.name) + ' 월 예산</h2>' +
      '<div class="field"><label>금액 (없애려면 비움)</label><input id="b-amount" class="amount-input" inputmode="numeric" placeholder="0" value="' + (c.budget ? fmtInput(c.budget) : '') + '"></div>' +
      '<div class="hint">예산은 매달 같은 금액으로 적용됩니다.</div>' +
      '<div class="sheet-actions"><button class="btn" data-act="cancel">취소</button><button class="btn primary" data-act="save">저장</button></div>',
    function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'cancel') closeSheet();
      if (b.dataset.act === 'save') {
        c.budget = Number(digits($('#b-amount').value)) || 0;
        save(); closeSheet(); render();
      }
    });
    bindAmount($('#b-amount'));
    setTimeout(function () { var a = $('#b-amount'); if (a) a.focus(); }, 50);
  }

  /* ---------- 내보내기·불러오기 ---------- */
  function csvCell(v, text) {
    var s = String(v == null ? '' : v);
    if (text && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // 엑셀 수식으로 읽히지 않게
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function toCSV(list) {
    var rows = [['날짜', '구분', '분류', '금액', '결제수단', '메모', '자동입력'].map(function (h) { return csvCell(h); }).join(',')];
    sortTx(list).reverse().forEach(function (t) {
      rows.push([csvCell(t.date), csvCell(TYPE[t.type]), csvCell(cat(t.catId).name, true), csvCell(t.amount),
        csvCell(t.method, true), csvCell(t.memo, true), csvCell(t.auto ? '예' : '')].join(','));
    });
    return '\uFEFF' + rows.join('\r\n');
  }
  function stamp() { return today().replace(/-/g, ''); }
  function saveFile(name, content, mime) {
    var blob = new Blob([content], { type: mime });
    var mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var file = null;
    try { file = new File([blob], name, { type: mime }); } catch (e) { file = null; }
    if (mobile && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).catch(function (e) { if (e && e.name !== 'AbortError') download(); });
      return;
    }
    download();
    function download() {
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }
  }
  function importBackup(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var obj;
      try { obj = JSON.parse(reader.result); } catch (e) { alert('백업 파일을 읽지 못했습니다.'); return; }
      var data = obj && obj.data ? obj.data : obj;
      if (!data || !Array.isArray(data.tx) || !Array.isArray(data.categories)) { alert('이 가계부의 백업 파일이 아닙니다.'); return; }
      var next = normalize(data);
      if (!confirm('백업 파일의 내역 ' + next.tx.length + '건, 고정 항목 ' + next.recurs.length + '건으로 지금 데이터를 바꿉니다.\n지금 휴대폰에 있는 데이터는 사라집니다. 계속할까요?')) return;
      state = next; save();
      var n = runRecurring();
      render(); toast('불러왔습니다.' + (n ? ' 고정 항목 ' + n + '건을 자동 입력했습니다.' : ''));
    };
    reader.readAsText(file);
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', function (e) {
    if (e.target.closest('#sheet')) return;
    if (e.target.id === 'sheetBackdrop') { closeSheet(); return; }
    var tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) { ui.tab = tabBtn.dataset.tab; ui.search = null; render(); window.scrollTo(0, 0); return; }
    var el = e.target.closest('[data-action]'); if (!el) return;
    var a = el.dataset.action, id = el.dataset.id;
    switch (a) {
      case 'prev-month': case 'next-month':
        var d = new Date(ui.y, ui.m - 1 + (a === 'prev-month' ? -1 : 1), 1);
        ui.y = d.getFullYear(); ui.m = d.getMonth() + 1; ui.calSel = null; render(); break;
      case 'this-month':
        var n = new Date(); ui.y = n.getFullYear(); ui.m = n.getMonth() + 1; ui.calSel = null; render(); break;
      case 'add-tx': openTxForm(null); break;
      case 'edit-tx': var t = state.tx.find(function (x) { return x.id === id; }); if (t) openTxForm(t); break;
      case 'cal-day': ui.calSel = el.dataset.date; render(); break;
      case 'stat-type': ui.statType = el.dataset.type; render(); break;
      case 'edit-budget': var bc = state.categories.find(function (x) { return x.id === id; }); if (bc) openBudgetForm(bc); break;
      case 'add-recur': openRecurForm(null); break;
      case 'edit-recur': var r = state.recurs.find(function (x) { return x.id === id; }); if (r) openRecurForm(r); break;
      case 'cat-tab': ui.catTab = el.dataset.type; render(); break;
      case 'add-cat': openCatForm(null); break;
      case 'edit-cat': var c = state.categories.find(function (x) { return x.id === id; }); if (c) openCatForm(c); break;
      case 'add-method':
        var name = (prompt('결제수단 이름 (예: 우리카드)') || '').trim().slice(0, 20);
        if (!name) break;
        if (state.methods.indexOf(name) >= 0) { alert('이미 있습니다.'); break; }
        state.methods.push(name); save(); render(); break;
      case 'del-method':
        var i = Number(el.dataset.i), m = state.methods[i];
        if (m != null && confirm('"' + m + '" 결제수단을 목록에서 뺄까요? 이미 입력한 내역의 결제수단 이름은 그대로 남습니다.')) {
          state.methods.splice(i, 1); save(); render();
        }
        break;
      case 'export-csv': saveFile('가계부-전체-' + stamp() + '.csv', toCSV(state.tx), 'text/csv;charset=utf-8'); break;
      case 'export-search': saveFile('가계부-검색-' + stamp() + '.csv', toCSV(searchTx(ui.search)), 'text/csv;charset=utf-8'); break;
      case 'export-backup':
        saveFile('가계부-백업-' + stamp() + '.json', JSON.stringify({ app: 'gagyebu', version: 1, exportedAt: new Date().toISOString(), data: state }), 'application/json');
        break;
      case 'import-backup': $('#importFile').value = ''; $('#importFile').click(); break;
      case 'open-search':
        var p = prefix(ui.y, ui.m);
        ui.search = { q: '', from: p + '-01', to: p + '-' + R.pad(R.lastDay(ui.y, ui.m)), type: 'all', catId: '', method: '' };
        render(); window.scrollTo(0, 0); setTimeout(function () { var q = $('#s-q'); if (q) q.focus(); }, 50); break;
      case 'close-search': ui.search = null; render(); break;
      case 's-range': setRange(el.dataset.k); break;
    }
  });

  document.addEventListener('change', function (e) {
    var id = e.target.dataset && e.target.dataset.recurToggle;
    if (id) {
      var r = state.recurs.find(function (x) { return x.id === id; });
      if (!r) return;
      r.active = e.target.checked;
      if (r.active) r.activeFrom = today(); // 꺼져 있던 동안의 회차는 채우지 않음
      save();
      var n = r.active ? runRecurring() : 0;
      render();
      toast(r.active ? '자동 입력을 켰습니다.' + (n ? ' ' + n + '건 입력했습니다.' : '') : '자동 입력을 껐습니다.');
    }
    if (e.target.id === 'importFile' && e.target.files[0]) importBackup(e.target.files[0]);
  });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  /* ---------- 자동 입력 시점 ---------- */
  var lastDay = today();
  function recheck() {
    if (!$('#sheet').hidden) return; // 입력 중에는 건드리지 않음
    state = load();                  // 다른 탭에서 바뀐 내용 반영
    var n = runRecurring();
    lastDay = today();
    render();
    if (n) toast('고정 항목 ' + n + '건을 자동으로 입력했습니다.');
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') recheck(); });
  setInterval(function () { if (today() !== lastDay && document.visibilityState === 'visible') recheck(); }, 60000);
  window.addEventListener('storage', function (e) { if (e.key === KEY && $('#sheet').hidden) { state = load(); render(); } });

  /* ---------- 시작 ---------- */
  var first = runRecurring();
  render();
  if (first) toast('고정 항목 ' + first + '건을 자동으로 입력했습니다.');

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () {}); });
  }
})();
