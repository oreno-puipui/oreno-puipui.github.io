import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {APP_VERSION,RELEASES} from '../dist/src/releases.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('current version matches package and release history is unique and ordered',()=>{
  assert.equal(APP_VERSION,JSON.parse(read('package.json')).version);
  assert.equal(APP_VERSION,RELEASES[0].version);
  assert.equal(new Set(RELEASES.map(r=>r.version)).size,RELEASES.length);
  for(const [i,r] of RELEASES.entries()){
    assert.match(r.version,/^\d+\.\d+\.\d+$/);
    assert.match(r.date,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(r.changes.length&&r.changes.every(c=>c.trim()));
    if(i)assert.ok(RELEASES[i-1].version.localeCompare(r.version,'en',{numeric:true})>0);
  }
});
test('release info is rendered only by settings and shared footer is removed',()=>{
  const html=read('public/index.html'),main=read('src/main.ts'),css=read('public/style.css');
  assert.doesNotMatch(html,/<footer\b|v\d+\.\d+\.\d+/);
  assert.match(html,/class="brand-icon" src="\.\/favicon\.svg"/);
  assert.equal((main.match(/appInfo\(\)/g)||[]).length,2);
  assert.match(main,/function settings\(\).*?return html\+appInfo\(\)}/s);
  assert.match(css,/padding:20px 14px calc\(90px \+ env\(safe-area-inset-bottom\)\)/);
});
