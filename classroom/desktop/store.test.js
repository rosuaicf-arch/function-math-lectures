const { Store } = require('./store'), fs = require('fs'), os = require('os'), path = require('path'), A = require('assert');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-')), T = n => JSON.stringify({ v: 1, name: '가나다', n });
let s = new Store(dir); A.equal(s.load().data, null);
s.save(T(1)); s.flush(); A.equal(new Store(dir).load().data, T(1));
fs.writeFileSync(path.join(s.bdir, '2020-01-01.json'), T(0));
A.equal(s.setPassword('', 'abc'), '비밀번호는 4자 이상이어야 합니다.');
A.equal(s.setPassword('', '비밀번호1'), true);
for (const f of [s.file, ...s.days().map(d => s.bfile(d))]) A(!fs.readFileSync(f, 'utf8').includes('가나다'), '평문이 남음');
s = new Store(dir); A(s.load().locked); s.save(T(9)); s.flush(); A.equal(s.unlock('틀림'), null); A.equal(s.unlock('비밀번호1'), T(1));
s.save(T(2)); s.flush(); A.equal(s.backup('2020-01-01'), T(0)); A.throws(() => s.backup('../data'));
A.equal(s.setPassword('틀림', 'xxxx'), '지금 비밀번호가 맞지 않습니다.'); A.equal(s.setPassword('비밀번호1', ''), true);
s = new Store(dir); A.equal(s.load().data, T(2));
fs.writeFileSync(s.file, '{"v":1,"na'); s = new Store(dir); const r = s.load(); A.equal(r.data, T(2)); A(r.note); A(fs.readdirSync(dir).some(f => f.includes('손상')));
for (let i = 0; i < 80; i++) fs.writeFileSync(path.join(s.bdir, `2021-01-${String(i % 28 + 1).padStart(2, '0')}.json`), T(i)), fs.writeFileSync(path.join(s.bdir, `2021-0${2 + i % 4}-${String(i % 28 + 1).padStart(2, '0')}.json`), T(i));
s.save(T(3)); s.flush(); A(s.days().length <= 60); 
(async () => { // 뒤에서 쓰는 저장과 바로 저장이 겹칠 때 새 자료가 이긴다
  s = new Store(dir); s.load();
  for (let i = 0; i < 40; i++) { s.save(T('a' + i)); const w = s.flushAsync(); if (i % 2) await new Promise(r => setTimeout(r, i % 5)); s.save(T('b' + i)); if (i % 3) s.finish(); await w; await s.flushAsync(); A.equal(new Store(dir).load().data, T('b' + i)); }
  s.save(T('c')); const w = s.flushAsync(); s.finish(); A.equal(new Store(dir).load().data, T('c')); await w; A.equal(new Store(dir).load().data, T('c'));
  s.save(T('d')); const w2 = s.flushAsync(); A.equal(s.setPassword('', 'pass1'), true); await w2; const z = new Store(dir); A(z.load().locked); A.equal(z.unlock('pass1'), T('d'));
  fs.rmSync(dir, { recursive: true }); console.log('store ok');
})();
