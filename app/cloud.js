// 학생 가입, 영상, 자료가 있는 서버와 이야기하는 부분. 화면은 student.js에 있습니다.
// config.js에 주소가 있으면 실제 서버(Supabase)를, 비어 있으면 이 기기 안에서만 움직이는 체험판을 씁니다.
// 두 쪽이 같은 이름의 함수를 가지므로 화면 코드는 어느 쪽인지 몰라도 됩니다. 실패하면 화면에 보여 줄 말을 담은 Error를 던집니다.
// 누가 무엇을 볼 수 있는지는 화면이 아니라 서버가 정합니다 (server/setup.sql).

const randomText = (letters, n) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => letters[b % letters.length]).join('');
const newCode = () => randomText('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 6); // 헷갈리는 I, L, O, 0, 1은 뺐습니다.
const newPassword = () => randomText('abcdefghjkmnpqrstuvwxyz23456789', 8);
const MAX_MB = 50;
const DEMO_VIDEO = 'sample-demo'; // 체험판에서 진짜 영상 대신 쓰는 ID

// 유튜브 주소에서 영상 ID 11자리를 꺼냅니다. 유튜브 주소가 아니면 빈 글자를 돌려줍니다.
const videoId = s => s.trim().match(/^(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|video\/))([\w-]{11})(?![\w-])/)?.[1] || '';

const OFFLINE = '서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.';
const CONFIRM = '서버 설정이 끝나지 않아 가입할 수 없습니다. 선생님께 알려 주세요. (Confirm email을 꺼야 합니다)';
const SAY = {
  user_already_exists: '이미 있는 아이디입니다. 다른 아이디를 정해 주세요.',
  invalid_credentials: '아이디나 비밀번호가 맞지 않습니다.',
  over_request_rate_limit: '짧은 시간에 너무 많이 시도했습니다. 5분 뒤에 다시 해 주세요.',
  same_password: '지금 비밀번호와 다르게 정해 주세요.',
  weak_password: '더 어려운 비밀번호를 정해 주세요.',
  email_address_invalid: CONFIRM, email_not_confirmed: CONFIRM, over_email_send_rate_limit: CONFIRM,
  'Database error saving new user': '가입하지 못했습니다. 코드를 다시 확인해 주세요. 바뀌었거나 이미 쓴 코드일 수 있습니다.', // setup.sql의 on_signup이 거절함
  23503: '학생이나 자료가 남아 있는 반은 없앨 수 없습니다.',
};
const say = e => SAY[e.code] || SAY[e.message] || (/fetch|network|load failed/i.test(e.message) ? OFFLINE : `서버가 처리하지 못했습니다. 잠시 뒤에 다시 해 주세요. (${e.code || e.statusCode || e.status || e.message})`);

// ── 실제 서버 ──
function realCloud() {
  let sb, loading;
  const start = () => loading ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'supabase.js';
    s.onload = () => { sb = supabase.createClient(SERVER.url, SERVER.key, { auth: { detectSessionInUrl: false } }); ok(); };
    s.onerror = () => { loading = null; no(new Error(OFFLINE)); };
    document.head.append(s);
  });
  const run = async make => {
    await start();
    const { data, error } = await make();
    if (error) throw new Error(say(error));
    return data;
  };
  const mail = login => login + '@function.invalid'; // 이메일을 받지 않으려고 붙이는, 메일을 보낼 수 없는 가짜 주소
  const box = () => sb.storage.from('files');
  return {
    demo: false,
    async me() {
      await start();
      const { data: { session }, error } = await sb.auth.getSession();
      if (error?.name === 'AuthRetryableFetchError') throw new Error(say(error)); // 연결 문제
      if (!session) return null; // 로그인한 적이 없거나, 비밀번호가 새로 정해져 로그인이 끊김
      const [me] = await run(() => sb.rpc('me'));
      if (!me) await sb.auth.signOut({ scope: 'local' }); // 선생님이 내보낸 계정
      return me || null;
    },
    findClass: code => run(() => sb.rpc('find_class', { given: code })).then(r => r[0] || null),
    async signUp({ login, password, name, code, under14 }) {
      const { session } = await run(() => sb.auth.signUp({ email: mail(login), password, options: { data: { name, code, under14 } } }));
      if (!session) throw new Error(CONFIRM);
    },
    signIn: (login, password) => run(() => sb.auth.signInWithPassword({ email: mail(login), password })),
    signOut: () => run(() => sb.auth.signOut({ scope: 'local' })),
    setPassword: password => run(() => sb.auth.updateUser({ password })),
    async leave() { await run(() => sb.rpc('leave')); await sb.auth.signOut({ scope: 'local' }); },

    // 학생이 부르면 서버가 그 학생이 볼 수 있는 것만 돌려줍니다.
    async load() {
      const [posts, classes, members] = await Promise.all([
        run(() => sb.from('posts').select().order('created_at', { ascending: false })), run(() => sb.from('classes').select().order('name')),
        run(() => sb.from('members').select().eq('role', 'student').order('created_at'))]);
      return { posts, classes, members };
    },
    mark: (item, feel) => run(() => sb.rpc('mark', { item, feel })),
    addClass: (id, name, units) => run(() => sb.from('classes').insert({ id, name, units, code: newCode() })),
    setClass: (id, o) => run(() => sb.from('classes').update(o).eq('id', id)),
    removeClass: id => run(() => sb.from('classes').delete().eq('id', id)),
    setMember: (id, o) => run(() => sb.from('members').update(o).eq('id', id)),
    removeMember: id => run(() => sb.rpc('remove_member', { member: id })),
    resetPassword: (id, password) => run(() => sb.rpc('reset_password', { member: id, new_password: password })),

    async savePost(old, row, file) {
      if (file) {
        const path = `${crypto.randomUUID()}.${file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1].toLowerCase() || 'bin'}`; // 보관함 이름에는 한글을 쓸 수 없어 원래 이름은 file_name에 따로 둡니다.
        await run(() => box().upload(path, file));
        row = { ...row, path, file_name: file.name.normalize('NFC'), file_size: file.size };
      }
      try { await run(() => old ? sb.from('posts').update(row).eq('id', old.id) : sb.from('posts').insert(row)); }
      catch (e) { if (file) await box().remove([row.path]); throw e; }
      if (file && old?.path) await box().remove([old.path]);
    },
    async removePost(p) {
      await run(() => sb.from('posts').delete().eq('id', p.id));
      if (p.path) await box().remove([p.path]);
    },
    // 1분 동안만 열리는 주소를 받습니다. 파일 이름을 라이브러리에 맡기면 한글이 깨져서 주소 끝에 직접 붙입니다.
    file: p => run(() => box().createSignedUrl(p.path, 60)).then(d => `${d.signedUrl}&download=${encodeURIComponent(p.file_name)}`),
  };
}

// ── 체험판: 서버가 하는 일을 이 기기 안에서 흉내 냅니다. 모두 가상 학생입니다 ──
function demoCloud() {
  const KEEP = 'function-demo-v1', files = new Map();
  let d;
  try { d = JSON.parse(localStorage.getItem(KEEP)); } catch {}
  if (d?.v !== 2) d = sampleCloud();
  const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify(d)); } catch {} };
  const member = id => d.members.find(m => m.id === id), cls = id => d.classes.find(c => c.id === id);
  const student = () => side === 'teacher' ? null : member(d.who);
  return {
    demo: true, people: () => d.members.map(m => [m.id, `${m.name} (${m.approved ? cls(m.class_id).name : '승인 전'})`]), who: () => d.who, become: id => { d.who = id; keep(); },
    async me() { const m = student(); return side === 'teacher' ? { name: '선생님', role: 'teacher', approved: true } : m ? structuredClone({ ...m, class_name: cls(m.class_id).name, units: m.approved ? cls(m.class_id).units : null }) : null; },
    async findClass(code) { const c = d.classes.find(x => x.code === code.trim().toUpperCase()); return c ? { class_name: c.name, teacher_name: '체험' } : null; },
    async signUp({ login, name, code, under14 }) {
      const c = d.classes.find(x => x.code === code.trim().toUpperCase());
      if (!c) throw new Error('없는 반 코드입니다.');
      if (d.members.some(m => m.login === login)) throw new Error(SAY.user_already_exists);
      d.who = newId();
      d.members.push({ id: d.who, login, name, role: 'student', class_id: c.id, approved: false, under14, consent_on: null, done: {}, created_at: new Date().toISOString() }); keep();
    },
    async signIn(login) { const m = d.members.find(x => x.login === login); if (!m) throw new Error(SAY.invalid_credentials); d.who = m.id; keep(); },
    async signOut() { d.who = ''; keep(); },
    async setPassword() {}, async resetPassword() {},
    async leave() { d.members = d.members.filter(m => m.id !== d.who); d.who = ''; keep(); },
    async load() {
      const m = student(), posts = d.posts.filter(p => !m || m.approved && (!p.class_id || p.class_id === m.class_id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return structuredClone(m ? { posts, classes: [], members: [m] } : { posts, classes: d.classes, members: d.members });
    },
    async mark(item, feel) {
      const { done } = student(), was = done[item], now = new Date().toISOString();
      if (!feel) delete done[item]; else done[item] = feel === 4 ? [3, was[1], now] : [feel, was?.[1] || now];
      keep();
    },
    async addClass(id, name, units) { d.classes.push({ id, name, units, code: newCode() }); keep(); },
    async setClass(id, o) { Object.assign(cls(id), o); keep(); },
    async removeClass(id) { if ([...d.members, ...d.posts].some(x => x.class_id === id)) throw new Error(SAY[23503]); d.classes = d.classes.filter(c => c.id !== id); keep(); },
    async setMember(id, o) { Object.assign(member(id), o); keep(); },
    async removeMember(id) { d.members = d.members.filter(m => m.id !== id); if (d.who === id) d.who = ''; keep(); },
    async savePost(old, row, file) {
      if (file) { const path = newId(); files.set(path, file); row = { ...row, path, file_name: file.name.normalize('NFC'), file_size: file.size }; }
      if (old) Object.assign(d.posts.find(p => p.id === old.id), row); else d.posts.push({ path: null, file_name: null, file_size: null, ...row, id: newId(), created_at: new Date().toISOString() });
      keep();
    },
    async removePost(p) { d.posts = d.posts.filter(x => x.id !== p.id); keep(); },
    async file(p) {
      if (p.path === 'sample') return samplePdf(p.file_name.replace('.pdf', ''));
      if (!files.has(p.path)) throw new Error('체험판에 올린 파일은 앱을 다시 열면 사라집니다. 다시 올려 주세요.');
      return files.get(p.path);
    },
  };
}
// 예시 자료: 제목을 그림으로 그려 한 쪽짜리 PDF로 만듭니다.
function samplePdf(title) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = getComputedStyle(document.body).fontFamily;
  c.width = 1240; c.height = 1754;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#243b5a'; g.fillRect(100, 230, 1040, 8); g.font = `700 64px ${font}`; g.fillText(title, 100, 190, 1040);
  g.fillStyle = '#566175'; g.font = `400 36px ${font}`; g.fillText('체험용 예시 파일입니다.', 100, 320); g.fillText('선생님이 올린 자료가 이렇게 내려받아집니다.', 100, 376);
  const jpg = atob(c.toDataURL('image/jpeg', .8).split(',')[1]), draw = 'q 595 0 0 842 0 0 cm /I Do Q', at = [];
  let s = '%PDF-1.4\n';
  ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>',
    `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n${jpg}\nendstream`,
    `<</Length ${draw.length}>>stream\n${draw}\nendstream`].forEach((o, i) => { at.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  s += `xref\n0 6\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${s.length}\n%%EOF`;
  return new Blob([Uint8Array.from(s, x => x.charCodeAt(0))], { type: 'application/pdf' });
}
function sampleCloud() {
  const at = n => parseDay(addDays(today(), -n)).toISOString(), pdf = file_name => ({ path: 'sample', file_name }), units = c => sampleDb().units.filter(u => u.classId === c).map(shared);
  const who = (id, login, name, class_id, approved, under14, n, done = {}) => ({ id, login, name, role: 'student', class_id, approved, under14, consent_on: null, created_at: at(n), done });
  const post = (id, class_id, unit, title, video, file, memo, n) => ({ id, class_id, unit, title, memo, video: video ? DEMO_VIDEO : '', path: null, file_name: null, file_size: null, ...file, created_at: at(n) });
  // 마친 미션: 미션, 느낌, 며칠 전, 다시 해낸 날
  const done = list => Object.fromEntries(list.map(([item, feel, n, again]) => [item, again == null ? [feel, at(n)] : [feel, at(n), at(again)]]));
  return {
    v: 2, who: 'm1',
    classes: [{ id: 'c1', name: '고1 공통수학', code: 'KTR4M8', units: units('c1') }, { id: 'c2', name: '중3 심화', code: 'W7HPX3', units: units('c2') }, { id: 'c3', name: '중1 선행', code: 'D9QNE5', units: [] }],
    members: [
      who('m1', 'gaon77', '김가온', 'c1', true, false, 20, done([['c1u0.a', 1, 15], ['c1u0.b', 2, 14], ['c1u1.a', 3, 8, 6], ['c1u1.b', 2, 7], ['c1u2.a', 1, 6], ['p2', 3, 3], ['c1u3.a', 2, 3], ['c1u3.b', 2, 2], ['c1u2.b', 2, 2]])),
      who('m2', 'daon22', '박다온', 'c1', true, false, 20, done([['c1u0.a', 2, 16], ['c1u0.b', 2, 15], ['c1u1.a', 3, 9]])),
      who('m3', 'bada08', '강바다', 'c2', true, false, 21, done([['c2u0.a', 1, 20], ['c2u0.b', 1, 19], ['p5', 1, 7], ['c2u1.a', 2, 12], ['c2u1.b', 1, 11], ['c2u2.a', 2, 5], ['c2u2.b', 2, 4], ['p4', 1, 1], ['c2u3.a', 3, 1]])),
      who('m4', 'raon33', '이라온', 'c1', false, false, 1), who('m5', 'edeun7', '서이든', 'c3', false, true, 0)],
    posts: [
      post('p1', 'c1', 'c1u2', '인수분해 공식 총정리', true, pdf('인수분해 공식 정리.pdf'), '영상을 먼저 보고 프린트의 1번부터 10번까지 풀어 오세요.', 3),
      post('p2', 'c1', 'c1u3', '복소수의 거듭제곱', true, null, '주기가 4인 이유를 설명합니다.', 4),
      post('p3', null, null, '오답 노트 양식', false, pdf('오답 노트 양식.pdf'), '인쇄해서 쓰세요.', 6),
      post('p4', 'c2', 'c2u2', '곱셈 공식의 변형', true, pdf('곱셈 공식의 변형.pdf'), '', 2),
      post('p5', 'c2', 'c2u1', '실수와 그 계산 주간 테스트 해설', false, pdf('주간 테스트 해설.pdf'), '', 8),
      post('p6', 'c3', null, '소인수분해 처음부터', true, null, '', 3),
    ],
  };
}
const cloud = SERVER.url ? realCloud() : demoCloud();
