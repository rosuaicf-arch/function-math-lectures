'use strict';
// 자료 파일 저장·암호화·자동 백업. Electron 없이도 시험할 수 있게 따로 둔다.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const KEEP = 60, DAY = /^\d{4}-\d\d-\d\d$/;
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const derive = (pw, salt) => crypto.scryptSync(pw.normalize('NFC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
const seal = (text, k) => {
  if (!k) return text;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k.key, iv), data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return JSON.stringify({ enc: 1, salt: k.salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') });
};
const unseal = (o, key) => {
  const b = s => Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', key, b(o.iv));
  d.setAuthTag(b(o.tag)); return Buffer.concat([d.update(b(o.data)), d.final()]).toString('utf8');
};
const write = (file, text) => { // 쓰다가 꺼져도 원래 파일이 남도록 새 파일에 쓰고 바꿔치기
  const tmp = file + '.tmp', fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
};
class Store {
  constructor(dir) {
    this.dir = dir; this.file = path.join(dir, 'data.json'); this.bdir = path.join(dir, '자동백업');
    this.k = null; this.enc = false; this.ready = false; this.pending = null; this.gen = 0; this.bakAt = 0; this.busy = null;
    fs.mkdirSync(this.bdir, { recursive: true });
  }
  days() { return fs.readdirSync(this.bdir).filter(f => f.endsWith('.json') && DAY.test(f.slice(0, -5))).map(f => f.slice(0, -5)).sort().reverse(); }
  bfile(d) { if (!DAY.test(d)) throw new Error('날짜가 올바르지 않습니다.'); return path.join(this.bdir, d + '.json'); }
  static parse(text) { const o = JSON.parse(text); if (!o || typeof o !== 'object' || !(o.enc === 1 || o.v === 1)) throw new Error('모양이 다른 파일'); return o; }
  load() {
    this.ready = false; this.k = null; this.enc = false; this.bakAt = 0; this.last = undefined;
    if (!fs.existsSync(this.file) && !this.days().length) { this.ready = true; return { data: null }; }
    let text = null, note = '';
    try { text = fs.readFileSync(this.file, 'utf8'); Store.parse(text); } catch {
      if (fs.existsSync(this.file)) fs.copyFileSync(this.file, path.join(this.dir, `data-손상-${Date.now()}.json`));
      text = null;
      for (const d of this.days()) try { text = fs.readFileSync(this.bfile(d), 'utf8'); Store.parse(text); note = `자료 파일을 읽지 못해 ${d} 자동 백업을 열었습니다.`; break; } catch { text = null; }
      if (text === null) { this.ready = true; return { data: null, note: '자료 파일을 읽지 못했습니다. 손상된 파일은 저장 폴더에 남겨 두었습니다.' }; }
    }
    const o = Store.parse(text);
    if (o.enc) { this.enc = o; return { locked: true, note }; }
    this.ready = true; return { data: text, note };
  }
  unlock(pw) {
    if (!this.enc) return null;
    try { const salt = Buffer.from(this.enc.salt, 'base64'), key = derive(String(pw), salt), text = unseal(this.enc, key); this.k = { key, salt }; this.ready = true; return text; } catch { return null; }
  }
  save(text) { if (this.ready) this.pending = this.last = text; }
  flush() {
    if (this.pending === null || !this.ready) return;
    const out = seal(this.pending, this.k);
    this.gen++; write(this.file, out); write(this.bfile(day()), out); this.pending = null; this.bakAt = Date.now();
    for (const d of this.days().slice(KEEP)) fs.rmSync(this.bfile(d));
  }
  // 평소 저장: 화면이 기다리지 않도록 뒤에서 쓴다. 그 사이 flush()가 끼어들면 늦은 쪽(여기)은 버린다.
  async flushAsync() {
    if (this.busy) return this.busy;
    this.busy = (async () => {
      while (this.pending !== null && this.ready) {
        const text = this.pending, g = ++this.gen, tmp = this.file + '.bg'; this.pending = null;
        try {
          const f = await fs.promises.open(tmp, 'w'); try { await f.writeFile(seal(text, this.k)); await f.sync(); } finally { await f.close(); }
        } catch (e) { if (g === this.gen) this.pending ??= text; throw e; }
        if (g !== this.gen) continue;
        fs.renameSync(tmp, this.file);
        if (Date.now() - this.bakAt > 6e5) { this.bakAt = Date.now(); await fs.promises.copyFile(this.file, this.bfile(day())); }
      }
    })();
    try { await this.busy; } finally { this.busy = null; }
  }
  open(text) { const o = Store.parse(text); if (!o.enc) return text; const salt = Buffer.from(o.salt, 'base64'); if (!this.k || !salt.equals(this.k.salt)) throw new Error('다른 비밀번호로 잠긴 백업입니다.'); return unseal(o, this.k.key); }
  backup(d) { this.finish(); return this.open(fs.readFileSync(this.bfile(d), 'utf8')); }
  // 뒤에서 쓰던 것까지 지금 끝낸다
  finish() { if (this.last !== undefined && this.pending === null && this.busy) this.pending = this.last; this.flush(); }
  setPassword(old, pw) {
    this.finish();
    if (!fs.existsSync(this.file)) return '아직 저장된 자료가 없습니다.';
    if (this.k && !crypto.timingSafeEqual(derive(String(old), this.k.salt), this.k.key)) return '지금 비밀번호가 맞지 않습니다.';
    if (pw && pw.length < 4) return '비밀번호는 4자 이상이어야 합니다.';
    // 먼저 모두 읽어 둔 뒤에 새 열쇠로 다시 쓴다. 읽지 못한 백업은 건드리지 않는다.
    const all = []; for (const f of [this.file, ...this.days().map(d => this.bfile(d))]) try { all.push([f, this.open(fs.readFileSync(f, 'utf8'))]); } catch (e) { if (f === this.file) throw e; }
    const salt = crypto.randomBytes(16), next = pw ? { salt, key: derive(pw, salt) } : null;
    for (const [f, t] of all) write(f, seal(t, next));
    this.k = next; return true;
  }
}
module.exports = { Store };
