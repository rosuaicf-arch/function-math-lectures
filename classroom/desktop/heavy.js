'use strict';
// 속도 점검용 가짜 자료: 학생 30명, 1년치. 사용: node heavy.js 폴더
const fs = require('fs'), path = require('path');
const p2 = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const n = new Date(), y = n.getMonth() >= 2 ? n.getFullYear() : n.getFullYear() - 1;
const st = [...Array(30)].map((_, i) => ({ id: 's' + i, no: i + 1, name: '학생' + '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노'[i], sex: i % 2 ? '남' : '여', from: '', to: '', memo: '' }));
const ds = []; for (let d = new Date(y, 2, 2); d <= n; d.setDate(d.getDate() + 1)) if (d.getDay() % 6) ds.push(iso(d));
const att = {}, ev = [], hw = [], notes = [];
ds.forEach((d, i) => { att[d] = { ['s' + i % 30]: { k: '결석', r: '질병', m: '감기', doc: true }, ['s' + (i * 7 + 3) % 30]: { k: '지각', r: '미인정', m: '늦잠', doc: true } };
  if (i % 3 === 0) ev.push({ id: 'e' + i, subj: ['국어', '수학', '사회', '과학'][i % 4], title: '평가 ' + i, date: d, scale: i % 2 ? '4' : 'score', max: 20, rpt: true, alias: '', vals: Object.fromEntries(st.map((s, j) => [s.id, i % 2 ? ['매우잘함', '잘함', '보통'][(i + j) % 3] : (i + j) % 21])) });
  hw.push({ id: 'h' + i, title: '과제 ' + i, type: '과제', date: d, vals: Object.fromEntries(st.map((s, j) => [s.id, (i + j) % 17 ? 'o' : 'x'])) });
  for (let j = 0; j < 6; j++) notes.push({ id: `n${i}-${j}`, sid: 's' + (i + j * 5) % 30, date: d, cat: '학습', text: '모둠 활동에서 친구의 의견을 정리하여 발표하고 질문에 답함.', share: true }); });
const S = { v: 1, demo: false, cls: { school: '점검초', grade: '4', ban: '2', teacher: '점검', start: y + '-03-02', sem2: y + '-08-24', end: (y + 1) + '-02-28', trip: 20, limit: 500 }, closed: [{ id: 'c', a: y + '-07-25', b: y + '-08-23', n: '여름방학' }], open: [], st, att, ev, hw, notes, rep: {}, life: {}, lastBackup: iso(n), sec: { att: 1, ev: 1, hw: 1, note: 1 } };
if (require.main === module) { fs.mkdirSync(process.argv[2], { recursive: true }); fs.writeFileSync(path.join(process.argv[2], 'data.json'), JSON.stringify(S)); console.log((JSON.stringify(S).length / 1024 | 0) + 'KB'); }
module.exports = S;
