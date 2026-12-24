// 진도 지도: 단원을 하나씩 완주하며 올라가는 그래프. 학생은 자기 것을, 선생님은 학생마다의 것을 봅니다.
// 단원과 미션은 선생님이 '진도 관리'와 '영상·파일 올리기'에서 정하고, 마쳤다는 표시는 학생이 직접 합니다.
// 다른 학생과 비교하는 순위는 일부러 넣지 않았습니다. 견줄 것은 지난번의 나와 우리 반 진도뿐입니다.

const FEEL = ['', '쉬웠어요', '할 만했어요', '어려웠어요'];
const LEVELS = [['자연수', 0], ['정수', 3], ['유리수', 10], ['실수', 20], ['복소수', 35]]; // 수가 넓어지는 순서와, 그 레벨에 필요한 미션 수

// 선생님이 채점할 때 그리는 빨간 동그라미. 마친 것에만 씁니다.
const PEN = '<svg class="pen" viewBox="0 0 100 100" aria-hidden="true"><path pathLength="1" d="M72 16C46 4 10 14 7 48 5 76 28 95 54 92 80 89 95 68 91 42 88 22 74 8 48 1"/></svg>';
// 느낌은 기울기로 그립니다. 어려울수록 가파릅니다.
const slope = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="ground" d="M3 20h18"/><path d="M4 20L${['', '20 16', '18 9', '12 3'][k]}"/></svg>`;

// ── 계산 ──
// done은 { 미션: [느낌, 마친 때, 다시 해낸 때] }. 미션은 단원에 붙은 글(글 번호)과 선생님이 적은 할 일(단원.할일)입니다.
const dayOfTime = t => ymd(new Date(t));
function journey(units, posts, done) {
  const list = (units || []).map((x, i) => {
    const u = { ...x, no: i + 1 };
    u.ms = [
      ...posts.filter(p => p.unit === u.id).sort((a, b) => a.created_at.localeCompare(b.created_at)).map(p => ({ key: p.id, title: p.title, made: p.created_at, post: p })),
      ...u.tasks.map(t => ({ key: `${u.id}.${t.id}`, title: t.title, made: t.made })),
    ].map(m => { const [feel = 0, at = '', again = ''] = done[m.key] || []; return { ...m, unit: u, feel, at, again }; });
    const last = u.ms.reduce((t, m) => m.at > t ? m.at : t, '');
    u.got = u.ms.filter(m => m.at).length;
    u.clear = !!last && u.ms.every(m => m.at || m.made > last); // 완주한 뒤에 미션이 늘어도 완주는 그대로이고, 늘어난 것은 '새 미션'으로 남습니다.
    return u;
  });
  const all = list.flatMap(u => u.ms), marked = all.filter(m => m.at), logs = Object.values(done);
  const days = [...new Set(logs.flatMap(x => x.slice(1)).map(dayOfTime))].sort();
  let run = 0, best = 0;
  days.forEach((d, i) => { run = i && addDays(days[i - 1], 1) === d ? run + 1 : 1; best = Math.max(best, run); });
  // 지운 글의 표시도 세므로, 선생님이 글을 지워도 레벨이 내려가지 않습니다.
  const count = logs.length, here = list.find(u => u.ms.length && !u.clear);
  return {
    list, all, marked, count, days, best, here, lv: LEVELS.findLastIndex(([, n]) => count >= n),
    clears: list.filter(u => u.clear).length, again: logs.filter(x => x[2]).length,
    top: all.length > 0 && !here,
    next: here?.ms.find(m => !m.at) || all.find(m => !m.at),
    hard: marked.filter(m => m.feel === 3 && !m.again),
    ours: list.find(u => !u.done), // 우리 반이 지금 배우는 단원
    // 그때까지 반에서 끝낸 단원을 모두 마친 적이 한 번이라도 있는지
    met: marked.some(x => {
      const past = list.filter(u => u.done && u.ms.length && u.doneDate <= dayOfTime(x.at));
      return past.length > 0 && past.every(u => u.ms.every(m => m.at ? m.at <= x.at : m.made > x.at));
    }),
  };
}
const mine = () => journey(net.me.units, net.posts, net.me.done);

// 배지: 이름, 받는 방법, 받은 횟수, 그림
const BADGES = [
  ['원점', '첫 미션 마치기', j => Math.min(1, j.count), '<path d="M6 3v18M3 18h18"/><circle cx="6" cy="18" r="2.6" fill="currentColor"/>'],
  ['완전제곱', '단원 완주하기', j => j.clears, '<path d="M4 4h16v16H4zM14 4v16M4 14h16"/>'],
  ['연속', '3일 이어서 공부하기', j => +(j.best >= 3), '<path d="M2 12c3.3-9 6.7-9 10 0s6.7 9 10 0"/>'],
  ['변곡점', '어려웠던 미션 다시 해내기', j => j.again, '<path d="M3 20c7 0 6-8 9-8s2-8 9-8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>'],
  ['교점', '우리 반 진도 따라잡기', j => +j.met, '<path d="M3 19L21 5M3 5l18 14"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>'],
  ['최댓값', '모든 단원 완주하기', j => +j.top, '<path d="M3 20C7 3 17 3 21 20"/><circle cx="12" cy="7" r="2.6" fill="currentColor"/>'],
];
const badgeIcon = b => `<svg viewBox="0 0 24 24" aria-hidden="true">${b[3]}</svg>`;

// ── 그림 ──
function level(j) {
  const [name, from] = LEVELS[j.lv], next = LEVELS[j.lv + 1];
  return `<p><b>레벨 ${j.lv + 1} ${name}</b><span>${next ? `${next[0]}까지 미션 ${next[1] - j.count}개` : `마친 미션 ${j.count}개`}</span></p>${bar(next ? (j.count - from) / (next[1] - from) * 100 : 100, '다음 레벨까지')}`;
}
const unitText = u => `${u.no}단원 ${u.title}, 미션 ${u.ms.length}개 중 ${u.got}개 마침${u.clear ? ', 완주' : ''}`;

// 단원마다 한 칸씩 올라가는 그래프. 말(ƒ)은 미션을 하나 마칠 때마다 다음 단원 쪽으로 나아가고, 완주한 단원에는 빨간 동그라미가 붙습니다.
let stood = {}; // 지난번에 본 말의 자리. 다시 열면 거기에서 지금 자리로 걸어옵니다.
function board(j, own) {
  const n = j.list.length + 1, rise = Math.min(130, 30 * (n - 1)), step = rise / (n - 1), low = 84 + rise, H = low + 106;
  const X = i => i < 0 ? 0 : i * 100 + 50, Y = i => low - step * i;
  const part = (u, i) => u.clear || (!u.ms.length && j.list.slice(i).some(x => x.got)) ? 1 : u.ms.length ? u.got / u.ms.length : 0;
  const line = [...Array(n)].map((_, i) => { const m = (X(i - 1) + X(i)) / 2; return `C${m} ${Y(i - 1)} ${m} ${Y(i)} ${X(i)} ${Y(i)}`; }).join('');
  const path = `d="M0 ${Y(-1)}${line}" vector-effect="non-scaling-stroke"`;
  const lit = [...j.list.map(part), +j.top].map((f, i) => f ? `<rect x="${X(i - 1)}" width="${(X(i) - X(i - 1)) * f}" height="${H}"/>` : '').join('');
  const at = j.here ? j.here.no - 1 : j.top ? n - 1 : 0;
  const spot = f => [`${Math.max(24, X(at - 1) + (X(at) - X(at - 1)) * f) / n}%`, `${Y(at - 1) - step * f * f * (3 - 2 * f)}px`];
  const now = spot(j.here ? part(j.here, at) : +j.top), was = own && stood.id === net.me.id ? stood.at : spot(0);
  if (own) stood = { id: net.me.id, at: now };
  return `<div class="board"${own ? '' : ' tabindex="0"'} role="group" aria-label="진도 지도"><div class="field" style="--n:${n};height:${H}px">
    <svg viewBox="0 0 ${n * 100} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="way" ${path}/></svg>
    <svg class="lit" viewBox="0 0 ${n * 100} ${H}" preserveAspectRatio="none" aria-hidden="true"><clipPath id="lit">${lit}</clipPath><path ${path} clip-path="url(#lit)"/></svg>
    <i class="me" style="left:${now[0]};top:${now[1]};--x:${was[0]};--y:${was[1]}" aria-hidden="true">ƒ</i>
    <ol>${j.list.map((u, i) => {
      const flag = u === j.ours, inner = `<span class="node" style="--p:${part(u, i) * 100}">${u.no}${u.clear ? PEN : ''}</span><b>${esc(u.title)}</b>${flag ? '<em>우리 반</em>' : ''}`;
      const says = `aria-label="${esc(unitText(u) + (flag ? ', 우리 반이 배우는 단원' : ''))}"`;
      return `<li class="${u.clear ? 'ok' : ''}${u === j.here ? ' here' : ''}" style="--i:${i};top:${Y(i)}px">${own ? `<a href="#stage-${esc(u.id)}" ${says}>${inner}</a>` : `<div role="img" ${says}>${inner}</div>`}</li>`;
    }).join('')}<li class="goal${j.top ? ' ok' : ''}" style="--i:${n - 1};top:${Y(n - 1)}px"><div><span class="node">${badgeIcon(BADGES[5])}${j.top ? PEN : ''}</span><b>모두 완주</b>${j.ours ? '' : '<em>우리 반</em>'}</div></li></ol></div></div>`;
}

// 최근 4주 달력. 공부한 날에 동그라미가 붙습니다.
function calendar(j) {
  const T = today(), from = addDays(T, -21 - parseDay(T).getDay()), cells = [...Array(28)].map((_, i) => addDays(from, i)), on = d => j.days.includes(d);
  return `<div class="cal" role="img" aria-label="최근 4주 가운데 공부한 날 ${cells.filter(on).length}일">${[...DAYS].map(d => `<small>${d}</small>`).join('')}${cells.map(d => `<span class="${d > T ? 'off' : d === T ? 'now' : ''}">${d.endsWith('-01') ? shortDay(d) : +d.slice(8)}${on(d) ? PEN : ''}</span>`).join('')}</div>`;
}
const markText = m => facts([showDay(dayOfTime(m.at)), FEEL[m.feel], m.again && `${showDay(dayOfTime(m.again))} 다시 해냄`]);

function nextCard(j) {
  const m = j.next, u = m?.unit;
  if (!m) return `<p class="go"><b>${j.count ? '지금 있는 미션을 모두 마쳤어요. 새 미션이 올라오면 여기에 나와요.' : '선생님이 미션을 올리면 여기에 나와요.'}</b></p>`;
  return `<a class="go" href="#${m.post ? 'post-' + m.key : 'stage-' + esc(u.id)}"><i class="kind${m.post?.video ? '' : ' doc'}">${icon(m.post?.video ? 'play' : m.post ? 'reports' : 'homework')}</i>
    <div><span>${j.count ? '다음 미션' : '첫 미션'}</span><b>${esc(m.title)}</b><span>${u.clear ? `${esc(u.title)}에 새로 올라왔어요` : u.ms.length - u.got === 1 ? `이것만 하면 ${esc(u.title)} 완주예요` : esc(u.title)}</span></div>${icon('next')}</a>`;
}

// 지도와 기록. own은 학생이 자기 것을 볼 때이고, 아니면 선생님이 보는 것입니다.
function mapPage(j, own, brand = '') {
  const events = j.marked.flatMap(m => [[m.at, m, FEEL[m.feel]], ...(m.again ? [[m.again, m, '다시 해냄']] : [])]).sort((a, b) => b[0].localeCompare(a[0]));
  return `<section class="top map">${brand}<div class="lvl">${level(j)}</div><div class="far"><h2>${j.list.length}단원 중 ${j.clears}단원 완주</h2>${j.ours ? `<span>우리 반은 ${j.ours.no}단원</span>` : ''}</div>${board(j, own)}</section>
    ${own ? nextCard(j) : ''}
    ${j.hard.length ? `<section><h2>${own ? '다시 도전할 미션' : '어려워한 미션'}</h2>${own ? '<p class="hint">어려웠던 미션이에요. 다시 보고 알게 되면 눌러 주세요.</p>' : ''}<ul class="list">${j.hard.map(m => `<li><div><b>${esc(m.title)}</b><span>${facts([m.unit.title, !own && showDay(dayOfTime(m.at))])}</span></div>${own ? `<div class="acts">${m.post ? `<a class="btn" href="#post-${m.key}">다시 보기</a>` : ''}${btn('again-ok', '이제 알겠어요', m.key, 'pri')}</div>` : ''}</li>`).join('')}</ul></section>` : ''}
    <div class="cols"><section><h2>배지</h2><ul class="badges">${BADGES.map(b => { const n = b[2](j); return `<li${n ? ' class="won"' : ''}><i>${badgeIcon(b)}</i><b>${b[0]}${n > 1 ? ` ×${n}` : ''}</b><span>${b[1]}</span>${n ? '' : '<span class="sr">아직 받지 않음</span>'}</li>`; }).join('')}</ul></section>
    <section><h2>공부한 날 ${j.days.length}일</h2>${calendar(j)}<p class="hint">${j.best > 1 ? `가장 길게는 ${j.best}일 이어서 공부했` : '미션을 마친 날에 동그라미가 붙'}${own ? '어요' : '습니다'}.</p></section></div>
    ${events.length ? `<section><h2>지나온 길</h2><p class="feels">${[1, 2, 3].map(k => `<span>${slope(k)}${FEEL[k]} <b>${j.marked.filter(m => m.feel === k).length}</b></span>`).join('')}</p>
      <ul class="list">${events.slice(0, ui.log ? 1e4 : 5).map(([t, m, what]) => `<li><div><b>${esc(m.title)}</b><span>${facts([showDay(dayOfTime(t)), m.unit.title])}</span></div><span>${what}</span></li>`).join('')}</ul>${events.length > 5 && !ui.log ? btn('log', '모두 보기') : ''}</section>` : ''}`;
}

// ── 학생: 미션 표시 ──
const questBtn = m => !m.at ? btn('done', '다 했어요', m.key, 'pri') : (m.feel === 3 && !m.again ? btn('again-ok', '이제 알겠어요', m.key, 'pri') : '') + btn('undone', '표시 지우기', m.key, 'link');
// 미션 한 줄. 시험지처럼 번호가 있고, 마치면 번호에 빨간 동그라미가 붙습니다.
const questRow = (m, i) => `<li${m.at ? ' class="ok"' : ''}><i class="no">${i + 1}${m.at ? PEN : ''}</i><div><b>${esc(m.title)}</b><span>${m.at ? markText(m) : m.post ? postInfo(m.post) : '스스로 하는 미션'}</span></div>
  <div class="acts">${m.post ? `<a class="btn" href="#post-${m.key}">열기</a>` : ''}${questBtn(m)}</div></li>`;
// 영상·자료 글 아래에 붙는 칸
function questBox(p) {
  const m = side === 'student' && mine().all.find(x => x.key === p.id);
  return m ? `<div class="quest">${m.at ? `<i class="kind doc">${icon('homework')}${PEN}</i><p><b>마친 미션</b><span>${markText(m)}</span></p>` : `<p><b>${esc(m.unit.title)} 미션</b><span>다 했으면 표시해 주세요. 진도 지도가 올라가요.</span></p>`}<div class="acts">${questBtn(m)}</div></div>` : '';
}

async function check(key, feel) {
  const was = mine(), id = net.me.id, all = $$('#dlg [data-act=feel]');
  all.forEach(b => b.disabled = true);
  const ok = await remote(() => cloud.mark(key, feel));
  all.forEach(b => b.disabled = false);
  if (ok && net.me?.id === id && net.me.units) cheer(was, mine(), key);
}

// 미션을 마친 순간. 단원 완주, 레벨, 배지가 함께 오면 한 창에 모아 보여 줍니다.
function cheer(was, now, key) {
  const d = $('#dlg'), m = now.all.find(x => x.key === key);
  if (!m?.at) return d.close(); // 표시는 보냈지만 새로 받아 오지 못했을 때. 화면 위에 까닭이 나옵니다.
  const u = m.unit, old = was.list.find(x => x.id === u.id) || u, left = u.ms.length - u.got, again = m.again && !was.all.find(x => x.key === key)?.again;
  const top = now.top && !was.top, clear = u.clear && !old.clear, up = now.lv > was.lv, won = BADGES.filter(b => b[2](now) && !b[2](was)), big = clear || up || won.length;
  const row = (i, b, s) => `<li><i>${i}</i><div><b>${b}</b><span>${s}</span></div></li>`, pct = x => x.got / x.ms.length * 100;
  d.innerHTML = `<form method="dialog" class="cheer"><div class="score">${top ? badgeIcon(BADGES[5]) : u.no}${PEN}</div>
    <h2>${top ? '모든 단원 완주!' : clear ? `${esc(u.title)} 완주!` : again ? '다시 해냈어요!' : '미션 완료!'}</h2>
    <p>${top ? `${now.list.length}개 단원의 미션을 모두 마쳤어요.` : clear ? `${u.no}단원의 미션 ${u.ms.length}개를 모두 마쳤어요.` : again ? '어려웠던 미션을 내 것으로 만들었어요.' : u.clear ? '완주한 단원에 새로 올라온 미션까지 마쳤어요.' : `${left === 1 ? '1개만' : `${left}개`} 더 하면 ${esc(u.title)} 완주예요.`}</p>
    ${again ? '' : `<div class="bar" role="img" aria-label="${esc(unitText(u))}"><i style="--from:${pct(old)}%;width:${pct(u)}%"></i></div>`}
    ${up || won.length ? `<ul class="gain">${up ? row(now.lv + 1, `레벨 ${now.lv + 1} ${LEVELS[now.lv][0]}`, `${LEVELS[was.lv][0]}에서 한 단계 올랐어요`) : ''}${won.map(b => row(badgeIcon(b), `새 배지 ${b[0]}`, b[1])).join('')}</ul>` : ''}
    <div class="foot"><button class="cancel">닫기</button><span></span>${clear || again || !now.next ? btn('see-map', '지도에서 보기', '', 'pri') : btn('next', '다음 미션', '', 'pri')}</div>
    ${big ? `<div class="fall" aria-hidden="true">${[...'+−×÷√π=∞+−×÷√π=∞'].map((c, i) => `<i style="left:${(i * 37 + 5) % 95}%;animation-delay:${(i * 53 % 70) / 100}s;--turn:${(i % 2 ? 1 : -1) * (120 + i * 47 % 200)}deg">${c}</i>`).join('')}</div>` : ''}</form>`;
  d.oncancel = null;
  if (!d.open) d.showModal();
  $('.pri', d).focus();
}

const mapViews = {
  map() {
    const j = mine(), brand = `<div class="brand"><span class="logo">ƒ</span><div><h1>내 진도</h1><p>${facts([net.me.class_name, net.me.name])}</p></div></div>`;
    return netWarn() + (j.list.length ? mapPage(j, true, brand) : head('내 진도') + empty('선생님이 단원을 정하면 여기에 진도 지도가 나와요.'));
  },
  stage() {
    const j = mine(), i = j.list.findIndex(u => u.id === arg), u = j.list[i], more = (x, t) => x ? `<a class="btn" href="#stage-${esc(x.id)}">${t}</a>` : '';
    if (!u) return head('없는 단원이에요', '', 'map');
    return head(u.title, '', 'map') + netWarn() + `<div class="sum"><p>${u.no}단원 ${u.clear ? `<b>완주</b>${u.got < u.ms.length ? `새 미션 ${u.ms.length - u.got}개` : ''}` : `미션 ${u.ms.length}개 중 ${u.got}개 마침`}</p>${bar(u.got / u.ms.length * 100, unitText(u))}</div>
      ${u.ms.length ? `<ul class="list quests">${u.ms.map(questRow).join('')}</ul><p class="hint">표시한 것은 선생님도 볼 수 있어요.</p>` : empty('아직 이 단원에 미션이 없어요.')}<div class="foot">${more(j.list[i - 1], '앞 단원')}<span></span>${more(j.list[i + 1], '다음 단원')}</div>`;
  },
  // 선생님이 보는 한 학생의 지도
  pupil() {
    const m = net.members.find(x => x.id === arg && x.approved);
    if (!m) return head(net.me === undefined ? '불러오는 중입니다' : '볼 수 없는 학생입니다', '', 'progress');
    const j = memberJourney(m);
    return head(m.name, '', 'progress') + `<p class="meta">${facts([netClass(m.class_id), `마친 미션 ${j.marked.length}/${j.all.length}`])}</p>` + netWarn() + (j.list.length ? mapPage(j, false) : empty('이 반에는 아직 단원이 없습니다.'));
  },
};

const mapActs = {
  log: () => { ui.log = true; render(); }, ptab: id => { ui.ptab = id; ui.pcls = isShared(ui.cls) ? ui.cls : ''; render(); },
  done: key => {
    const m = mine().all.find(x => x.key === key), d = $('#dlg');
    d.innerHTML = `<form method="dialog"><h2>해 보니 어땠나요?</h2><p>${esc(m.title)}</p><div class="feel">${[1, 2, 3].map(k => `<button type="button" data-act="feel" data-id="${esc(key)}" data-v="${k}">${slope(k)}${FEEL[k]}</button>`).join('')}</div><div class="foot"><button class="cancel">아직 안 했어요</button></div></form>`;
    d.oncancel = null;
    if (!d.open) d.showModal();
  },
  feel: (key, k) => check(key, +k),
  'again-ok': key => check(key, 4),
  undone: key => ask('표시를 지울까요?', '마친 날과 느낌이 함께 지워져요.', '지우기', () => remote(() => cloud.mark(key, 0), '표시를 지웠어요.')),
  'see-map': () => { $('#dlg').close(); if (route === 'map') go(); else location.hash = 'map'; },
  next: () => { const m = mine().next; $('#dlg').close(); location.hash = !m ? 'map' : m.post ? 'post-' + m.key : 'stage-' + m.unit.id; },
  'send-units': async () => { await sendUnits(); toast(stuck ? '아직 보내지 못했습니다. 인터넷을 확인해 주세요.' : '학생 화면에 보냈습니다.'); },
};

// ── 선생님: 학생별 진도 ──
const isShared = cid => net.me?.role === 'teacher' && net.classes.some(c => c.id === cid); // 반 코드가 있는 반인지
const memberJourney = m => journey(net.classes.find(c => c.id === m.class_id)?.units, net.posts, m.done);
const stuckNote = () => stuck ? `<p class="late">단원과 미션을 학생 화면에 보내지 못했습니다. ${btn('send-units', '다시 보내기')}</p>` : '';
// 진도 관리 → 학생별 진도
function pupilTab(top) {
  const stop = gate(); if (stop) return head('진도 관리') + top + stop;
  const list = net.members.filter(m => m.approved && (!ui.pcls || m.class_id === ui.pcls)).sort((a, b) => netClass(a.class_id).localeCompare(netClass(b.class_id), 'ko') || byName(a, b)).map(m => [m, memberJourney(m)]);
  const week = addDays(today(), -7), hard = new Map();
  list.forEach(([m, j]) => j.hard.forEach(q => hard.set(q.key, [q, ...(hard.get(q.key)?.slice(1) || []), m.name])));
  return head('진도 관리') + top + netChips() + netWarn() + stuckNote() + (list.length ? `<section><p class="hint">학생이 앱에서 직접 표시한 것입니다. 이름을 누르면 그 학생의 진도 지도가 나옵니다.</p><ul class="list">${list.map(([m, j]) => {
      const last = j.days.at(-1);
      return `<li><a class="row" href="#pupil-${m.id}"><div><b>${esc(m.name)}</b><span${!last || last < week ? ' class="late"' : ''}>${facts([!ui.pcls && netClass(m.class_id), last ? `${showDay(last)}에 마지막으로 표시` : '아직 표시한 것이 없습니다'])}</span></div>${bar(j.marked.length / j.all.length * 100, '마친 미션')}<div class="num"><b>${j.marked.length}/${j.all.length}</b></div></a></li>`;
    }).join('')}</ul></section>` : empty('가입한 학생이 아직 없습니다.', btn('go-app', '앱 가입으로 가기', '', 'pri')))
    + `${hard.size ? `<section><h2>어려워한 미션</h2><ul class="list">${[...hard.values()].sort((a, b) => b.length - a.length).slice(0, 6).map(([q, ...who]) => `<li><div><b>${esc(q.title)}</b><span>${facts([q.unit.title, ...who])}</span></div></li>`).join('')}</ul></section>` : ''}`;
}
const taskField = (label, tasks) => ['todo', label, 'area', { rows: 4, val: tasks.map(t => t.title).join('\n'), hint: '한 줄에 하나씩 적으면 학생의 진도 지도에 나옵니다. 단원에 올린 영상과 자료도 미션이 됩니다.' }];
const missionCount = u => isShared(u.classId) ? `, 미션 ${u.tasks.length + net.posts.filter(p => p.unit === u.id).length}개` : '';
// 미션 글을 고쳐도 학생이 해 둔 표시가 이어지도록, 같은 글이거나 같은 줄이면 번호를 그대로 둡니다.
const lines = text => text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
function keepTasks(old, text) {
  const now = [...new Set(lines(text))];
  return now.map((title, i) => old.find(t => t.title === title) || (old[i] && !now.includes(old[i].title) ? { ...old[i], title } : { id: newId(), title, made: new Date().toISOString() }));
}

// ── 선생님 기기의 단원과 미션을 학생 화면으로 보내기 ──
// 이 기기에서 고친 반만 보냅니다. 못 보냈으면 적어 두었다가(db.unsent) 서버와 다시 이어질 때 보냅니다.
const unitsOf = cid => db.units.filter(u => u.classId === cid).map(shared);
let seen = {}, sending = false, stuck = false;
const seeUnits = () => { seen = Object.fromEntries(db.classes.map(c => [c.id, JSON.stringify(unitsOf(c.id))])); };
const owe = id => { if (!db.unsent.includes(id)) db.unsent.push(id); };
function noteUnits() { // 저장하기 바로 앞에 부릅니다.
  const was = seen;
  seeUnits();
  for (const id in seen) if (was[id] != null && was[id] !== seen[id]) owe(id);
}
async function sendUnits() {
  if (sending || net.me?.role !== 'teacher') return;
  net.classes.forEach(c => { if (!c.units.length && unitsOf(c.id).length) owe(c.id); });
  if (!db.unsent.length) return;
  sending = true;
  let news = stuck;
  try {
    while (db.unsent.length) {
      const id = db.unsent[0], units = unitsOf(id), c = find('classes', id) && net.classes.find(x => x.id === id); // 이 기기에서 지운 반이나 코드가 없는 반은 보내지 않습니다.
      if (c) { await cloud.setClass(id, { units }); c.units = units; news = true; }
      if (JSON.stringify(unitsOf(id)) === JSON.stringify(units)) db.unsent = db.unsent.filter(x => x !== id); // 보내는 사이에 또 고쳤으면 한 번 더 보냅니다.
    }
    stuck = false; save();
  } catch { stuck = news = true; }
  sending = false;
  if (news && route === 'progress' && side === 'teacher') render();
}
