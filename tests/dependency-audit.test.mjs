import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate } from '../scripts/audit-dependencies.mjs';
const lock=readFileSync(new URL('../package-lock.json',import.meta.url));
const now=Date.parse('2026-12-03T00:00:00Z');
const entry=(name,via,severity='high')=>({name,via,severity,nodes:[`node_modules/${name}`]});
const advisory=(name,id,severity='high')=>({name,severity,url:`https://github.com/advisories/${id}`});
const fixture=()=>({
 '@grpc/grpc-js':entry('@grpc/grpc-js',[advisory('@grpc/grpc-js','GHSA-m9gg-hp2v-232j'),advisory('@grpc/grpc-js','GHSA-f596-whhp-79r4')]),
 '@firebase/firestore':entry('@firebase/firestore',['@grpc/grpc-js']),
 '@firebase/firestore-compat':entry('@firebase/firestore-compat',['@firebase/firestore']),
 firebase:entry('firebase',['@firebase/firestore','@firebase/firestore-compat']),
 '@firebase/rules-unit-testing':entry('@firebase/rules-unit-testing',['firebase']),
 tar:entry('tar',[advisory('tar','GHSA-mhqm-9wj8-w7r4'),advisory('tar','GHSA-9hmx-4f52-v64x','moderate')]),
 glob:entry('glob',[advisory('glob','GHSA-3g3m-2fjr-6pw4','moderate')],'moderate')
});
function report(vulnerabilities){const counts={info:0,low:0,moderate:0,high:0,critical:0,total:0};for(const v of Object.values(vulnerabilities)){counts[v.severity]++;counts.total++;}return {auditReportVersion:2,vulnerabilities,metadata:{vulnerabilities:counts}};}
test('dependency audit permits only reviewed High findings, not new advisories or affected paths',()=>{
 const f=fixture();assert.equal(evaluate(report(f),lock,now).length,6);
 f.tar.via.push(advisory('tar','GHSA-aaaa-bbbb-cccc'));assert.throws(()=>evaluate(report(f),lock,now),/Unreviewed advisory/);
 const g=fixture();g.tar.nodes.push('node_modules/other/node_modules/tar');assert.throws(()=>evaluate(report(g),lock,now),/Unexpected affected installation/);
 const h=fixture();h.other=entry('other',[advisory('other','GHSA-aaaa-bbbb-cccc')]);assert.throws(()=>evaluate(report(h),lock,now),/Unreviewed high/);
});
test('dependency audit fails closed on critical, expired, changed lock, malformed report or unknown chain',()=>{
 const f=fixture();f.tar.severity='critical';assert.throws(()=>evaluate(report(f),lock,now),/Critical/);
 assert.throws(()=>evaluate(report(fixture()),lock,Date.parse('2026-12-17T00:00:00+09:00')),/expired/);
 assert.throws(()=>evaluate(report(fixture()),Buffer.concat([lock,Buffer.from('\n')]),now),/Lockfile changed/);
 assert.throws(()=>evaluate({error:{summary:'network'}},lock,now),/invalid/);
 const g=fixture();g.firebase.via.push('glob');assert.throws(()=>evaluate(report(g),lock,now),/Unreviewed dependency chain/);
 const r=report(fixture());r.metadata.vulnerabilities.high=0;assert.throws(()=>evaluate(r,lock,now),/count mismatch/);
 assert.deepEqual(evaluate(report({}),Buffer.from('changed'),Date.parse('2027-01-01')),[]);
});
