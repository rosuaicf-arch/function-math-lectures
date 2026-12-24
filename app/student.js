// 학생이 쓰는 화면(가입, 영상, 자료)과, 선생님이 그것을 관리하는 화면(가입 승인, 올리기).
// 서버와 주고받는 일은 cloud.js가 하고, 화면 조각과 입력 창은 app.js의 것을 씁니다.

// 서버에서 받아 온 것. me가 undefined면 아직 모름, null이면 로그인하지 않음
const net = { me: undefined, classes: [], members: [], posts: [], err: '' };

// 이 기기를 누가 쓰는지: 'teacher', 'student', ''(아직 고르지 않음). 어떤 화면을 열지만 정합니다. 볼 수 있는 내용은 서버가 정합니다.
const SIDE = 'function-side';
let side = 'teacher';
try { side = localStorage.getItem(SIDE) || (cloud.demo || localStorage.getItem(KEY) ? 'teacher' : ''); } catch {}
function setSide(v) {
  side = v; joining = null;
  try { localStorage.setItem(SIDE, v); } catch {}
  Object.assign(net, { me: undefined, classes: [], members: [], posts: [], err: '' });
}
// 로그인 상태에 따라 열 수 있는 학생 화면. 첫 번째가 기본입니다.
function studentRoute(name) {
  if (!side) return 'start';
  const can = net.me === undefined ? ['loading'] : !net.me ? ['login', 'join'] : net.me.approved ? ['lessons', 'post', 'map', 'stage', 'my'] : ['wait', 'my'];
  return can.includes(name) ? name : can[0];
}

// 서버에서 새로 받아 와, 달라진 것이 있고 지금 화면에 보이는 내용이면 다시 그립니다.
let pullNo = 0, pulledAt = 0;
async function pull() {
  const n = ++pullNo, was = JSON.stringify(net);
  pulledAt = Date.now();
  let got;
  try {
    const me = await cloud.me();
    got = { me, classes: [], members: [], posts: [], err: '', ...(me?.approved ? await cloud.load() : {}) };
  } catch (e) { got = { ...net, err: e.message }; }
  if (n !== pullNo) return; // 그사이 새로 받기 시작했으면 늦게 온 답은 버립니다.
  Object.assign(net, got);
  if (side === 'student' && net.me?.role === 'teacher') return shareActs.side('teacher');
  if (!net.err) sendUnits();
  const typing = ['login', 'join'].includes(route) && !net.me; // 가입 정보를 적는 중이면 지우지 않습니다.
  const visible = side !== 'teacher' || ['home', 'materials', 'post', 'setup', 'progress', 'pupil'].includes(route) || (route === 'students' && ui.stab === 'app');
  if (JSON.stringify(net) !== was && visible && !typing) { pick(); render(); }
}
// 단추를 눌러 서버에 바로 보내는 일. 끝나기 전에 또 누르면 무시합니다.
let working = false;
async function remote(work, msg) {
  if (working) return false;
  working = true;
  try { await work(); await pull(); if (msg) toast(msg); return true; } catch (e) { toast(e.message); return false; } finally { working = false; }
}

// ── 개인정보 안내: 가입 화면에 보여 주고 보호자 동의서에도 그대로 인쇄합니다. 여기를 바꾸면 두 곳이 함께 바뀝니다 ──
const privacy = who => [
  ['받는 사람', who],
  ['받는 정보', '학생 이름, 아이디, 비밀번호, 반, 만 14세 이상인지 여부, 마친 미션과 그 날짜와 느낌, 접속 기록(접속한 때, IP 주소, 기기 종류)'],
  ['쓰는 목적', '우리 반 학생인지 확인하고, 수업 영상과 자료를 보여 주고, 공부한 진도를 확인하는 데 씁니다.'],
  ['보관 기간', '탈퇴하거나 수강이 끝날 때까지 보관하고, 그 뒤 바로 지웁니다.'],
  ['보관하는 곳', '해외 회사 Supabase가 운영하는 서울 서버입니다. 비밀번호는 알아볼 수 없게 바꾸어 저장하므로 선생님도 볼 수 없습니다.'],
  ['영상', '영상은 유튜브에서 재생됩니다. 유튜브가 자체 방침에 따라 시청 기록을 모을 수 있습니다.'],
  ['거부할 권리', '동의하지 않을 수 있습니다. 동의하지 않으면 앱에 가입할 수 없습니다.'],
];
const terms = list => `<dl class="terms">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;

// ── 조각 ──
const door = (title, body) => `<section class="door"><span class="logo">ƒ</span><h1>${esc(title)}</h1>${body}</section>`;
const field = (n, label, type, more = '', hint = '') => `<label for="p-${n}">${label}</label><input id="p-${n}" name="${n}" type="${type}" ${more}>${hint ? `<p class="hint">${hint}</p>` : ''}`;
const LOGIN = 'autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20"';
const peek = '<label class="tick"><input type="checkbox" data-peek>비밀번호 보기</label>';
const dayOf = p => ymd(new Date(p.created_at));
const size = n => !n ? '' : n >= 2 ** 20 ? `${r1(n / 2 ** 20)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`;
const ext = p => p.file_name.match(/\.(\w{1,5})$/)?.[1].toUpperCase() || '파일';
const netClass = id => net.classes.find(c => c.id === id)?.name || (id ? net.me?.class_name : '모든 반');
const unitName = p => (net.classes.find(c => c.id === p.class_id)?.units || net.me?.units || []).find(u => u.id === p.unit)?.title;
const postInfo = p => [p.video && '영상', p.path && `${ext(p)} ${size(p.file_size)}`.trim()].filter(Boolean).join(' + ');
const postRow = (p, more = '') => `<li><a class="row" href="#post-${p.id}"><i class="kind${p.video ? '' : ' doc'}">${icon(p.video ? 'play' : 'reports')}${net.me?.done?.[p.id] ? PEN : ''}</i><div><b>${esc(p.title)}</b><span>${facts([side === 'teacher' && netClass(p.class_id), unitName(p), showDay(dayOf(p)), postInfo(p), net.me?.done?.[p.id] && '마침'])}</span></div></a>${more || (p.path ? btn('get', '받기', p.id) : '')}</li>`;
// 연결이 끊겼지만 전에 받아 둔 목록이 있을 때
const netWarn = () => net.err ? `<p class="late">${esc(net.err)} 아래는 전에 받아 둔 내용입니다. ${btn('again', '다시 시도')}</p>` : '';
const demoBar = () => cloud.demo && side === 'student' ? `<div class="demo"><label for="who">체험판</label><select id="who" aria-label="누구의 화면을 볼지">${opts([...cloud.people(), ['', '로그인 전']], cloud.who())}</select>${btn('side', '선생님 화면으로', 'teacher')}</div>` : '';

function player(p) {
  const shut = text => `<div class="video">${icon('play')}<p>${text}</p></div>`;
  if (!p.video) return '';
  if (p.video === DEMO_VIDEO) return shut('체험용 영상 자리입니다.<br>선생님이 올린 유튜브 영상이 여기에서 재생됩니다.');
  if (!/^[\w-]{11}$/.test(p.video)) return '';
  if (preview) return shut(`미리보기에서는 재생되지 않습니다.<br><a href="https://youtu.be/${p.video}" target="_blank" rel="noopener">유튜브에서 보기</a>`);
  return `<iframe class="video" src="https://www.youtube-nocookie.com/embed/${p.video}?rel=0&amp;playsinline=1" title="${esc(p.title)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
}

let joining = null; // 가입 중인 반: { code, class_name, teacher_name }

const shareViews = {
  loading: () => net.err ? empty(esc(net.err), btn('again', '다시 시도', '', 'pri')) : '<p class="none">불러오는 중입니다.</p>',

  start: () => door('FUNCTION', `<p>누가 쓰는 기기인가요?</p>${btn('side', '학생', 'student', 'pri')}${btn('side', '선생님', 'teacher')}`),

  login: () => door('학생 로그인', `<form data-form="login" novalidate>${field('login', '아이디', 'text', LOGIN)}${field('password', '비밀번호', 'password', 'autocomplete="current-password"')}${peek}
      <p class="err" role="alert"></p><button class="pri">로그인</button></form>
      <a class="btn" href="#join">처음이면 가입하기</a>
      <p class="hint">${cloud.demo ? '체험판에서는 아이디 gaon77에 아무 비밀번호나 넣으면 들어갑니다.' : '비밀번호를 잊었으면 선생님께 새 비밀번호를 받으세요.'}</p>${cloud.demo ? '' : btn('side', '선생님이면 여기로', 'teacher', 'link')}`),

  join: () => joining ? door('가입 신청', `<p class="meta">${esc(joining.class_name)} 반, ${esc(joining.teacher_name)} 선생님 ${btn('join-back', '다른 반', '', 'link')}</p>
      <form data-form="join" novalidate>${field('name', '이름', 'text', 'autocomplete="name" maxlength="20"', '선생님이 알아볼 수 있게 출석부에 있는 이름을 적어 주세요.')}
      ${field('login', '아이디', 'text', LOGIN, '영어 소문자와 숫자로 4~20자')}${field('password', '비밀번호', 'password', 'autocomplete="new-password"', '8자 이상')}${peek}
      <fieldset class="age"><legend>나이</legend><label><input type="radio" name="age" value="14">만 14세 이상</label><label><input type="radio" name="age" value="13" id="u14">만 14세 미만</label></fieldset>
      <div class="u14"><p>만 14세 미만은 보호자의 동의가 필요합니다. 선생님께 동의서를 받아 보호자가 서명한 뒤 먼저 내 주세요. 선생님이 동의서를 확인해야 승인됩니다.</p><label class="tick"><input type="checkbox" name="paper">보호자 동의서를 냈습니다</label></div>
      <h2>개인정보 안내</h2>${terms(privacy(`${joining.teacher_name} 선생님`))}<label class="tick"><input type="checkbox" name="agree">안내를 읽었고 동의합니다</label>
      <p class="err" role="alert"></p><button class="pri">가입 신청</button></form>`)
    : door('가입하기', `<form data-form="code" novalidate>${field('code', '반 코드', 'text', `class="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" value="${esc(arg.toUpperCase())}"`, cloud.demo ? '체험판에서는 KTR4M8을 넣어 보세요.' : '선생님께 받은 6자리입니다.')}
      <p class="err" role="alert"></p><button class="pri">다음</button></form><a class="btn" href="#login">이미 가입했으면 로그인</a>`),

  wait: () => door('승인을 기다리고 있습니다', `<p>${esc(net.me.name)} 학생의 가입 신청을 보냈습니다. 선생님이 승인하면 ${esc(net.me.class_name)} 반의 영상과 자료가 보입니다.</p>${btn('check', '승인됐는지 확인', '', 'pri')}<a class="btn" href="#my">내 정보</a>`),

  lessons() {
    const list = net.posts.filter(p => ui.kind === 'video' ? p.video : ui.kind === 'file' ? p.path : true);
    return `<section class="top"><div class="brand"><span class="logo">ƒ</span><div><h1>FUNCTION</h1><p>${facts([net.me.class_name, net.me.name])}</p></div></div>${net.me.units.length ? `<a class="lvl" href="#map">${level(mine())}</a>` : ''}</section>`
      + netWarn() + chips('kind', [['', '전체'], ['video', '영상'], ['file', '자료']], ui.kind, '종류')
      + (list.length ? `<ul class="list posts">${list.map(p => postRow(p)).join('')}</ul>` : empty(net.posts.length ? '이 종류로 올라온 것이 없습니다.' : '아직 올라온 영상이나 자료가 없습니다.'));
  },

  post() {
    const p = net.posts.find(x => x.id === arg), back = side === 'student' ? ui.back || 'lessons' : 'materials';
    if (!p) return head(net.me === undefined ? '불러오는 중입니다' : '볼 수 없는 글입니다', '', back) + (net.me === undefined ? '' : empty('지워졌거나 다른 반에 올라온 글입니다.'));
    return head(p.title, side === 'teacher' ? btn('post-edit', '고치기', p.id) : '', back) + `<p class="meta">${facts([netClass(p.class_id), unitName(p), showDay(dayOf(p))])}</p>${player(p)}`
      + (p.memo ? `<p>${multiline(p.memo)}</p>` : '') + (p.path ? `<div class="file"><i class="kind doc">${icon('reports')}</i><div><b>${esc(p.file_name)}</b><span>${size(p.file_size)}</span></div>${btn('get', '받기', p.id)}</div>` : '') + questBox(p);
  },

  my: () => head('내 정보', '', net.me.approved ? '' : 'wait') + terms([['이름', net.me.name], ['아이디', net.me.login], ['반', net.me.class_name]])
    + `<div class="acts">${btn('pw', '비밀번호 바꾸기')}${btn('out', '로그아웃')}</div>
      <section><h2>회원 탈퇴</h2><p>탈퇴하면 이름과 아이디, 진도 기록이 서버에서 바로 지워지고, 영상과 자료를 더 볼 수 없습니다.</p>${btn('leave', '탈퇴하기', '', 'del')}</section>`,

  // 만 14세 미만 학생의 보호자에게 받는 종이 동의서
  consent() {
    const s = db.settings, line = '<span class="line"></span>';
    return `<div class="tools">${head('보호자 동의서', btn('print-consent', '인쇄 · PDF 저장', '', 'pri'), 'setup')}<p class="hint">만 14세 미만 학생이 가입하기 전에 보호자에게 받습니다. 학원과 선생님 이름은 설정에서 넣습니다. 법률 검토를 받은 문서가 아니므로 쓰기 전에 학원과 내용을 확인해 주세요.</p></div>
      <article class="paper consent"><div class="phead"><div><h2>개인정보 수집·이용 동의서</h2><p>만 14세 미만 학생의 보호자용</p></div><p>${esc(s.academy)}</p></div>
      <p>수업 영상과 자료를 볼 수 있는 FUNCTION 앱에 자녀가 가입하려면 보호자의 동의가 필요합니다. 아래 내용을 읽고 서명해 주세요.</p>
      ${terms(privacy([s.academy, s.teacher && `${s.teacher} 선생님`].filter(Boolean).join(' ') || ' ').map(([k, v]) => [k, k === '받는 정보' ? `${v}. 동의서에 적는 보호자 이름과 연락처는 동의를 확인하는 데만 씁니다.` : v]))}
      <p class="yes">위 내용을 읽었으며, 자녀의 개인정보 수집과 이용에 &nbsp; □ 동의합니다 &nbsp; □ 동의하지 않습니다</p>
      <div class="sign2">${['학생 이름', '보호자 이름', '학생과의 관계', '보호자 연락처', '날짜', '서명'].map(x => `<div><span>${x}</span>${line}</div>`).join('')}</div></article>`;
  },
};

// ── 선생님: 서버에 로그인했는지 확인하고, 아니면 그 안내를 돌려줍니다 ──
function gate() {
  if (net.me === undefined) return shareViews.loading();
  if (!net.me) return empty('학생용 서버에 로그인하면 가입 신청을 승인하고, 영상과 자료를 올리고, 학생마다 진도를 볼 수 있습니다.', `<div class="acts">${btn('net-in', '선생님 로그인', '', 'pri')}${btn('net-new', '처음 등록')}</div>`);
  if (net.me.role !== 'teacher') return empty('학생 계정으로 로그인되어 있습니다.', btn('out', '로그아웃'));
  return '';
}
const demoNote = () => cloud.demo ? `<div class="notes"><div><p>체험판입니다. 가상 학생이며, 서버를 연결하기 전에는 실제 학생이 가입할 수 없습니다.</p>${btn('side', '학생 화면 보기', 'student')}</div></div>` : '';
const waiting = () => net.members.filter(m => !m.approved);
const netChips = () => net.classes.length > 1 ? chips('pcls', [['', '전체 반'], ...net.classes.map(c => [c.id, c.name])], ui.pcls, '반') : '';
const listed = m => db.students.some(s => s.name === m.name && s.status !== '퇴원'); // 이 기기의 학생 명단에 있는 이름인지

// 학생 관리 → 앱 가입
function appTab(top) {
  const stop = gate(); if (stop) return head('학생 관리') + top + stop;
  const flags = m => [m.under14 && !m.approved && '만 14세 미만', !listed(m) && '학생 명단에 없는 이름'].filter(Boolean).join(', ');
  const who = m => `<div><b>${esc(m.name)}</b><span>${facts([netClass(m.class_id), `아이디 ${m.login}`, ...(m.approved ? [] : [!m.under14 && '만 14세 이상', `${showDay(dayOf(m))} 신청`])])}</span>${flags(m) ? `<span class="late">${flags(m)}</span>` : ''}</div>`;
  const on = net.members.filter(m => m.approved && (!ui.pcls || m.class_id === ui.pcls)).sort(byName), more = cloud.demo || !db.sample ? db.classes.filter(c => !net.classes.some(x => x.id === c.id)) : [];
  return head('학생 관리') + top + demoNote() + netWarn()
    + `<section><h2>가입 신청 ${waiting().length}건</h2>${waiting().length ? `<ul class="list">${waiting().map(m => `<li>${who(m)}<div class="acts">${btn('m-no', '거절', m.id)}${btn('m-ok', '승인', m.id, 'pri')}</div></li>`).join('')}</ul>` : '<p class="none">새 가입 신청이 없습니다.</p>'}</section>
      <section><h2>반 코드</h2><p class="hint">학생이 반 코드를 넣고 가입하면 위에 신청이 나옵니다.</p><ul class="list">${net.classes.map(c => `<li><div><b>${esc(c.name)}</b><span class="code">${esc(c.code)}</span></div><div class="acts">${btn('invite', '가입 안내 글', c.id)}${btn('c-edit', '고치기', c.id)}</div></li>`).join('')}${more.map(c => `<li><div><b>${esc(c.name)}</b><span>아직 코드가 없습니다.</span></div>${btn('c-add', '코드 만들기', c.id)}</li>`).join('')}</ul>
      ${net.classes.length || more.length ? '' : `<p class="none">${db.sample ? '홈에서 예시를 지우고 반을 만들면 여기에서 코드를 만들 수 있습니다.' : '설정에서 반을 먼저 만들어 주세요.'}</p>`}</section>
      <section><h2>가입한 학생 ${net.members.length - waiting().length}명</h2>${netChips()}${on.length ? `<ul class="list">${on.map(m => `<li>${who(m)}${btn('m-edit', '고치기', m.id)}</li>`).join('')}</ul>` : '<p class="none">아직 없습니다.</p>'}</section>`;
}

// 수업 자료 → 학생에게 올린 것
function postTab(top) {
  const stop = gate(); if (stop) return head('수업 자료') + top + stop;
  const list = net.posts.filter(p => !ui.pcls || !p.class_id || p.class_id === ui.pcls);
  return head('수업 자료', net.classes.length ? btn('post-edit', '영상·파일 올리기', '', 'pri') : '') + top + demoNote() + netWarn() + netChips()
    + (list.length ? `<ul class="list posts">${list.map(p => postRow(p, btn('post-edit', '고치기', p.id))).join('')}</ul>`
      : net.classes.length ? empty('아직 올린 것이 없습니다.') : empty('학생 관리의 앱 가입에서 반 코드를 먼저 만들어 주세요.', btn('go-app', '앱 가입으로 가기', '', 'pri')));
}

const shareSetup = () => `<section><h2>학생용 앱</h2>${cloud.demo ? '<p>지금은 체험판입니다. 서버를 연결하면 실제 학생이 가입할 수 있습니다.</p>'
  : net.me ? `<p>${esc(net.me.name)} ${net.me.role === 'teacher' ? '선생님으로' : '학생 계정으로'} 로그인되어 있습니다. (아이디 ${esc(net.me.login)})</p>` : net.me === null ? '<p>로그인하지 않았습니다.</p>' : `<p>${esc(net.err || '확인하는 중입니다.')}</p>`}
  <div class="acts">${cloud.demo ? btn('side', '학생 화면 보기', 'student') : net.me ? btn('pw', '비밀번호 바꾸기') + btn('out', '로그아웃') : btn('net-in', '선생님 로그인', '', 'pri') + btn('net-new', '처음 등록')}<a class="btn" href="#consent">보호자 동의서</a></div></section>`;

// ── 단추 동작 ──
const badAccount = o => !o.name ? '이름을 적어 주세요.' : !/^[a-z0-9]{4,20}$/.test(o.login) ? '아이디는 영어 소문자와 숫자로 4~20자여야 합니다.' : o.password.length < 8 ? '비밀번호는 8자 이상이어야 합니다.' : '';
const inviteText = c => `[FUNCTION 앱 가입 안내] ${c.name}\n\n1. 아래 주소를 엽니다.\n${location.href.split('#')[0]}#join-${c.code}\n2. 이름, 아이디, 비밀번호를 정해 가입을 신청합니다. (반 코드 ${c.code})\n3. 선생님이 승인하면 수업 영상과 자료를 볼 수 있습니다.\n\n만 14세 미만은 보호자 동의서를 먼저 내 주세요.`;

function showPassword(m, pw) {
  const d = $('#dlg');
  d.innerHTML = `<form method="dialog"><h2>${esc(m.name)} 학생의 새 비밀번호</h2><p class="code">${esc(pw)}</p><p class="hint">창을 닫으면 다시 볼 수 없습니다. 학생에게 알려 주고, 로그인한 뒤 내 정보에서 바꾸게 해 주세요.</p><div class="foot"><span></span><button type="button" class="cp">복사</button><button class="pri">닫기</button></div></form>`;
  d.oncancel = null;
  $('.cp', d).onclick = () => copy(pw);
  if (!d.open) d.showModal();
}

const shareActs = {
  side: v => { setSide(v); location.hash = v === 'student' ? 'lessons' : 'home'; go(); pull(); },
  again: () => pull(), kind: id => { ui.kind = id; render(); }, pcls: id => { ui.pcls = id; render(); }, mtab: id => { ui.mtab = id; render(); },
  'go-app': () => { ui.stab = 'app'; location.hash = 'students'; render(); },

  // 학생
  'join-back': () => { joining = null; render(); },
  check: async () => { await pull(); if (net.err || !net.me?.approved) toast(net.err || '아직 승인되지 않았습니다.'); },
  get: async id => {
    const p = net.posts.find(x => x.id === id);
    toast('파일을 준비하고 있습니다.');
    try {
      const f = await cloud.file(p);
      hideToast();
      if (f instanceof Blob) return download(p.file_name, f, f.type);
      const a = document.createElement('a'); // 서버가 '내려받기'로 보내 주므로 화면은 그대로 있습니다.
      a.href = f; document.body.append(a); a.click(); a.remove();
    } catch (e) { toast(e.message); }
  },
  pw: () => form('비밀번호 바꾸기', [['password', '새 비밀번호 (8자 이상)', 'password', { req: 1, ac: 'new-password' }]], {}, async o => {
    if (o.password.length < 8) return '비밀번호는 8자 이상이어야 합니다.';
    await cloud.setPassword(o.password); toast('비밀번호를 바꿨습니다.');
  }),
  out: () => remote(() => cloud.signOut()),
  leave: () => ask('정말 탈퇴할까요?', '되돌릴 수 없습니다. 다시 쓰려면 새로 가입하고 승인을 받아야 합니다.', '탈퇴하기', () => remote(() => cloud.leave(), '탈퇴했습니다.')),

  // 선생님 계정
  'net-in': () => form('선생님 로그인', [['login', '아이디', 'text', { req: 1, ac: 'username' }], ['password', '비밀번호', 'password', { req: 1, ac: 'current-password' }]], {}, async o => { await cloud.signIn(o.login.toLowerCase(), o.password); await pull(); }, { ok: '로그인' }),
  'net-new': () => form('선생님 등록', [['code', '선생님 등록 코드', 'text', { req: 1 }], ['name', '이름', 'text', { req: 1, ph: '가입하는 학생에게 보입니다' }], ['login', '아이디 (영어 소문자와 숫자 4~20자)', 'text', { req: 1, ac: 'username' }], ['password', '비밀번호 (8자 이상)', 'password', { req: 1, ac: 'new-password' }]], {}, async o => {
    const bad = badAccount(o); if (bad) return bad;
    await cloud.signUp({ ...o, under14: false }); await pull();
    toast(net.me?.role === 'teacher' ? '선생님으로 등록했습니다.' : '선생님 등록 코드가 아니라 반 코드로 가입되었습니다. 로그아웃한 뒤 다시 등록해 주세요.');
  }, { ok: '등록' }),

  // 가입 승인
  'm-ok': id => {
    const m = net.members.find(x => x.id === id);
    if (!m.under14) return remote(() => cloud.setMember(id, { approved: true }), `${m.name} 학생을 승인했습니다.`);
    form('보호자 동의서를 확인했나요?', [['consent_on', '동의서를 받은 날', 'date', { req: 1 }]], { consent_on: today() }, async o => {
      await cloud.setMember(id, { approved: true, consent_on: o.consent_on }); await pull(); toast(`${m.name} 학생을 승인했습니다.`);
    }, { ok: '동의서 확인, 승인', extra: `<p class="hint">${esc(m.name)} 학생은 만 14세 미만이라고 적었습니다. 보호자가 서명한 동의서를 받은 뒤에만 승인하고, 동의서는 보관해 주세요. 양식은 설정의 보호자 동의서에 있습니다.</p>` });
  },
  'm-no': id => { const m = net.members.find(x => x.id === id); ask(`${m.name} 학생의 신청을 거절할까요?`, '신청할 때 적은 이름과 아이디가 바로 지워집니다.', '거절', () => remote(() => cloud.removeMember(id), '신청을 거절했습니다.')); },
  'm-edit': id => {
    const m = net.members.find(x => x.id === id);
    form(`${m.name} 학생 계정`, [['name', '이름', 'text', { req: 1 }], ['class_id', '반', 'select', { list: net.classes.map(c => [c.id, c.name]) }]], m, async o => { await cloud.setMember(id, o); await pull(); toast('저장했습니다.'); },
      { del: '내보내기', onDelete: () => ask(`${m.name} 학생을 내보낼까요?`, '앱 계정이 바로 지워지고 영상과 자료를 더 볼 수 없습니다. 이 기기의 출결과 성적 기록은 그대로입니다.', '내보내기', () => remote(() => cloud.removeMember(id), '내보냈습니다.')), extra: `<p>아이디 ${esc(m.login)}</p>${btn('m-pw', '비밀번호 새로 정하기', id)}` });
  },
  'm-pw': id => {
    const m = net.members.find(x => x.id === id), pw = newPassword();
    ask('비밀번호를 새로 정할까요?', `${m.name} 학생이 지금 비밀번호로는 들어올 수 없게 되고, 로그인된 기기에서도 1시간 안에 나가집니다.`, '새로 정하기', async () => { if (await remote(() => cloud.resetPassword(id, pw))) showPassword(m, pw); });
  },

  // 반 코드
  'c-add': id => remote(() => cloud.addClass(id, find('classes', id).name, unitsOf(id)), '반 코드를 만들었습니다.'),
  'c-edit': id => {
    const c = net.classes.find(x => x.id === id);
    form('반 코드 고치기', [['name', '학생에게 보이는 반 이름', 'text', { req: 1 }]], c, async o => { await cloud.setClass(id, o); await pull(); toast('저장했습니다.'); },
      { del: '반 없애기', onDelete: () => ask(`${c.name} 반을 앱에서 없앨까요?`, '이 반의 학생을 다른 반으로 옮기고 올린 것을 지운 뒤에 없앨 수 있습니다. 이 기기의 출결과 성적 기록은 그대로입니다.', '없애기', () => remote(() => cloud.removeClass(id), '없앴습니다.')), extra: btn('c-new', '새 코드로 바꾸기', id) });
  },
  'c-new': id => ask('새 코드로 바꿀까요?', '지금 코드로는 더 가입할 수 없습니다. 이미 가입한 학생은 그대로입니다.', '바꾸기', () => remote(() => cloud.setClass(id, { code: newCode() }), '새 코드로 바꿨습니다.')),
  invite: id => form('가입 안내 글', [['text', '카카오톡이나 문자로 보낼 글', 'area', { rows: 11 }]], { text: inviteText(net.classes.find(c => c.id === id)) }, o => { copy(o.text); },
    { ok: '복사', extra: cloud.demo ? '<p class="hint">체험판이라 아직 보내면 안 됩니다. 서버를 연결한 뒤에 쓸 수 있습니다.</p>' : '' }),

  // 영상·파일 올리기
  'post-edit': id => {
    const p = net.posts.find(x => x.id === id), units = cid => net.classes.find(c => c.id === cid)?.units || [], unitOpts = cid => [['', '고르지 않음'], ...units(cid).map(u => [u.id, u.title])];
    const unitFor = cid => cid === p?.class_id ? p.unit : units(cid).find(u => !u.done)?.id || ''; // 새로 올리면 지금 배우는 단원을 골라 둡니다.
    form(p ? '올린 것 고치기' : '영상·파일 올리기', [
      ['title', '제목', 'text', { req: 1, ph: '예: 인수분해 공식 총정리' }],
      ['class_id', '볼 수 있는 반', 'select', { list: [...(p ? [] : [['-', '반을 골라 주세요']]), ...net.classes.map(c => [c.id, c.name]), ['', '모든 반']] }],
      ['unit', '단원', 'select', { list: unitOpts(p ? p.class_id : ui.pcls), hint: '단원을 고르면 그 단원의 미션이 되어 학생의 진도 지도에 나옵니다.' }],
      ['video', '유튜브 영상 주소', 'url', { ph: 'https://youtu.be/', hint: "유튜브에 '일부 공개'로 올린 뒤 공유 단추에서 복사한 주소를 넣습니다." }],
      ['file', `파일 (${MAX_MB}MB까지)`, 'file', { now: p?.file_name }],
      ['memo', '설명', 'area', { rows: 3 }],
    ], p ? { ...p, class_id: p.class_id || '', video: p.video && 'https://youtu.be/' + p.video } : { class_id: ui.pcls || '-', unit: unitFor(ui.pcls) }, async o => {
      const video = videoId(o.video);
      if (o.class_id === '-') return '볼 수 있는 반을 골라 주세요.';
      if (o.video && !video) return '유튜브 영상 주소가 아닙니다. 유튜브의 공유 단추에서 복사한 주소를 넣어 주세요.';
      if (!video && !o.file && !p?.path) return '유튜브 주소나 파일 가운데 하나는 넣어 주세요.';
      if (o.file?.size > MAX_MB * 2 ** 20) return `파일이 ${MAX_MB}MB보다 큽니다. 영상은 유튜브에 올리고 주소를 넣어 주세요.`;
      await cloud.savePost(p, { title: o.title, class_id: o.class_id || null, unit: o.unit || null, video, memo: o.memo }, o.file); await pull();
      toast(p ? '고쳤습니다. 학생 화면에도 바로 바뀝니다.' : '올렸습니다. 학생 화면에 바로 보입니다.');
    }, { ok: p ? '저장' : '올리기', onDelete: p && (() => ask(`'${p.title}'을 지울까요?`, '학생 화면에서도 바로 사라지고 되돌릴 수 없습니다. 유튜브에 있는 영상은 그대로입니다.', '지우기', async () => { if (await remote(() => cloud.removePost(p), '지웠습니다.') && route === 'post') location.hash = 'materials'; })) });
    const c = $('#f-class_id'), u = $('#f-unit');
    (c.onchange = e => { if (e) u.innerHTML = opts(unitOpts(c.value), unitFor(c.value)); u.disabled = u.length < 2; })();
  },
  'print-consent': () => preview ? toast('미리보기에서는 인쇄할 수 없습니다.') : print(),
};

// ── 화면 안의 입력 양식 (로그인, 반 코드, 가입) ──
const pageForms = {
  async login(o) { await cloud.signIn(o.login.trim().toLowerCase(), o.password); },
  async code(o) {
    const code = o.code.replace(/[\s-]/g, '').toUpperCase(), found = code && await cloud.findClass(code);
    if (!found) throw new Error('없는 코드입니다. 선생님께 받은 코드를 다시 확인해 주세요.');
    joining = { code, ...found };
  },
  async join(o) {
    o = { ...o, name: o.name.trim(), login: o.login.trim().toLowerCase() };
    const under14 = o.age === '13', bad = badAccount(o) || (!o.age ? '나이를 골라 주세요.' : under14 && !o.paper ? '보호자 동의서를 먼저 선생님께 내 주세요.' : !o.agree ? '개인정보 안내를 읽고 동의해 주세요.' : '');
    if (bad) throw new Error(bad);
    await cloud.signUp({ ...o, under14, code: joining.code }); joining = null;
  },
};
document.addEventListener('submit', async e => {
  const f = e.target, fn = pageForms[f.dataset.form]; if (!fn) return;
  e.preventDefault();
  const b = $('.pri', f), err = $('.err', f);
  if (b.disabled) return;
  b.disabled = true; err.textContent = '';
  try { await fn(Object.fromEntries(new FormData(f))); await pull(); if (net.err) throw new Error(net.err); if (net.me && side === 'student') location.hash = 'lessons'; go(); }
  catch (x) { err.textContent = x.message; }
  b.disabled = false;
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.peek != null) $('[name=password]', t.closest('form')).type = t.checked ? 'text' : 'password';
  if (t.id === 'who') { cloud.become(t.value); net.me = undefined; joining = null; location.hash = 'lessons'; pull(); }
});
// 화면을 옮길 때 받아 온 지 30초가 넘었으면 새로 받아 옵니다. 다른 앱에 갔다가 돌아와도 새로 받지만, 영상을 보는 중이면 끊기지 않게 그대로 둡니다.
addEventListener('hashchange', () => { if (Date.now() - pulledAt > 30000) pull(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !['post', 'login', 'join'].includes(route)) pull(); });
