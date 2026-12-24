// 선생님 화면과 동작, 그리고 모든 화면이 함께 쓰는 조각. 주소의 #이름이 화면을 정합니다 (#home, #scores, #student-아이디 ...).
// 학생 화면과 가입 승인, 영상·파일 올리기는 student.js에, 진도 지도는 map.js에 있습니다.
const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
// 사람이 입력한 글자는 화면에 넣기 전에 반드시 esc를 거칩니다.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const multiline = s => esc(s).replace(/\n/g, '<br>');
const preview = window.self !== window.top;           // 다른 페이지 안의 미리보기에서는 인쇄와 파일 저장이 막힙니다.
const inSafari = navigator.standalone === false;      // 아이폰 사파리에서 홈 화면에 설치하지 않고 연 상태

const ICON = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  students: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3 3 0 010 6M18 14.5c2.2.6 3.5 2.5 3.5 5"/>',
  scores: '<path d="M3 14l6-6 4 4 8-8M5 20v-2M10 20v-6M15 20v-4M20 20V10"/>',
  progress: '<path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14"/>',
  homework: '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M9 13l2 2 4-4"/>',
  makeups: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  consults: '<path d="M4 20l1.5-4A8 8 0 1112 20a8 8 0 01-4-1z"/>',
  reports: '<path d="M6 3h8l5 5v13H6zM9 12h6M9 16h4"/>',
  materials: '<path d="M3 6h6l2 2h10v12H3zM3 11h18"/>',
  setup: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  map: '<path d="M3 20c9 0 7-14 18-14"/><circle cx="12" cy="13" r="2.6" fill="currentColor"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const MENU = [['home', '홈'], ['students', '학생 관리'], ['scores', '성적 관리'], ['progress', '진도 관리'], ['homework', '과제 관리'], ['makeups', '보강 관리'], ['consults', '학부모 상담'], ['reports', '자동 보고서'], ['materials', '수업 자료'], ['setup', '설정']];
const PHONE = { home: '홈', students: '학생', scores: '성적', homework: '과제', consults: '상담' }; // 휴대폰 아래쪽 메뉴
const STUDENT_MENU = [['lessons', '수업', 'play'], ['map', '내 진도', 'map'], ['my', '내 정보', 'person']];
const DETAIL = { student: ['students', 'students'], test: ['tests', 'scores'], hw: ['homework', 'homework'], post: ['', 'materials'], consent: ['', 'setup'], pupil: ['', 'progress'] }; // 상세 화면: [기록 목록, 돌아갈 화면]

// 화면에서 고른 값. 저장하지 않으므로 앱을 다시 열면 처음 값으로 돌아갑니다.
const ui = { cls: '', day: '', stab: 'book', status: '재원', q: '', type: '', htab: 'hw', wrongAll: false, rep: {}, kind: '', pcls: '', mtab: 'post', ptab: 'unit', back: '', log: false };
const STUDENT_ONLY = ['loading', 'start', 'login', 'join', 'wait', 'lessons', 'map', 'stage', 'my'];
let route = 'home', arg = '', shownDay = today(), drawnOn = today();

// ── 화면 조각 ──
const btn = (act, label, id = '', cls = '') => `<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const head = (title, right = '', back = '') => `<header>${back ? `<a class="back" href="#${back}">뒤로</a>` : ''}<h1>${esc(title)}</h1>${right ? `<div class="acts">${right}</div>` : ''}</header>`;
const empty = (text, action = '') => `<div class="empty"><p>${text}</p>${action}</div>`;
const facts = list => esc(list.filter(Boolean).join(', '));
const opts = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const same = list => list.map(x => [x, x]);
const chips = (act, list, v, label) => `<div class="chips" role="group" aria-label="${label}">${list.map(([k, t]) => `<button type="button" data-act="${act}" data-id="${esc(k)}" aria-pressed="${k === v}">${esc(t)}</button>`).join('')}</div>`;
const clsList = () => db.classes.map(c => [c.id, c.name]);
const clsChips = (all = '전체 반') => chips('cls', [['', all], ...clsList()], ui.cls, '반');
const seg = (act, id, list, v, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${list.map((x, i) => `<button type="button" class="s${i}" data-act="${act}" data-id="${esc(id)}" data-v="${x}" aria-pressed="${x === v}">${x}</button>`).join('')}</div>`;
const bar = (pct, label) => `<div class="bar" role="img" aria-label="${esc(label)}"><i style="width:${Math.max(0, Math.min(100, pct || 0))}%"></i></div>`;
const stuLink = id => find('students', id) ? `<a href="#student-${esc(id)}">${esc(studentName(id))}</a>` : esc(studentName(id));
const stuOpts = (keep = '') => [['', '학생 선택'], ...db.students.filter(s => s.status === '재원' || s.id === keep).sort(byName).map(s => [s.id, `${s.name} (${className(s.classId)})`])];
const inCls = sid => !ui.cls || find('students', sid)?.classId === ui.cls;
const needClass = () => empty('먼저 반을 만들어 주세요.', btn('class-edit', '반 만들기', '', 'pri'));
const firstCls = () => ui.cls || db.classes[0]?.id || '';

// ── 알림, 저장, 되돌리기 ──
let toastTimer;
function hideToast() { const t = $('#toast'); t.classList.remove('on'); t.innerHTML = ''; try { t.hidePopover(); } catch {} }
function toast(msg, undo) {
  const t = $('#toast');
  hideToast();
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">되돌리기</button>' : ''}`;
  t.classList.add('on');
  try { t.showPopover(); } catch {} // 입력 창 위에도 보이게 합니다.
  if (undo) $('button', t).onclick = () => { db = JSON.parse(undo); put(); render(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undo ? 9000 : Math.max(3500, msg.length * 110));
}
// 모든 저장은 put을 거칩니다. 되돌리기는 바로 앞의 일에만 쓸 수 있으므로, 새로 저장하면 그 단추를 치웁니다.
function put() {
  if ($('#toast button')) hideToast();
  noteUnits(); save(); sendUnits();
  document.body.classList.toggle('nosave', saveError);
}
function commit(msg) { put(); render(); if (msg && !saveError) toast(msg); }
function undoable(msg, change) {
  const before = JSON.stringify(db);
  change(); put();
  const d = DETAIL[route];
  if (d?.[0] && !find(d[0], arg)) location.replace('#' + d[1]); else render(); // 보던 기록이 없어졌으면 목록으로
  toast(msg, before);
}

// ── 입력 창 ──
// fields: [이름, 라벨, 종류, { req 필수, list 고를 값, hints 추천 값, ph 예시, rows 줄 수, hint 설명, ac 자동 완성, now 지금 파일, val 처음 값 }]
// onSave가 글을 돌려주거나 실패하면 그 까닭을 보여 주고 창을 닫지 않습니다. 서버에 보내는 일이면 끝날 때까지 기다립니다.
function form(title, fields, v, onSave, { onDelete, extra = '', ok = '저장', del = '삭제' } = {}) {
  const d = $('#dlg');
  d.innerHTML = `<form method="dialog" novalidate><h2>${esc(title)}</h2>${fields.map(([n, label, type, o = {}]) => {
    const id = 'f-' + n, val = o.val ?? v[n] ?? '';
    if (type === 'days') return `<fieldset><legend>${label}</legend>${[...DAYS].map((x, i) => `<label class="day"><input type="checkbox" name="${n}" value="${i}"${(val || []).includes(i) ? ' checked' : ''}><span>${x}</span></label>`).join('')}</fieldset>`;
    const ctl = type === 'select' ? `<select id="${id}" name="${n}">${opts(o.list, val)}</select>`
      : type === 'area' ? `<textarea id="${id}" name="${n}" rows="${o.rows || 4}" placeholder="${esc(o.ph)}">${esc(val)}</textarea>`
      : type === 'file' ? `<div class="pick"><label class="btn">${o.now ? '다른 파일로 바꾸기' : '파일 고르기'}<input id="${id}" name="${n}" type="file"></label><span>${esc(o.now || '고른 파일 없음')}</span></div>`
      : `<input id="${id}" name="${n}" type="${type}" value="${esc(val)}" placeholder="${esc(o.ph)}" autocomplete="${o.ac || 'off'}"${o.ac === 'username' ? ' autocapitalize="none" spellcheck="false"' : ''}${type === 'number' ? ' inputmode="decimal" min="1"' : ''}${o.hints ? ` list="${id}-l"` : ''}>${o.hints ? `<datalist id="${id}-l">${o.hints.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
    return `<label for="${id}">${label}${o.req ? '<small> 필수</small>' : ''}</label>${ctl}${o.hint ? `<p class="hint">${o.hint}</p>` : ''}`;
  }).join('')}${extra}<p class="err" role="alert"></p><div class="foot">${onDelete ? `<button type="button" class="del">${del}</button>` : ''}<span></span><button type="button" class="cancel">취소</button><button class="pri">${ok}</button></div></form>`;
  const f = $('form', d), err = t => $('.err', d).textContent = t;
  let typed = false;
  f.oninput = e => { typed = true; if (e.target.type === 'file') $('.pick span', f).textContent = e.target.files[0]?.name || '고른 파일 없음'; };
  // 쓰던 글이 있으면 Esc나 뒤로 가기로 닫히지 않습니다. 날짜 칸에서는 Esc가 두 번 전해지므로 키를 누를 때 바로 막습니다.
  const stay = e => { if (typed) { e.preventDefault(); err('저장하지 않은 내용이 있습니다. 저장이나 취소를 눌러 주세요.'); } };
  d.oncancel = stay;
  f.onkeydown = e => { if (e.key === 'Escape') stay(e); };
  $('.cancel', d).onclick = () => d.close();
  if (onDelete) $('.del', d).onclick = () => { d.close(); onDelete(); };
  f.onsubmit = async e => {
    e.preventDefault();
    const out = {}, b = $('.pri', f);
    if (b.disabled) return;
    for (const [n, label, type, o = {}] of fields) {
      out[n] = type === 'days' ? $$(`[name=${n}]:checked`, f).map(x => +x.value) : type === 'file' ? f.elements[n].files[0] : type === 'password' ? f.elements[n].value : f.elements[n].value.trim();
      const bad = o.req && !out[n] ? '비어 있습니다' : type === 'number' && !(+out[n] > 0) ? '0보다 큰 수여야 합니다' : '';
      if (bad) { err(`${label}: ${bad}.`); f.elements[n].focus(); return; }
      if (type === 'number') out[n] = +out[n];
    }
    let msg = onSave(out);
    if (msg instanceof Promise) {
      b.disabled = true; b.textContent = '처리하는 중'; err('');
      msg = await msg.catch(x => x.message);
      b.disabled = false; b.textContent = ok;
      if (!d.open || !f.isConnected) { if (msg) toast(msg); return; } // 기다리는 사이 창을 닫았거나 다른 창을 열었으면 실패만 알립니다.
    }
    if (msg) err(msg); else d.close();
  };
  if (!d.open) d.showModal();
}
function ask(title, body, yes, fn) {
  const d = $('#dlg');
  d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(body)}</p><div class="foot"><span></span><button class="cancel">취소</button><button type="button" class="del">${esc(yes)}</button></div></form>`;
  d.oncancel = null;
  $('.del', d).onclick = () => { d.close(); fn(); };
  if (!d.open) d.showModal();
}
// 목록 항목을 새로 만들거나 고칩니다. check: 저장 전 확인, many: 한 번에 여러 개 만들기, after: 새로 만든 다음 할 일
function edit(list, id, name, fields, defaults, { check, many, after } = {}) {
  const old = find(list, id);
  form(`${name} ${old ? '고치기' : '추가'}`, fields, old || defaults, o => {
    const cur = find(list, id), bad = old && !cur ? '이미 삭제된 기록입니다.' : check?.(o, cur);
    if (bad) return bad;
    if (cur) { Object.assign(cur, o); commit('저장했습니다.'); return; }
    const made = (many?.(o) || [o]).map(x => ({ ...defaults, ...x, id: newId() }));
    db[list].push(...made);
    commit(made.length > 1 ? `${made.length}개를 저장했습니다.` : '저장했습니다.');
    after?.(made[0]);
  }, { onDelete: old && (() => undoable(`${name} 기록을 삭제했습니다.`, () => db[list] = db[list].filter(x => x.id !== id))) });
}

// ── 복사와 파일 저장 ──
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('복사했습니다.'); } catch { toast('복사하지 못했습니다. 글을 길게 눌러 복사해 주세요.'); }
}
async function download(name, text, type) {
  if (preview) { toast('미리보기에서는 파일을 저장할 수 없습니다.'); return false; }
  const file = new File([text], name, { type });
  // 아이폰은 공유 창에서 '파일에 저장'을 고르는 방식이 확실합니다.
  if ('standalone' in navigator && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

// ── 여러 화면에서 쓰는 묶음 ──
const box = list => list.map(([t, v, s]) => `<div><span>${t}</span><b>${v}</b><small>${s}</small></div>`).join('');
const testBox = t => { const x = testStats(t); return box([['평균', r1(x.avg), `${t.max}점 만점`], ['최고', r1(x.hi), '점'], ['최저', r1(x.lo), '점'], ['응시', x.n, `${roster(t.classId, t.scores).length}명 중`]]); };
const stats = q => `<div class="stats">${box([
  ['일일 평균', r1(q.daily), '100점 기준'], ['주간 평균', r1(q.weekly), '100점 기준'],
  ['출석', q.attN ? `${q.att.출석 + q.att.지각}/${q.attN}` : '–', `지각 ${q.att.지각}, 결석 ${q.att.결석}`],
  ['과제 완료', q.hwN ? `${q.hw.완료}/${q.hwN}` : '–', `미흡 ${q.hw.미흡}, 미이행 ${q.hw.미이행}`]])}</div>`;
const chart = q => q.tests.length ? `<div class="chart">${q.tests.slice(-8).map(x => `<div><div class="plot"><i style="height:${Math.min(100, x.pct)}%"></i><u style="bottom:${Math.min(98, x.avgPct)}%"></u></div><b>${r1(x.pct)}</b><span>${shortDay(x.t.date)}<br>${esc(x.t.type)}</span></div>`).join('')}</div><p class="hint">100점 기준 점수이며, 가로선은 반 평균입니다.${q.tests.length > 8 ? ' 최근 8회만 그렸습니다.' : ''}</p>` : '<p class="none">입력된 테스트 점수가 없습니다.</p>';
function weakBars(list) {
  const w = weakTypes(list).slice(0, 5);
  return w.length ? `<ul class="weak">${w.map(([t, n]) => `<li><span>${esc(t)}</span>${bar(n / w[0][1] * 100, `${n}개`)}<b>${n}</b></li>`).join('')}</ul>` : '<p class="none">남은 오답이 없습니다.</p>';
}
const makeupRow = m => `<li><label class="check"><input type="checkbox" data-chg="makeup" data-id="${m.id}"${m.done ? ' checked' : ''}><div><b>${esc(studentName(m.studentId))}</b><span${!m.done && m.date < today() ? ' class="late"' : ''}>${facts([`${showDay(m.date)} ${m.time}`.trim(), m.reason, m.content])}</span></div></label>${btn('makeup-edit', '고치기', m.id)}</li>`;
const consultRow = c => `<li class="long"><div><b>${stuLink(c.studentId)}</b><span>${facts([showDay(c.date), c.channel])}</span><p>${multiline(c.content)}</p></div>${btn('consult-edit', '고치기', c.id)}</li>`;

// ── 화면 ──
const views = {
  home() {
    const T = today(), dow = parseDay(T).getDay(), lessons = db.classes.filter(c => c.days.includes(dow)).sort((a, b) => a.time.localeCompare(b.time));
    const next = db.makeups.filter(m => !m.done).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), care = needCare();
    // 지난 2주 안에 마감된 과제 가운데 검사 결과가 빈 것
    const unchecked = db.homework.filter(h => inRange(h.due, addDays(T, -14), T) && active(h.classId).some(s => s.joined <= h.due && !h.status[s.id])).length;
    const lastT = db.tests.filter(t => testStats(t).n).sort((a, b) => b.date.localeCompare(a.date))[0];
    const served = net.me?.role === 'teacher' && (!cloud.demo || db.sample); // 체험판의 가상 학생은 예시 기록과 함께 있을 때만 홈에 보여 줍니다.
    const sub = {
      students: `재원 ${active().length}명`, scores: lastT ? `최근 평균 ${r1(testStats(lastT).avg)}/${lastT.max}` : '테스트 없음',
      progress: `${db.units.filter(u => u.done).length}/${db.units.length} 단원 완료`, homework: `남은 오답 ${db.wrongs.filter(w => !w.done).length}개`, makeups: `예정 ${next.length}건`,
      consults: `이번 달 ${db.consults.filter(c => c.date.startsWith(T.slice(0, 7))).length}건`, reports: '개인별 PDF 성적표', materials: served ? `학생에게 올린 것 ${net.posts.length}개` : `자료 ${db.materials.length}개`,
    };
    const notes = [
      brokenCopy && ['저장된 기록을 읽지 못해 예시를 보여 주고 있습니다. 원래 기록은 지우지 않았습니다.', btn('broken', '원래 기록 내려받기')],
      served && waiting().length && [`앱 가입 신청이 ${waiting().length}건 있습니다.`, btn('go-app', '확인하기', '', 'pri')],
      preview && !db.sample && ['미리보기입니다. 실제 학생 정보는 넣지 마세요.', ''],
      inSafari && !preview && ["사파리 창에서만 쓰면 기록이 지워질 수 있습니다. 공유 버튼에서 '홈 화면에 추가'한 뒤, 홈 화면의 앱에서 입력을 시작하세요.", ''],
      db.sample && [`지금 보이는 학생과 점수는 모두 가상 예시입니다.${preview ? ' 실제 학생 정보는 넣지 마세요.' : ''}`, btn('start-fresh', '예시 지우고 시작')],
      db.sample && [cloud.demo ? '학생이 보는 화면도 체험할 수 있습니다.' : '학생이면 학생 화면으로 들어가 주세요.', btn('side', cloud.demo ? '학생 화면 보기' : '학생 화면으로', 'student')],
      !db.sample && db.students.length && !(db.lastBackup >= addDays(T, -7)) && [`${db.lastBackup ? '마지막 백업이 7일을 넘었습니다.' : '아직 백업한 적이 없습니다.'} 기록은 이 기기에만 있습니다.`, btn('backup', '지금 백업')],
    ].filter(Boolean);
    return `<section class="top"><div class="brand"><span class="logo">ƒ</span><div><h1>FUNCTION</h1><p>${esc(db.settings.academy || '수학 강사 통합 관리')}</p></div><a href="#setup" class="gear" aria-label="설정">${icon('setup')}</a></div>
      <h2>${showDay(T)} 수업</h2>${lessons.map(c => {
        const st = active(c.id), n = st.filter(s => db.attendance[T]?.[s.id]).length;
        return `<div class="lesson"><time>${esc(c.time || '시간 미정')}</time><div><b>${esc(c.name)}</b><span>${st.length}명, ${st.length && n === st.length ? '출결 입력 완료' : `출결 ${n}명 입력`}</span></div>${btn('go-att', '출결 입력', c.id)}</div>`;
      }).join('') || '<p class="none">오늘은 예정된 수업이 없습니다.</p>'}</section>
      ${notes.length ? `<div class="notes">${notes.map(([t, b]) => `<div><p>${esc(t)}</p>${b}</div>`).join('')}</div>` : ''}
      <div class="tiles">${MENU.slice(1, 9).map(([k, t]) => `<a href="#${k}">${icon(k)}<b>${t}</b><span>${esc(sub[k])}</span></a>`).join('')}</div>
      <div class="cols"><section><h2>챙겨 볼 학생</h2>${care.length ? `<ul class="list">${care.map(x => `<li><div><b>${stuLink(x.s.id)}</b><span>${x.why.join(', ')}</span></div></li>`).join('')}</ul>` : '<p class="none">특별히 표시할 학생이 없습니다.</p>'}
      ${unchecked ? `<p class="none">검사 결과가 비어 있는 과제가 ${unchecked}개 있습니다. <a href="#homework">과제 보기</a></p>` : ''}</section>
      <section><h2>다가오는 보강</h2>${next.length ? `<ul class="list">${next.slice(0, 4).map(makeupRow).join('')}</ul>` : '<p class="none">예정된 보강이 없습니다.</p>'}</section></div>`;
  },

  students() {
    const n = net.me?.role === 'teacher' ? waiting().length : 0, tabs = chips('stab', [['book', '출석부'], ['list', '학생 명단'], ['app', `앱 가입${n ? ` ${n}` : ''}`]], ui.stab, '보기');
    if (ui.stab === 'app') return appTab(tabs);
    if (!db.classes.length) return head('학생 관리') + tabs + needClass();
    const add = btn('student-edit', '학생 추가', '', 'pri');
    if (ui.stab === 'list') return head('학생 관리', btn('roster', '엑셀에서 붙여넣기') + add) + tabs + clsChips()
      + `<div class="filter"><input id="q" type="search" placeholder="이름이나 학교로 찾기" aria-label="학생 찾기" value="${esc(ui.q)}"><select id="status" aria-label="재원 상태">${opts(STATUS.map(x => [x, `${x} ${db.students.filter(s => s.status === x).length}명`]), ui.status)}</select></div><div id="found">${foundStudents()}</div>`;

    const day = shownDay = ui.day || today(), list = dayStudents(day, ui.cls), rec = db.attendance[day] || {}, count = k => list.filter(s => rec[s.id] === k).length, left = list.filter(s => !rec[s.id]).length;
    return head('학생 관리', add) + tabs + clsChips('이날 수업')
      + `<div class="filter day-nav">${btn('day', '이전 날', -1)}<input id="day" type="date" value="${day}" aria-label="날짜">${btn('day', '다음 날', 1)}</div>`
      + (list.length ? `<div class="sum"><p><b>${showDay(day)}</b> 출석 ${count('출석')}, 지각 ${count('지각')}, 결석 ${count('결석')}, 미입력 ${left}</p>${left ? btn('att-all', '미입력 모두 출석') : ''}</div>
        <ul class="list">${list.map(s => {
          const mk = rec[s.id] === '결석' && db.makeups.find(m => m.studentId === s.id && m.absent === day);
          return `<li><div><b>${stuLink(s.id)}</b><span>${esc(className(s.classId))}</span></div>${rec[s.id] === '결석' ? (mk ? btn('makeup-edit', mk.done ? '보강 완료' : `보강 ${shortDay(mk.date)}`, mk.id) : btn('makeup-for', '보강 잡기', s.id)) : ''}${seg('att', s.id, ATT, rec[s.id], `${s.name} 출결`)}</li>`;
        }).join('')}</ul>`
        : ui.cls ? empty('이 반에 재원생이 없습니다.', add) : empty(`${showDay(day)}은 수업이 있는 반이 없습니다. 보충 수업이면 위에서 반을 고르세요. 수업 요일은 설정에서 바꿉니다.`));
  },

  student() {
    const s = find('students', arg); if (!s) return head('학생을 찾을 수 없습니다', '', 'students');
    const q = summary(s.id), con = db.consults.filter(c => c.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date)), left = q.wrongs.filter(w => !w.done);
    return head(s.name, btn('student-edit', '고치기', s.id) + btn('report-for', '성적표', s.id, 'pri'), 'students')
      + `<p class="meta">${facts([className(s.classId), s.school, s.grade, s.status])}${s.phone ? `<br>학부모 <a href="tel:${esc(s.phone.replace(/[^\d+]/g, ''))}">${esc(s.phone)}</a>` : ''}</p>${s.memo ? `<p>${multiline(s.memo)}</p>` : ''}${stats(q)}
      <section><h2>테스트</h2>${chart(q)}</section>
      <div class="cols"><section><h2>남은 오답 ${left.length}개</h2>${weakBars(left)}${btn('wrong-for', '오답 추가', s.id)}</section>
      <section><h2>상담 기록</h2>${con.length ? `<ul class="list">${con.map(consultRow).join('')}</ul>` : '<p class="none">상담 기록이 없습니다.</p>'}${btn('consult-for', '상담 추가', s.id)}</section></div>`;
  },

  scores() {
    if (!db.classes.length) return head('성적 관리') + needClass();
    const list = shownTests().reverse();
    return head('성적 관리', btn('csv', '엑셀용 저장') + btn('test-edit', '테스트 추가', '', 'pri')) + clsChips() + chips('type', [['', '전체'], ['일일', '일일 테스트'], ['주간', '주간 테스트']], ui.type, '테스트 종류')
      + (list.length ? `<ul class="list">${list.map(t => `<li><a class="row" href="#test-${t.id}"><div><b>${esc(t.title)}</b><span>${facts([t.type, className(t.classId), showDay(t.date)])}</span></div><div class="num"><b>${r1(testStats(t).avg)}</b><span>${t.max}점 만점 평균</span></div></a></li>`).join('')}</ul>` : empty('아직 테스트가 없습니다.'));
  },

  test() {
    const t = find('tests', arg); if (!t) return head('테스트를 찾을 수 없습니다', '', 'scores');
    const list = roster(t.classId, t.scores);
    return head(t.title, btn('test-edit', '정보 고치기', t.id), 'scores')
      + `<p class="meta">${facts([`${t.type} 테스트`, className(t.classId), showDay(t.date), `${t.max}점 만점`])}</p><div class="stats" id="tstats">${testBox(t)}</div>`
      + (list.length ? `<p class="hint">안 본 학생은 비워 두세요. PC에서는 Enter를 누르면 다음 학생으로 넘어갑니다. 엑셀에서 이름 열과 점수 열을 함께 복사해 아무 칸에나 붙여넣으면 이름을 찾아 넣습니다.</p>
      <ul class="list scores">${list.map(s => `<li><label for="sc-${s.id}"><b>${esc(s.name)}</b></label>${bar((t.scores[s.id] ?? 0) / t.max * 100, `${s.name} 점수 막대`)}<input id="sc-${s.id}" data-sid="${s.id}" data-name="${esc(s.name)}" inputmode="decimal" autocomplete="off" value="${esc(t.scores[s.id])}"></li>`).join('')}</ul>` : empty('이 반에 재원생이 없습니다.'));
  },

  progress() {
    const T = today(), tabs = chips('ptab', [['unit', '단원'], ['who', '학생별 진도']], ui.ptab, '보기');
    if (ui.ptab === 'who') return pupilTab(tabs);
    if (!db.classes.length) return head('진도 관리') + tabs + needClass();
    if (!ui.cls) return head('진도 관리') + tabs + clsChips() + `<ul class="list">${db.classes.map(c => {
      const u = db.units.filter(x => x.classId === c.id), n = u.filter(x => x.done).length, next = u.find(x => !x.done);
      return `<li><button type="button" class="row" data-act="cls" data-id="${c.id}"><div><b>${esc(c.name)}</b><span>${next ? `다음: ${esc(next.title)}` : u.length ? '모든 단원 완료' : '단원 없음'}</span></div>${bar(n / u.length * 100, '진도')}<div class="num"><b>${n}/${u.length}</b></div></button></li>`;
    }).join('')}</ul>`;
    const u = db.units.filter(x => x.classId === ui.cls), n = u.filter(x => x.done).length;
    return head('진도 관리', btn('units-add', '단원 추가', '', 'pri')) + tabs + clsChips() + stuckNote()
      + (u.length ? `<div class="sum"><p>${u.length}개 단원 중 ${n}개 완료</p>${bar(n / u.length * 100, '진도')}</div><ul class="list">${u.map((x, i) => {
        const late = !x.done && x.plan && x.plan < T;
        return `<li><label class="check"><input type="checkbox" data-chg="unit" data-id="${x.id}"${x.done ? ' checked' : ''}><div><b>${esc(x.title)}</b><span${late ? ' class="late"' : ''}>${x.done ? `${showDay(x.doneDate)} 완료` : x.plan ? `${showDay(x.plan)} 예정${late ? ', 지남' : ''}` : '예정일 없음'}${missionCount(x)}</span></div></label>${i ? btn('unit-up', '위로', x.id) : ''}${btn('unit-edit', '고치기', x.id)}</li>`;
      }).join('')}</ul>` : empty('이 반의 단원이 없습니다. 여러 단원을 한 번에 넣을 수 있습니다.'));
  },

  homework() {
    if (!db.classes.length) return head('과제 관리') + needClass();
    const tabs = chips('htab', [['hw', '과제'], ['wrong', '오답']], ui.htab, '보기');
    if (ui.htab === 'wrong') {
      const all = db.wrongs.filter(w => inCls(w.studentId)), list = all.filter(w => ui.wrongAll || !w.done).sort((a, b) => b.date.localeCompare(a.date));
      return head('과제 관리', btn('wrong-edit', '오답 추가', '', 'pri')) + tabs + clsChips()
        + `<section><h2>많이 틀린 유형</h2>${weakBars(all.filter(w => !w.done))}</section><label class="check solo"><input type="checkbox" data-chg="wrongAll"${ui.wrongAll ? ' checked' : ''}><span>해결한 오답도 보기</span></label>`
        + (list.length ? `<ul class="list">${list.map(w => `<li><label class="check"><input type="checkbox" data-chg="wrong" data-id="${w.id}"${w.done ? ' checked' : ''}><div><b>${esc(studentName(w.studentId))}: ${esc(w.type || '유형 미입력')}</b><span>${facts([w.source, w.no && `${w.no}번`, showDay(w.date)])}</span></div></label>${btn('wrong-edit', '고치기', w.id)}</li>`).join('')}</ul>` : empty('남은 오답이 없습니다.'));
    }
    const list = db.homework.filter(h => !ui.cls || h.classId === ui.cls).sort((a, b) => b.due.localeCompare(a.due));
    return head('과제 관리', btn('hw-edit', '과제 추가', '', 'pri')) + tabs + clsChips()
      + (list.length ? `<ul class="list">${list.map(h => {
        const r = roster(h.classId, h.status), n = k => r.filter(s => h.status[s.id] === k).length, blank = r.filter(s => !h.status[s.id]).length;
        return `<li><a class="row" href="#hw-${h.id}"><div><b>${esc(h.title)}</b><span>${facts([className(h.classId), `${showDay(h.due)}까지`])}</span></div><div class="num"><b>${n('완료')}/${r.length}</b><span${n('미이행') ? ' class="late"' : ''}>${n('미이행') ? `미이행 ${n('미이행')}명` : blank === r.length ? '검사 전' : '완료'}</span></div></a></li>`;
      }).join('')}</ul>` : empty('아직 과제가 없습니다.'));
  },

  hw() {
    const h = find('homework', arg); if (!h) return head('과제를 찾을 수 없습니다', '', 'homework');
    const list = roster(h.classId, h.status);
    return head(h.title, btn('hw-edit', '정보 고치기', h.id), 'homework') + `<div class="sum"><p>${facts([className(h.classId), `${showDay(h.due)}까지`])}</p>${list.some(s => !h.status[s.id]) ? btn('hw-all', '미입력 모두 완료', h.id) : ''}</div>`
      + (list.length ? `<ul class="list">${list.map(s => `<li><div><b>${stuLink(s.id)}</b></div>${seg('hw-set', s.id, HW, h.status[s.id], `${s.name} 과제`)}</li>`).join('')}</ul>` : empty('이 반에 재원생이 없습니다.'));
  },

  makeups() {
    const list = db.makeups.filter(m => inCls(m.studentId)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), wait = list.filter(m => !m.done), done = list.filter(m => m.done).reverse();
    return head('보강 관리', btn('makeup-edit', '보강 추가', '', 'pri')) + clsChips()
      + `<section><h2>예정 ${wait.length}건</h2>${wait.length ? `<ul class="list">${wait.map(makeupRow).join('')}</ul>` : '<p class="none">예정된 보강이 없습니다.</p>'}</section>`
      + (done.length ? `<section><h2>완료 ${done.length}건</h2><ul class="list">${done.map(makeupRow).join('')}</ul></section>` : '');
  },

  consults() {
    const list = db.consults.filter(c => inCls(c.studentId)).sort((a, b) => b.date.localeCompare(a.date));
    return head('학부모 상담', btn('draft', '리뷰 초안 만들기') + btn('consult-edit', '상담 추가', '', 'pri')) + clsChips()
      + (list.length ? `<ul class="list">${list.map(consultRow).join('')}</ul>` : empty('상담 기록이 없습니다.'));
  },

  reports() {
    const r = ui.rep, first = active()[0] || [...db.students].sort(byName)[0];
    if (!first) return head('자동 보고서') + empty('학생을 먼저 추가해 주세요.', '<a class="btn pri" href="#students">학생 관리로 가기</a>');
    // 처음 기간은 이번 달, 매월 7일까지는 지난달
    if (!r.a) [r.a, r.b] = monthRange(new Date().getDate() > 7 ? 0 : -1);
    if (!find('classes', r.cls)) r.cls = '';
    if (!r.cls && !find('students', r.sid)) r.sid = first.id;
    const list = r.cls ? active(r.cls) : [find('students', r.sid)], month = [-1, 0].find(n => String(monthRange(n)) === String([r.a, r.b]));
    return `<div class="tools">${head('자동 보고서', btn('print', '인쇄 · PDF 저장', '', 'pri'))}
      <select id="rep-who" aria-label="대상">${opts([...db.classes.map(c => ['c:' + c.id, `${c.name} 전체`]), ...stuOpts(r.sid).slice(1).map(([id, t]) => ['s:' + id, t])], r.cls ? 'c:' + r.cls : 's:' + r.sid)}</select>
      ${chips('month', [['-1', '지난달'], ['0', '이번 달']], String(month), '기간')}<div class="dates"><input id="rep-a" type="date" value="${r.a}" aria-label="시작일"><span>–</span><input id="rep-b" type="date" value="${r.b}" aria-label="종료일"></div>
      <p class="hint">선생님 의견은 눌러서 바로 고칠 수 있습니다. PDF는 인쇄 창에서 'PDF로 저장'을 고르세요.</p></div>
      ${r.a > r.b ? empty('시작일이 종료일보다 늦습니다.') : list.map(s => paper(s, r.a, r.b)).join('') || empty('이 반에 재원생이 없습니다.')}`;
  },

  materials() {
    const tabs = chips('mtab', [['post', '학생에게 올린 것'], ['own', '나만 보는 자료']], ui.mtab, '보기');
    if (ui.mtab === 'post') return postTab(tabs);
    const list = db.materials.filter(m => !ui.cls || !m.classId || m.classId === ui.cls);
    return head('수업 자료', btn('material-edit', '자료 추가', '', 'pri')) + tabs + clsChips()
      + (list.length ? `<ul class="list">${list.map(m => `<li><div><b>${esc(m.title)}</b><span>${facts([m.kind, m.classId ? className(m.classId) : '모든 반', m.memo])}</span></div>${/^https?:\/\//i.test(m.link) ? `<a class="btn" href="${esc(m.link)}" target="_blank" rel="noopener noreferrer">열기</a>` : ''}${btn('material-edit', '고치기', m.id)}</li>`).join('')}</ul>` : empty('자료가 없습니다. 구글 드라이브 같은 곳의 링크를 모아 둘 수 있습니다.'));
  },

  setup() {
    return head('설정') + `<section><h2>학원 정보</h2><p>${facts([db.settings.academy, db.settings.teacher && `${db.settings.teacher} 선생님`]) || '아직 입력하지 않았습니다.'}</p><p class="hint">성적표에 들어갑니다.</p>${btn('info', '고치기')}</section>
      <section><h2>반</h2>${db.classes.length ? `<ul class="list">${db.classes.map(c => `<li><div><b>${esc(c.name)}</b><span>${facts([c.days.map(d => DAYS[d]).join('·'), c.time, `재원 ${active(c.id).length}명`])}</span></div>${btn('class-edit', '고치기', c.id)}</li>`).join('')}</ul>` : ''}${btn('class-edit', '반 추가', '', 'pri')}</section>
      ${shareSetup()}
      <section><h2>백업</h2><p>학생, 출결, 성적 같은 기록은 이 기기에만 저장됩니다. 브라우저 기록을 지우거나 기기를 바꾸면 사라지므로 일주일에 한 번은 백업해 주세요. 다른 기기에서 백업 파일을 불러오면 그 기기로 옮겨집니다.</p><p>마지막 백업: ${showDay(db.lastBackup) || '없음'}</p>
      <div class="acts">${btn('backup', '백업 파일 저장', '', 'pri')}<label class="btn">백업 불러오기<input id="restore" type="file" accept=".json,application/json"></label></div>
      <p class="hint">백업 파일에는 학생 이름과 연락처가 들어 있습니다. 남에게 보내거나 공개된 곳에 올리지 마세요.</p></section>
      <section><h2>처음부터</h2><p>학생과 기록을 모두 지웁니다.</p>${btn('start-fresh', '모두 지우고 새로 시작', '', 'del')}</section>`;
  },
};

function foundStudents() {
  const list = db.students.filter(s => s.status === ui.status && (!ui.cls || s.classId === ui.cls) && `${s.name} ${s.school}`.includes(ui.q)).sort(byName);
  return list.length ? `<ul class="list">${list.map(s => `<li><div><b>${stuLink(s.id)}</b><span>${facts([className(s.classId), s.school, s.grade])}</span></div>${btn('student-edit', '고치기', s.id)}</li>`).join('')}</ul>` : empty('조건에 맞는 학생이 없습니다.');
}
const shownTests = () => db.tests.filter(t => (!ui.cls || t.classId === ui.cls) && (!ui.type || t.type === ui.type)).sort((a, b) => a.date.localeCompare(b.date));

// 성적표 한 장
function paper(s, a, b) {
  const q = summary(s.id, a, b), key = `${s.id}|${a}|${b}`, own = db.comments[key], w = weakTypes(q.wrongs.filter(x => !x.done)).slice(0, 4);
  return `<article class="paper"><div class="phead"><div><h2>${esc(s.name)} 학습 보고서</h2><p>${facts([className(s.classId), s.school, s.grade])}</p></div><p>${esc(db.settings.academy)}<br>${showDay(a)} – ${showDay(b)}</p></div>${stats(q)}
    <h3>테스트 결과</h3>${chart(q)}${q.tests.length ? `<table><thead><tr><th>날짜</th><th>테스트</th><th>점수</th><th>반 평균</th></tr></thead><tbody>${q.tests.map(x => `<tr><td>${shortDay(x.t.date)}</td><td>${esc(x.t.title)} (${esc(x.t.type)})</td><td><b>${esc(x.score)}</b>/${x.t.max}</td><td>${r1(testStats(x.t).avg)}</td></tr>`).join('')}</tbody></table>` : ''}
    <div class="two"><div><h3>학습한 단원</h3><p>${facts(q.units.map(u => u.title)) || '기록 없음'}</p></div><div><h3>보완할 유형</h3><p>${facts(w.map(([t, n]) => `${t} ${n}개`)) || '남은 오답 없음'}</p></div></div>
    <div class="own"><h3>선생님 의견</h3>${own == null ? '' : btn('redraft', '초안으로 되돌리기', key)}</div><div class="com" contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="${esc(s.name)} 선생님 의견" data-key="${esc(key)}">${esc(own ?? draftLines(s.id, a, b).join('\n'))}</div>${db.settings.teacher ? `<p class="sign">담당 ${esc(db.settings.teacher)}</p>` : ''}</article>`;
}

// ── 입력 창을 여는 함수 ──
const known = (list, k) => [...new Set(db[list].map(x => x[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
const stuField = (list, id) => ['studentId', '학생', 'select', { req: 1, list: stuOpts(id && find(list, id)?.studentId) }];
const clsField = (all = false) => ['classId', '반', 'select', { list: [...(all ? [['', '모든 반']] : []), ...clsList()] }];
const dateField = ['date', '날짜', 'date', { req: 1 }];
const consultFields = id => [stuField('consults', id), dateField, ['channel', '방법', 'select', { list: same(['전화', '문자', '카카오톡', '대면']) }], ['content', '내용', 'area', { req: 1, rows: 8 }]];
const editConsult = (id, d) => edit('consults', id, '상담', consultFields(id), { studentId: '', date: today(), channel: '전화', content: '', ...d });
const editMakeup = (id, d) => edit('makeups', id, '보강', [stuField('makeups', id), dateField, ['time', '시간', 'time'], ['reason', '사유', 'text', { ph: '예: 결석 보강' }], ['content', '보강 내용', 'text']], { studentId: '', date: today(), time: '', reason: '', content: '', absent: '', done: false, ...d });
const editWrong = (id, d) => edit('wrongs', id, '오답', [stuField('wrongs', id), ['type', '유형', 'text', { ph: '예: 근과 계수의 관계', hints: known('wrongs', 'type') }], ['source', '교재나 시험', 'text', { hints: known('wrongs', 'source') }], ['no', id ? '문제 번호' : '문제 번호 (여러 개면 쉼표로)', 'text'], dateField], { studentId: '', type: '', source: '', no: '', date: today(), done: false, ...d },
  { many: o => { const nos = o.no.split(/[,\s]+/).filter(Boolean); return nos.length ? nos.map(no => ({ ...o, no })) : [o]; } });

// ── 단추 동작. data-act 이름으로 찾습니다 ──
const acts = {
  cls: id => { ui.cls = id; render(); }, stab: id => { ui.stab = id; render(); }, htab: id => { ui.htab = id; render(); }, type: id => { ui.type = id; render(); },
  month: n => { [ui.rep.a, ui.rep.b] = monthRange(+n); render(); },

  // 출결과 과제: 같은 단추를 다시 누르면 지웁니다.
  'go-att': id => { Object.assign(ui, { cls: id, day: '', stab: 'book' }); location.hash = 'students'; },
  day: n => { ui.day = addDays(shownDay, +n); render(); },
  att: (id, v) => { const r = db.attendance[shownDay] ||= {}; if (r[id] === v) delete r[id]; else r[id] = v; commit(); },
  'att-all': () => { const day = shownDay, list = dayStudents(day, ui.cls); undoable('미입력 학생을 모두 출석으로 표시했습니다.', () => { const r = db.attendance[day] ||= {}; list.forEach(s => r[s.id] ||= '출석'); }); },
  'hw-set': (id, v) => { const r = find('homework', arg).status; if (r[id] === v) delete r[id]; else r[id] = v; commit(); },
  'hw-all': id => undoable('미입력 학생을 모두 완료로 표시했습니다.', () => { const h = find('homework', id); roster(h.classId, h.status).forEach(s => h.status[s.id] ||= '완료'); }),

  // 반과 학생
  'class-edit': id => {
    const old = find('classes', id);
    form(old ? '반 고치기' : '반 추가', [['name', '반 이름', 'text', { req: 1, ph: '예: 고1 공통수학' }], ['days', '수업 요일', 'days'], ['time', '시작 시간', 'time']], old || {}, o => {
      const cur = find('classes', id);
      if (cur) Object.assign(cur, o); else db.classes.push({ ...o, id: newId() });
      commit('저장했습니다.');
    }, { onDelete: old && (() => {
      if (db.students.some(s => s.classId === id)) return toast('학생이 있는 반은 삭제할 수 없습니다. 학생을 먼저 다른 반으로 옮겨 주세요.');
      ask(`${old.name} 반을 삭제할까요?`, '이 반의 테스트, 진도, 과제 기록도 함께 삭제됩니다.', '반 삭제', () => undoable('반을 삭제했습니다.', () => {
        db.classes = db.classes.filter(c => c.id !== id);
        for (const k of ['tests', 'units', 'homework']) db[k] = db[k].filter(x => x.classId !== id);
        db.materials.forEach(m => { if (m.classId === id) m.classId = ''; });
      }));
    }) });
  },
  'student-edit': id => {
    if (!db.classes.length) return acts['class-edit']('');
    const old = find('students', id);
    form(old ? '학생 정보 고치기' : '학생 추가', [['name', '이름', 'text', { req: 1 }], clsField(), ['school', '학교', 'text', { hints: known('students', 'school') }], ['grade', '학년', 'text', { ph: '예: 고1', hints: known('students', 'grade') }], ['phone', '학부모 연락처', 'tel'], ['status', '상태', 'select', { list: same(STATUS) }], ['memo', '메모', 'area', { rows: 3 }]], old || { classId: firstCls(), status: '재원' }, o => {
      const cur = find('students', id);
      if (cur) Object.assign(cur, o); else db.students.push({ ...o, id: newId(), joined: today() });
      commit('저장했습니다.');
    }, { onDelete: old && (() => ask(`${old.name} 학생을 삭제할까요?`, "출결, 점수, 과제, 상담 기록이 모두 함께 삭제됩니다. 그만둔 학생은 상태를 '퇴원'으로 바꾸면 기록이 남습니다.", '학생 삭제', () => undoable(`${old.name} 학생을 삭제했습니다.`, () => {
      db.students = db.students.filter(s => s.id !== id);
      for (const k of ['wrongs', 'makeups', 'consults']) db[k] = db[k].filter(x => x.studentId !== id);
      db.tests.forEach(t => delete t.scores[id]);
      db.homework.forEach(h => delete h.status[id]);
      Object.values(db.attendance).forEach(r => delete r[id]);
      Object.keys(db.comments).forEach(k => { if (k.startsWith(id + '|')) delete db.comments[k]; });
    }))) });
  },
  roster: () => form('엑셀에서 학생 붙여넣기', [clsField(), ['text', '이름, 학교, 학년, 학부모 연락처 순서의 열을 복사해 붙여넣으세요', 'area', { req: 1, rows: 8, ph: '홍길동\t한빛고\t고1\t010-0000-0000' }]], { classId: firstCls() }, o => {
    const rows = o.text.split(/\r?\n/).map(l => l.split(/\t|,/).map(x => x.trim())).filter(r => r[0] && r[0] !== '이름');
    if (!rows.length) return '학생 이름을 찾지 못했습니다.';
    let skip = 0;
    for (const [name, school = '', grade = '', phone = ''] of rows) {
      if (db.students.some(s => s.name === name && s.classId === o.classId && s.school === school)) { skip++; continue; }
      db.students.push({ id: newId(), name, school, grade, phone, classId: o.classId, status: '재원', joined: today(), memo: '' });
    }
    commit(`${rows.length - skip}명을 추가했습니다.${skip ? ` 이미 있는 ${skip}명은 건너뛰었습니다.` : ''}`);
  }, { ok: '추가' }),

  // 성적
  'test-edit': id => edit('tests', id, '테스트', [['title', '범위나 이름', 'text', { req: 1, ph: '예: 인수분해' }], ['type', '종류', 'select', { list: [['일일', '일일 테스트'], ['주간', '주간 테스트']] }], clsField(), dateField, ['max', '만점', 'number', { req: 1 }]], { type: ui.type || '일일', classId: firstCls(), date: today(), max: 100, scores: {} }, {
    check: (o, cur) => cur && Object.values(cur.scores).some(n => n > o.max) ? '이미 입력한 점수보다 만점이 작습니다.' : '',
    after: t => location.hash = 'test-' + t.id,
  }),
  csv: () => {
    // =, +, -, @로 시작하는 글자는 엑셀이 수식으로 실행하지 않게 막습니다.
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const rows = [['날짜', '반', '종류', '테스트', '학생', '점수', '만점']];
    shownTests().forEach(t => roster(t.classId, t.scores).forEach(s => rows.push([t.date, className(t.classId), t.type, t.title, s.name, t.scores[s.id], t.max])));
    download(`성적_${today()}.csv`, '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv');
  },

  // 진도
  'units-add': () => form('단원 추가', [['text', '한 줄에 단원 하나씩 적어 주세요', 'area', { req: 1, rows: 8 }], ...(isShared(ui.cls) ? [taskField('학생 미션 (단원마다 똑같이)', TASKS())] : [])], {}, o => {
    lines(o.text).forEach(title => db.units.push({ id: newId(), classId: ui.cls, title, done: false, doneDate: '', plan: '', tasks: o.todo == null ? TASKS() : keepTasks(TASKS(), o.todo) }));
    commit('단원을 추가했습니다.');
  }, { ok: '추가' }),
  'unit-edit': id => {
    const u = find('units', id);
    edit('units', id, '단원', [['title', '단원', 'text', { req: 1 }], ['plan', '예정일', 'date'], ...(u.done ? [['doneDate', '완료일', 'date']] : []),
      ...(isShared(u.classId) ? [taskField('학생 미션', u.tasks), ['same', '이 미션을 넣을 단원', 'select', { list: [['', '이 단원만'], ['1', '이 단원과 아직 안 나간 단원 모두']] }]] : [])], {}, {
      check: (o, cur) => { const { todo, same } = o; delete o.todo; delete o.same; if (todo != null) db.units.forEach(x => { if (x === cur || (same && !x.done && x.classId === cur.classId)) x.tasks = keepTasks(x.tasks, todo); }); },
    });
  },
  'unit-up': id => {
    const i = db.units.findIndex(u => u.id === id), j = db.units.findLastIndex((u, k) => k < i && u.classId === db.units[i].classId);
    if (j >= 0) { [db.units[i], db.units[j]] = [db.units[j], db.units[i]]; commit(); }
  },

  // 과제, 오답, 보강, 상담
  'hw-edit': id => edit('homework', id, '과제', [['title', '과제', 'text', { req: 1, ph: '예: 42~45쪽' }], clsField(), ['due', '마감일', 'date', { req: 1 }]], { classId: firstCls(), due: addDays(today(), 2), status: {} }),
  'wrong-edit': id => editWrong(id), 'wrong-for': id => editWrong('', { studentId: id }),
  'makeup-edit': id => editMakeup(id), 'makeup-for': id => editMakeup('', { studentId: id, reason: `${showDay(shownDay)} 결석 보강`, absent: shownDay }),
  'consult-edit': id => editConsult(id), 'consult-for': id => editConsult('', { studentId: id }),
  draft: () => form('리뷰 초안 만들기', [stuField(), ['a', '시작일', 'date', { req: 1 }], ['b', '종료일', 'date', { req: 1 }]], { a: addDays(today(), -30), b: today() }, o => {
    if (o.a > o.b) return '시작일이 종료일보다 늦습니다.';
    setTimeout(() => { // 지금 창이 닫힌 다음 초안 창을 엽니다.
      form('리뷰 초안', consultFields(), { studentId: o.studentId, date: today(), channel: '카카오톡', content: draftReview(o.studentId, o.a, o.b) }, x => { db.consults.push({ ...x, id: newId() }); commit('상담 기록으로 저장했습니다.'); },
        { extra: '<button type="button" id="cp">글 복사</button>', ok: '상담 기록으로 저장' });
      $('#cp').onclick = () => copy($('#f-content').value);
    });
  }, { extra: '<p class="hint">입력한 출결, 성적, 과제, 오답 기록으로 문장을 만듭니다. 보내기 전에 꼭 읽고 고쳐 주세요.</p>', ok: '초안 만들기' }),

  // 보고서와 자료
  'report-for': id => { Object.assign(ui.rep, { sid: id, cls: '' }); location.hash = 'reports'; },
  redraft: key => undoable('의견을 초안으로 되돌렸습니다.', () => delete db.comments[key]),
  print: () => {
    if (preview) return toast('미리보기에서는 인쇄할 수 없습니다.');
    const r = ui.rep, old = document.title;
    document.title = `${r.cls ? className(r.cls) : studentName(r.sid)} 학습 보고서 ${r.a} ${r.b}`; // PDF 파일 이름이 됩니다.
    addEventListener('afterprint', () => document.title = old, { once: true });
    window.print();
  },
  'material-edit': id => edit('materials', id, '자료', [['title', '이름', 'text', { req: 1 }], ['kind', '종류', 'select', { list: same(['교재', '시험지', '프린트', '영상']) }], clsField(true), ['link', '링크', 'url', { ph: 'https://' }], ['memo', '메모', 'text']], { kind: '프린트', classId: ui.cls, link: '', memo: '' },
    { check: o => o.link && !/^https?:\/\//i.test(o.link) ? '링크는 https://로 시작해야 합니다.' : '' }),

  // 설정
  info: () => form('학원 정보', [['academy', '학원 이름', 'text'], ['teacher', '선생님 이름', 'text']], db.settings, o => { Object.assign(db.settings, o); commit('저장했습니다.'); }),
  backup: async () => {
    if (!await download(`FUNCTION_백업_${today()}.json`, JSON.stringify({ ...db, lastBackup: today() }), 'application/json')) return;
    db.lastBackup = today(); commit('백업 파일을 저장했습니다.');
  },
  broken: () => download(`FUNCTION_읽지못한기록_${today()}.json`, brokenCopy, 'application/json'),
  'start-fresh': () => ask('모두 지울까요?', db.sample ? '예시 학생과 기록을 모두 지우고 빈 상태로 시작합니다. 그동안 직접 추가한 내용도 함께 지워집니다.' : '학생과 기록이 모두 지워집니다. 먼저 백업해 두는 것이 안전합니다.', '모두 지우기', () => {
    undoable('모두 지웠습니다. 반부터 추가해 주세요.', () => db = emptyDb());
    location.hash = 'setup';
  }),
};

// ── 입력 받기 ──
const checks = {
  unit: (id, on) => Object.assign(find('units', id), { done: on, doneDate: on ? today() : '' }),
  wrong: (id, on) => find('wrongs', id).done = on,
  makeup: (id, on) => find('makeups', id).done = on,
  wrongAll: (_, on) => ui.wrongAll = on,
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act](b.dataset.id, b.dataset.v); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.chg) { checks[t.dataset.chg](t.dataset.id, t.checked); commit(); }
  if (t.id === 'day' && t.value) { ui.day = t.value; render(); }
  if (t.id === 'status') { ui.status = t.value; $('#found').innerHTML = foundStudents(); }
  if (t.id === 'rep-who') { const [k, id] = t.value.split(':'); Object.assign(ui.rep, k === 'c' ? { cls: id, sid: '' } : { sid: id, cls: '' }); render(); }
  if (t.id === 'rep-a' && t.value) { ui.rep.a = t.value; render(); }
  if (t.id === 'rep-b' && t.value) { ui.rep.b = t.value; render(); }
  if (t.id === 'restore' && t.files[0]) { restore(t.files[0]); t.value = ''; }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.sid) { if (setScore(t)) scoresChanged(); }
  else if (t.id === 'q') { ui.q = t.value.trim(); $('#found').innerHTML = foundStudents(); }
  else if (t.dataset.key) { db.comments[t.dataset.key] = t.innerText.trim(); put(); }
});
async function restore(file) {
  let x = null;
  try { x = normalize(JSON.parse(await file.text())); } catch {}
  if (!x) return toast('이 앱의 백업 파일이 아닙니다. 지금 기록은 그대로입니다.');
  ask('백업을 불러올까요?', `학생 ${x.students.length}명의 기록으로 바뀝니다. 지금 이 기기에 있는 기록은 사라집니다.`, '불러오기', () => undoable('백업을 불러왔습니다.', () => db = x));
}

// 점수 칸: 만점을 넘거나 숫자가 아니면 저장하지 않고 빨갛게 표시합니다.
function setScore(el) {
  const t = find('tests', arg), s = el.value.trim(), n = Number(s), ok = s === '' || (Number.isFinite(n) && n >= 0 && n <= t.max);
  el.setAttribute('aria-invalid', !ok);
  if (!ok) return false;
  if (s === '') delete t.scores[el.dataset.sid]; else t.scores[el.dataset.sid] = n;
  $('.bar i', el.closest('li')).style.width = (s === '' ? 0 : n / t.max * 100) + '%';
  return true;
}
function scoresChanged() { put(); $('#tstats').innerHTML = testBox(find('tests', arg)); }
// 되돌리기 단추가 떠 있을 때는 그 단추를 치우지 않습니다.
document.addEventListener('focusout', e => { if (e.target.dataset?.sid && e.target.getAttribute('aria-invalid') === 'true' && !$('#toast button')) toast(`0부터 ${find('tests', arg)?.max}까지의 숫자만 저장됩니다.`); });
document.addEventListener('keydown', e => {
  if (!e.target.dataset?.sid || e.isComposing || !['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const all = $$('[data-sid]'), n = all[all.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1)];
  if (n) { n.focus(); n.select(); } else if (e.key === 'Enter') e.target.blur();
});
// 엑셀 붙여넣기: 이름과 점수 두 열이면 이름으로 찾고, 점수 한 열이면 화면 순서대로 채웁니다.
document.addEventListener('paste', e => {
  if (!e.target.dataset?.sid) return;
  const rows = e.clipboardData.getData('text').replace(/(\r?\n)+$/, '').split(/\r?\n/).map(r => r.split('\t').map(x => x.trim()));
  const named = rows.some(r => r.length > 1);
  if (rows.length < 2 && !named) return;
  e.preventDefault();
  const before = JSON.stringify(db), all = $$('[data-sid]'), at = all.indexOf(e.target), lost = [], bad = [];
  let n = 0;
  const fill = (el, v) => { el.value = v; if (setScore(el)) n++; else bad.push(el.dataset.name); };
  if (named) for (const [name, ...rest] of rows) {
    if (!name || name === '이름') continue;
    const same = all.filter(el => el.dataset.name === name);
    if (same.length === 1) fill(same[0], rest.find(Boolean) || ''); else lost.push(name); // 이름이 없거나 같은 이름이 둘이면 넣지 않습니다.
  } else rows.forEach(([v], i) => { if (all[at + i]) fill(all[at + i], v); else lost.push(`${at + i + 1}번째 줄`); });
  scoresChanged();
  toast([`${n}명을 넣었습니다.`, lost.length && `맞는 학생을 찾지 못함: ${lost.join(', ')}.`, bad.length && `점수가 잘못됨: ${bad.join(', ')}.`].filter(Boolean).join(' '), before);
});

// ── 그리기와 이동 ──
// 메뉴: 선생님은 모든 화면, 승인된 학생은 세 가지, 로그인 전에는 없습니다.
let menuFor;
function drawMenu() {
  const who = side === 'teacher' ? 'teacher' : net.me?.approved ? 'student' : '';
  document.body.classList.toggle('stu', side !== 'teacher');
  document.body.classList.toggle('bare', !who);
  if (who === menuFor) return;
  menuFor = who;
  const list = who === 'teacher' ? MENU.map(([k, t]) => [k, t, k, PHONE[k]]) : who ? STUDENT_MENU.map(([k, t, i]) => [k, t, i, t]) : [];
  $('#nav').innerHTML = list.length ? `<a class="mark" href="#${list[0][0]}"><span class="logo">ƒ</span>FUNCTION</a>` + list.map(([k, t, i, s]) => `<a href="#${k}" class="${s ? '' : 'wide'}" data-nav="${k}">${icon(i)}<span class="l">${t}</span>${s ? `<span class="s">${s}</span>` : ''}</a>`).join('') : '';
}

function render() {
  if (ui.cls && !find('classes', ui.cls)) ui.cls = '';
  const main = $('#main'), on = side === 'teacher' ? DETAIL[route]?.[1] || route : { post: ui.back ? 'map' : 'lessons', stage: 'map' }[route] || route;
  // 다시 그린 뒤에도 누르던 단추에 초점이 남도록 기억합니다.
  const f = document.activeElement, spot = f && main.contains(f) && (f.id ? '#' + CSS.escape(f.id) : ['act', 'chg', 'id', 'v'].filter(k => f.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(f.dataset[k])}"]`).join(''));
  drawMenu();
  $$('[data-nav]').forEach(a => a.dataset.nav === on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  main.innerHTML = demoBar() + '<p class="savewarn" role="alert">기록을 저장하지 못하고 있습니다. 창을 닫으면 지금 넣은 내용이 사라집니다. 비공개 창인지, 저장 공간이 남았는지 확인해 주세요.</p>' + views[route]();
  document.body.classList.toggle('nosave', saveError && side === 'teacher');
  $$('.chips', main).forEach(c => { const p = $('[aria-pressed=true]', c); if (p) c.scrollLeft = p.offsetLeft - c.offsetLeft - 40; });
  $$('.board', main).forEach(b => b.scrollLeft = parseFloat($('.me', b).style.left) / 100 * b.scrollWidth - b.clientWidth / 2);
  if (spot) $(spot, main)?.focus({ preventScroll: true });
  drawnOn = today();
}
function pick() {
  const m = location.hash.slice(1).match(/^([a-z]+)(?:-([a-z0-9-]+))?$/i), name = m?.[1];
  if (name === 'join' && side !== 'student') { setSide('student'); pull(); } // 선생님이 보낸 가입 주소로 들어온 학생
  const old = route, from = arg ? `${route}-${arg}` : route;
  route = side === 'teacher' ? (Object.hasOwn(views, name) && !STUDENT_ONLY.includes(name) ? name : 'home') : studentRoute(name);
  arg = m?.[2] || '';
  if (route === 'post' && old !== 'post') ui.back = ['map', 'stage'].includes(old) ? from : ''; // 진도 지도에서 연 글이면 '뒤로'가 지도로 갑니다.
}
function go() { pick(); render(); scrollTo(0, 0); }
addEventListener('hashchange', () => { go(); $('#main').focus({ preventScroll: true }); });
// 다른 창에서 고친 내용을 받아 와 서로 덮어쓰지 않게 합니다.
addEventListener('storage', e => { if (e.key === KEY && e.newValue && side === 'teacher') { load(); seeUnits(); render(); } });
// 켜 둔 채 날짜가 바뀌면 다시 열었을 때 오늘 화면으로 고칩니다.
document.addEventListener('visibilitychange', () => { if (!document.hidden && drawnOn !== today() && side === 'teacher') render(); });

Object.assign(views, shareViews, mapViews); Object.assign(acts, shareActs, mapActs);
load(); seeUnits(); go(); pull();
if (!preview) {
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
