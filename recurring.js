/* 고정 수입·지출 자동 입력 계산 (화면과 분리된 순수 함수) */
(function (global) {
  'use strict';

  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  // m: 1~12
  function lastDay(y, m) { return new Date(y, m, 0).getDate(); }

  // 같은 회차를 가리키는 열쇠: 매월=YYYY-MM, 매년=YYYY, 매주=그 주 월요일
  function periodKey(freq, dateStr) {
    if (freq === 'monthly') return dateStr.slice(0, 7);
    if (freq === 'yearly') return dateStr.slice(0, 4);
    var d = parseYmd(dateStr);
    var back = (d.getDay() + 6) % 7; // 월요일=0
    d.setDate(d.getDate() - back);
    return 'W' + ymd(d);
  }

  // from~to(둘 다 포함) 사이의 회차 날짜 목록
  function occurrences(r, from, to) {
    var out = [];
    if (!from || !to || from > to) return out;
    var f = parseYmd(from), t = parseYmd(to);
    var ds, y, m;
    if (r.freq === 'monthly') {
      y = f.getFullYear(); m = f.getMonth() + 1;
      var ty = t.getFullYear(), tm = t.getMonth() + 1;
      while (y < ty || (y === ty && m <= tm)) {
        ds = y + '-' + pad(m) + '-' + pad(Math.min(r.day, lastDay(y, m)));
        if (ds >= from && ds <= to) out.push(ds);
        m++; if (m > 12) { m = 1; y++; }
      }
    } else if (r.freq === 'yearly') {
      for (y = f.getFullYear(); y <= t.getFullYear(); y++) {
        ds = y + '-' + pad(r.month) + '-' + pad(Math.min(r.day, lastDay(y, r.month)));
        if (ds >= from && ds <= to) out.push(ds);
      }
    } else if (r.freq === 'weekly') {
      var d = new Date(f.getTime());
      d.setDate(d.getDate() + ((r.weekday - d.getDay() + 7) % 7));
      while (d <= t) { out.push(ymd(d)); d.setDate(d.getDate() + 7); }
    }
    return out;
  }

  /*
    state.recurs 의 켜진 항목마다 오늘까지 지난 회차를 찾아 state.tx 에 넣는다.
    - 시작: max(시작일, 다시 켠 날)
    - 끝: min(오늘, 종료일)
    - 이미 넣은 회차(state.occ 기록 또는 같은 고정 항목의 같은 회차 내역)는 건너뛴다.
    반환값: 새로 넣은 건수
  */
  function run(state, today, makeId) {
    var added = 0;
    state.occ = state.occ || {};
    var existing = {};
    state.tx.forEach(function (t) {
      if (!t.recurId) return;
      var r = state.recurs.find(function (x) { return x.id === t.recurId; });
      if (!r) return;
      var key = t.occKey || (t.recurId + '|' + periodKey(r.freq, t.date));
      existing[key] = true;
    });
    state.recurs.forEach(function (r) {
      if (!r.active) return;
      var from = r.start || today;
      if (r.activeFrom && r.activeFrom > from) from = r.activeFrom;
      var to = today;
      if (r.end && r.end < to) to = r.end;
      occurrences(r, from, to).forEach(function (ds) {
        var key = r.id + '|' + periodKey(r.freq, ds);
        if (state.occ[key] || existing[key]) return;
        state.occ[key] = ds;
        existing[key] = true;
        state.tx.push({
          id: makeId(), type: r.type, date: ds, amount: r.amount,
          catId: r.catId, method: r.method, memo: r.name,
          auto: true, recurId: r.id, occKey: key, createdAt: Date.now()
        });
        added++;
      });
    });
    return added;
  }

  global.Recur = { pad: pad, ymd: ymd, parseYmd: parseYmd, lastDay: lastDay,
    periodKey: periodKey, occurrences: occurrences, run: run };
})(typeof window !== 'undefined' ? window : globalThis);
