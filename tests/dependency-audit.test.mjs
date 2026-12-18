import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../scripts/audit-dependencies.mjs';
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

test('High findings are rejected even for previously exempt packages and paths',()=>{
 const rejects = findings => assert.throws(()=>evaluate(report(findings)),/High or critical/);
 rejects(fixture());
 for(const [name,v] of Object.entries(fixture())){
   if(v.severity==='high') rejects({[name]:v});
 }
 const tar=fixture().tar;
 tar.nodes=['node_modules/other/node_modules/tar'];
 rejects({tar});
 rejects({other:entry('other',[advisory('other','GHSA-aaaa-bbbb-cccc')])});
});
test('Critical and malformed reports fail while clean and moderate reports pass',()=>{
 const tar=entry('tar',[advisory('tar','GHSA-aaaa-bbbb-cccc','critical')],'critical');
 assert.throws(()=>evaluate(report({tar})),/High or critical/);
 assert.throws(()=>evaluate({error:{summary:'network'}}),/invalid/);
 const r=report(fixture());
 r.metadata.vulnerabilities.high=0;
 assert.throws(()=>evaluate(r),/count mismatch/);
 const f=fixture();
 f.firebase.via=[];
 assert.throws(()=>evaluate(report(f)),/Invalid audit entry/);
 assert.deepEqual(evaluate(report({})),[]);
 assert.deepEqual(evaluate(report({glob:fixture().glob})),[]);
});
