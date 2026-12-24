// 데이터: 저장, 불러오기, 계산. 화면 코드는 app.js에 있습니다.
// 모든 기록은 이 기기의 브라우저(localStorage)에만 저장되고 밖으로 전송되지 않습니다.
const KEY = 'function-app-v1';
const TASKS = () => [{ id: 'a', title: '교재 문제 풀기', made: '' }, { id: 'b', title: '오답 고치기', made: '' }]; // 새 단원에 넣어 주는 학생 미션. made는 나중에 더한 때
const ATT = ['출석', '지각', '결석'], HW = ['완료', '미흡', '미이행'], STATUS = ['재원', '휴원', '퇴원'];

// 목록마다 들어가는 글자 칸. 저장된 기록이나 백업을 읽을 때 빠진 칸을 채웁니다.
const FIELDS = {
  classes: 'name time',
  students: 'name school grade phone memo classId status joined',
  tests: 'title type classId date',
  units: 'title classId plan doneDate',
  homework: 'title classId due',
  wrongs: 'studentId type source no date',
  makeups: 'studentId date time reason content absent',
  consults: 'studentId date channel content',
  materials: 'title kind classId link memo',
};
const LISTS = Object.keys(FIELDS);
const DATES = ['date', 'due', 'plan', 'doneDate', 'joined', 'absent'];

// ── 날짜 ('2026-03-02' 꼴의 글자로 다룹니다) ──
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s);
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d); };
const monthRange = n => { const d = new Date(), y = d.getFullYear(), m = d.getMonth() + n; return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))]; };
const DAYS = '일월화수목금토';
const showDay = s => { if (!s) return ''; const d = parseDay(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`; };
const shortDay = s => s ? `${+s.slice(5, 7)}/${+s.slice(8)}` : '';
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ── 저장과 불러오기 ──
function emptyDb() {
  const d = { v: 1, sample: false, lastBackup: '', settings: { academy: '', teacher: '' }, attendance: {}, comments: {}, unsent: [] };
  LISTS.forEach(k => d[k] = []);
  return d;
}

// 이 앱의 기록이 맞는지 확인하고 형식을 맞춥니다. 아니면 null을 돌려줍니다.
function normalize(x) {
  const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const pick = (o, ok) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k, v]) => ok(v, k)));
  const str = v => v == null ? '' : String(v);
  if (!isObj(x) || x.v !== 1 || !Array.isArray(x.classes) || !Array.isArray(x.students)) return null;
  const d = { ...emptyDb(), ...x, sample: !!x.sample, lastBackup: isDay(x.lastBackup) ? x.lastBackup : '' };
  d.settings = { academy: str(x.settings?.academy), teacher: str(x.settings?.teacher) };
  for (const k of LISTS) {
    if (!Array.isArray(d[k]) || !d[k].every(r => isObj(r) && /^[a-z0-9]+$/i.test(r.id))) return null;
    d[k] = d[k].map(r => {
      const row = { ...r, id: String(r.id) };
      for (const f of FIELDS[k].split(' ')) row[f] = DATES.includes(f) && !isDay(r[f]) ? '' : str(r[f]);
      if ('done' in row) row.done = !!row.done;
      return row;
    });
  }
  d.classes.forEach(c => c.days = Array.isArray(c.days) ? c.days.filter(n => Number.isInteger(n) && n >= 0 && n < 7) : []);
  d.students.forEach(s => { if (!STATUS.includes(s.status)) s.status = '재원'; });
  d.tests.forEach(t => { t.max = t.max > 0 ? Number(t.max) : 100; t.scores = pick(t.scores, n => Number.isFinite(n) && n >= 0); });
  d.homework.forEach(h => h.status = pick(h.status, v => HW.includes(v)));
  d.units.forEach(u => u.tasks = Array.isArray(u.tasks) ? u.tasks.filter(t => isObj(t) && /^[a-z0-9]+$/i.test(t.id) && str(t.title)).map(t => ({ id: String(t.id), title: str(t.title), made: str(t.made) })) : TASKS());
  d.unsent = Array.isArray(x.unsent) ? x.unsent.map(str) : [];
  d.attendance = pick(x.attendance, (_, day) => isDay(day));
  for (const day in d.attendance) d.attendance[day] = pick(d.attendance[day], v => ATT.includes(v));
  d.comments = pick(x.comments, v => typeof v === 'string');
  return d;
}

let db, saveError = false, brokenCopy = '', locked = false;
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { saveError = true; }
  if (raw) {
    try { db = normalize(JSON.parse(raw)); } catch { db = null; }
    if (db) return;
    // 읽지 못한 기록은 버리지 않고 따로 남깁니다. 남길 수 없으면 덮어쓰지 않도록 저장을 멈춥니다.
    brokenCopy = raw;
    try { localStorage.setItem(KEY + '-broken', raw); } catch { locked = true; }
  }
  db = sampleDb();
}
function save() {
  saveError = locked;
  if (!locked) try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { saveError = true; }
  return !saveError;
}

// ── 찾기와 계산 ──
const find = (list, id) => db[list].find(x => x.id === id);
const className = id => find('classes', id)?.name || '반 없음';
const studentName = id => find('students', id)?.name || '삭제된 학생';
const byName = (a, b) => a.name.localeCompare(b.name, 'ko');
// 학생에게 보이는 단원의 모양. 예정일은 보내지 않습니다.
const shared = ({ id, title, done, doneDate, tasks }) => ({ id, title, done, doneDate, tasks });
const active = cid => db.students.filter(s => s.status === '재원' && (!cid || s.classId === cid)).sort(byName);
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const r1 = n => n == null ? '–' : String(Math.round(n * 10) / 10);
const inRange = (d, a, b) => (!a || d >= a) && (!b || d <= b);

// 테스트나 과제의 대상: 지금 그 반의 재원생과, 반을 옮겼거나 그만두었어도 기록이 있는 학생
const roster = (cid, rec) => db.students.filter(s => (s.status === '재원' && s.classId === cid) || rec[s.id] != null).sort(byName);

// 출석부에 나올 학생: 반을 고르면 그 반 전체, 고르지 않으면 그날 수업이 있는 반만
function dayStudents(day, cid) {
  const dow = parseDay(day).getDay(), rec = db.attendance[day] || {};
  return active(cid).filter(s => cid || rec[s.id] || find('classes', s.classId)?.days.includes(dow));
}

function testStats(t) {
  const v = Object.values(t.scores);
  return { n: v.length, avg: mean(v), hi: v.length ? Math.max(...v) : null, lo: v.length ? Math.min(...v) : null };
}
// 만점이 서로 다른 테스트를 함께 비교할 수 있게 100점 기준으로 바꿉니다.
function studentTests(sid, a, b) {
  return db.tests.filter(t => t.scores[sid] != null && inRange(t.date, a, b))
    .sort((x, y) => x.date.localeCompare(y.date))
    .map(t => ({ t, score: t.scores[sid], pct: t.scores[sid] / t.max * 100, avgPct: testStats(t).avg / t.max * 100 }));
}

function summary(sid, a, b) {
  const s = find('students', sid), att = { 출석: 0, 지각: 0, 결석: 0 }, hw = { 완료: 0, 미흡: 0, 미이행: 0 };
  for (const [d, r] of Object.entries(db.attendance)) if (r[sid] && inRange(d, a, b)) att[r[sid]]++;
  for (const h of db.homework) if (h.status[sid] && inRange(h.due, a, b)) hw[h.status[sid]]++;
  const tests = studentTests(sid, a, b), avgOf = k => mean(tests.filter(x => x.t.type === k).map(x => x.pct));
  return {
    s, att, hw, tests,
    attN: att.출석 + att.지각 + att.결석, hwN: hw.완료 + hw.미흡 + hw.미이행,
    avg: mean(tests.map(x => x.pct)), classAvg: mean(tests.map(x => x.avgPct)), daily: avgOf('일일'), weekly: avgOf('주간'),
    wrongs: db.wrongs.filter(w => w.studentId === sid && inRange(w.date, a, b)),
    units: db.units.filter(u => u.classId === s.classId && u.done && inRange(u.doneDate, a, b)),
  };
}

function weakTypes(list) {
  const m = new Map();
  list.forEach(w => { const k = w.type || '유형 미입력'; m.set(k, (m.get(k) || 0) + 1); });
  return [...m].sort((a, b) => b[1] - a[1]);
}

// 챙겨 볼 학생: 최근 테스트가 그 앞 세 번의 평균보다 10점 넘게 떨어졌거나, 2주 안에 결석이나 과제 미이행이 두 번 이상
function needCare() {
  const from = addDays(today(), -14), out = [];
  for (const s of active()) {
    const why = [], ts = studentTests(s.id), q = summary(s.id, from, today());
    if (ts.length >= 3) {
      const drop = mean(ts.slice(-4, -1).map(x => x.pct)) - ts.at(-1).pct;
      if (drop > 10) why.push(`최근 테스트 ${r1(drop)}점 하락`);
    }
    if (q.att.결석 >= 2) why.push(`2주간 결석 ${q.att.결석}회`);
    if (q.hw.미이행 >= 2) why.push(`2주간 과제 미이행 ${q.hw.미이행}회`);
    if (why.length) out.push({ s, why });
  }
  return out;
}

// ── 상담 문구 초안 ──
// 입력한 기록을 정해진 문장에 넣어 만듭니다. 인공지능이나 외부 서버를 쓰지 않습니다.
function draftLines(sid, a, b) {
  const q = summary(sid, a, b), L = [];
  if (q.units.length) L.push(`이 기간에는 ${q.units.map(u => `'${u.title}'`).join(', ')} 단원을 학습했습니다.`);
  if (q.attN) L.push(q.att.결석 || q.att.지각
    ? `총 ${q.attN}회 수업 중 ${[q.att.지각 && `지각 ${q.att.지각}회`, q.att.결석 && `결석 ${q.att.결석}회`].filter(Boolean).join(', ')}가 있었습니다.`
    : `총 ${q.attN}회 수업에 모두 제시간에 출석했습니다.`);
  if (q.tests.length) {
    const d = q.avg - q.classAvg, first = q.tests[0].pct, last = q.tests.at(-1).pct;
    let t = `테스트 ${q.tests.length}회의 평균은 100점 기준 ${r1(q.avg)}점으로, 반 평균(${r1(q.classAvg)}점)`
      + (Math.abs(d) < 3 ? '과 비슷한 수준입니다.' : d > 0 ? '보다 높습니다.' : '보다 낮아 보완이 필요합니다.');
    if (last - first >= 5) t += ' 기간 초보다 점수가 올랐습니다.';
    if (last - first <= -5) t += ' 기간 초보다 점수가 내려가 원인을 함께 살펴보고 있습니다.';
    L.push(t);
  }
  if (q.hwN) L.push(q.hw.완료 === q.hwN ? `과제 ${q.hwN}회를 모두 완료했습니다.`
    : `과제 ${q.hwN}회 중 ${HW.filter(k => q.hw[k]).map(k => `${k} ${q.hw[k]}회`).join(', ')}입니다.${q.hw.미이행 ? ' 가정에서도 과제를 챙겨 주시면 큰 도움이 됩니다.' : ''}`);
  const w = weakTypes(q.wrongs.filter(x => !x.done && x.type)).slice(0, 2);
  if (w.length) L.push(`${w.map(x => `'${x[0]}'`).join(', ')} 유형에서 오답이 남아 있어 다시 풀며 보완할 예정입니다.`);
  return L;
}
function draftReview(sid, a, b) {
  const L = draftLines(sid, a, b);
  return [`안녕하세요. ${studentName(sid)} 학생의 ${showDay(a)}부터 ${showDay(b)}까지 수학 학습 내용을 안내드립니다.`,
    ...(L.length ? L : ['이 기간에 입력된 기록이 없습니다.']), '궁금하신 점은 편하게 말씀해 주세요. 감사합니다.'].join('\n\n');
}

// ── 예시 데이터 (모두 가상). 오늘 날짜를 기준으로 지난 4주를 만듭니다 ──
function sampleDb() {
  const d = emptyDb(), T = today(), dow = parseDay(T).getDay(), weekend = dow === 0 || dow === 6, odd = [1, 3, 5].includes(dow);
  d.sample = true;
  d.settings.academy = '예시 수학학원';
  d.classes = [
    { id: 'c1', name: '고1 공통수학', time: '18:00', days: weekend ? [3, dow].sort() : odd ? [1, 3, 5] : [2, 4] },
    { id: 'c2', name: '중3 심화', time: '16:30', days: weekend ? [1, 5] : odd ? [2, 4] : [1, 3, 5] },
  ];
  d.students = [['김가온', '한빛고', 'c1'], ['박다온', '한빛고', 'c1'], ['이라온', '새봄고', 'c1'], ['정마루', '새봄고', 'c1'], ['최나래', '한빛고', 'c1'],
    ['강바다', '푸른중', 'c2'], ['윤하늘', '푸른중', 'c2'], ['임도담', '솔잎중', 'c2'], ['한별', '솔잎중', 'c2']]
    .map(([name, school, classId], i) => ({ id: 's' + (i + 1), name, school, classId, grade: classId === 'c1' ? '고1' : '중3', status: '재원', phone: `010-0000-000${i + 1}`, joined: addDays(T, -90 - i * 12), memo: '' }));

  const tests = {
    c1: [['다항식의 연산', '일일'], ['항등식', '일일'], ['다항식 종합', '주간'], ['인수분해', '일일'], ['복소수', '일일'], ['인수분해와 복소수', '주간']],
    c2: [['제곱근과 실수', '일일'], ['근호를 포함한 식', '일일'], ['실수와 그 계산', '주간'], ['다항식의 곱셈', '일일'], ['인수분해', '일일'], ['곱셈 공식과 인수분해', '주간']],
  };
  const units = {
    c1: ['다항식의 연산', '항등식과 나머지정리', '인수분해', '복소수', '이차방정식', '이차방정식과 이차함수', '여러 가지 방정식', '여러 가지 부등식', '경우의 수', '행렬'],
    c2: ['제곱근과 실수', '근호를 포함한 식의 계산', '다항식의 곱셈', '인수분해', '이차방정식', '이차함수의 그래프', '삼각비', '원의 성질'],
  };
  // 숫자는 뒤에서 몇 번째 수업인지
  const absent = { s4: [1], s1: [4] }, late = { s2: [3], s6: [2], s8: [2, 5] };
  const level = { s1: 92, s2: 78, s3: 85, s4: 64, s5: 88, s6: 94, s7: 81, s8: 73, s9: 86 }, wave = [3, -4, 2, 5, -3, 4], done = ['완료', '완료', '완료', '미흡', '완료', '완료'];
  const missed = {};

  for (const c of d.classes) {
    const on = i => c.days.includes(parseDay(addDays(T, i)).getDay()), mine = d.students.filter(s => s.classId === c.id);
    const past = [], next = [];
    for (let i = -28; i < 0; i++) if (on(i)) past.push(addDays(T, i));
    for (let i = 1; i <= 45; i++) if (on(i)) next.push(addDays(T, i));
    const n = past.length, at = x => past[Math.round(x * (n - 1))];

    past.forEach((day, i) => {
      const rec = d.attendance[day] ||= {};
      mine.forEach(s => rec[s.id] = absent[s.id]?.includes(n - i) ? '결석' : late[s.id]?.includes(n - i) ? '지각' : '출석');
    });
    mine.forEach(s => absent[s.id]?.forEach(k => missed[s.id] = past[n - k]));

    tests[c.id].forEach(([title, type], i) => {
      const max = type === '주간' ? 100 : 20, date = at(i / 5), scores = {};
      mine.forEach((s, j) => {
        if (d.attendance[date][s.id] === '결석') return;
        const p = level[s.id] + wave[(i + j) % 6] + (s.id === 's4' ? i * 3 : 0) - (s.id === 's2' && i === 5 ? 22 : 0);
        scores[s.id] = Math.round(Math.min(100, p) * max / 100);
      });
      d.tests.push({ id: c.id + 't' + i, classId: c.id, type, title, date, max, scores });
    });
    units[c.id].forEach((title, i) => d.units.push({
      id: c.id + 'u' + i, classId: c.id, title, done: i < 4, doneDate: i < 4 ? at(.2 + i * .25) : '', plan: i < 4 ? '' : next[(i - 3) * c.days.length - 1] || '', tasks: i === 4 ? [{ id: 'a', title: '유형 문제집 45~52쪽', made: '' }, { id: 'b', title: '오답 고치기', made: '' }] : TASKS(),
    }));
    for (let i = 0; i < 4; i++) {
      const status = {};
      if (i < 3) mine.forEach((s, j) => status[s.id] = s.id === 's4' && i > 0 ? '미이행' : done[(i * 2 + j) % 6]);
      d.homework.push({ id: c.id + 'h' + i, classId: c.id, title: `${units[c.id][i + 1]} 유형 문제`, due: i < 3 ? past[n - 5 + i * 2] : next[0], status });
    }
  }

  d.wrongs = [['s4', '나머지정리', 12], ['s4', '나머지정리', 18], ['s4', '인수분해 공식', 7], ['s2', '복소수의 거듭제곱', 21], ['s2', '나머지정리', 9], ['s3', '항등식의 성질', 15], ['s8', '제곱근의 성질', 4], ['s8', '곱셈 공식의 변형', 27]]
    .map(([studentId, type, no], i) => ({ id: 'w' + i, studentId, type, no: String(no), source: '유형 문제집', date: addDays(T, -10 + i), done: i === 2 }));
  d.makeups = [
    { id: 'm1', studentId: 's4', date: addDays(T, 1), time: '15:00', reason: `${showDay(missed.s4)} 결석 보강`, content: '복소수', absent: missed.s4, done: false },
    { id: 'm2', studentId: 's8', date: addDays(T, 3), time: '14:00', reason: '시험 대비', content: '인수분해', absent: '', done: false },
    { id: 'm3', studentId: 's1', date: addDays(missed.s1, 1), time: '17:00', reason: `${showDay(missed.s1)} 결석 보강`, content: '인수분해', absent: missed.s1, done: true },
  ];
  d.consults = [{ id: 'k1', studentId: 's4', date: addDays(T, -5), channel: '전화', content: '과제 습관에 대해 이야기함. 제출 전날 확인 문자를 보내기로 함.' }];
  d.materials = [
    { id: 'r1', title: '다항식 종합 주간 테스트', kind: '시험지', classId: 'c1', link: '', memo: '20문항, 40분' },
    { id: 'r2', title: '인수분해 공식 정리', kind: '프린트', classId: 'c2', link: '', memo: '연습 문제 포함' },
  ];
  return d;
}
