import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {APP_VERSION,RELEASES} from '../.test-dist/src/releases.js';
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
  assert.match(main,/data-action="release-history"[^>]*aria-haspopup="dialog"/);
  assert.match(html,/<dialog id="release-history"[^>]*aria-labelledby="release-title"/);
  assert.doesNotMatch(main,/<details class="release-history"/);
  assert.match(main,/function showReleases\(\).*?showModal\(\)/s);
  for(const label of ['ホーム','分析','設定']) assert.ok(html.includes(`<span class="nav-label" aria-hidden="true">${label}</span>`));
  assert.match(css,/@media\(max-width:600px\)\{\.nav-label\{display:none\}/);
  assert.match(css,/padding:20px 14px calc\(64px \+ env\(safe-area-inset-bottom\)\)/);
});

test('installable manifest, header and platform icon assets agree',()=>{
  const html=read('public/index.html'),manifest=JSON.parse(read('public/manifest.webmanifest'));
  assert.match(html,/rel="manifest" href="\.\/manifest\.webmanifest"/);
  assert.match(html,/rel="icon" href="\.\/favicon\.svg"/);
  assert.match(html,/rel="apple-touch-icon" href="\.\/apple-touch-icon\.png" sizes="180x180"/);
  assert.equal(manifest.name,'プイプイウォレット');
  assert.equal(manifest.id,'./');assert.equal(manifest.scope,'./');
  assert.equal(manifest.start_url,'./#home');assert.equal(manifest.display,'standalone');
  const expected=[['./app-icon-192.png',192,'any'],['./app-icon-512.png',512,'any'],['./app-icon-maskable.png',512,'maskable']];
  assert.deepEqual(manifest.icons.map(i=>[i.src,Number(i.sizes.split('x')[0]),i.purpose]),expected);
  for(const [src,size] of [...expected,['./apple-touch-icon.png',180]]){
    const png=readFileSync(new URL('../public/'+src,import.meta.url));
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
  }
  assert.ok(manifest.icons.every(i=>i.type==='image/png'));
  assert.doesNotMatch(read('public/favicon.svg'),/<image\b|<script\b|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
});
