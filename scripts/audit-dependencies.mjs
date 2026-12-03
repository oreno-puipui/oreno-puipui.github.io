import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Temporary risk acceptance, reviewed 2026-12-03. See README.
const LOCK = '20f4957fda1426de33e6fa1719293162c4603ad9ac848e845ba18ce52c410af8';
const EXPIRES = Date.parse('2026-12-17T00:00:00+09:00');
const direct = {
  '@grpc/grpc-js': new Set(['GHSA-m9gg-hp2v-232j','GHSA-f596-whhp-79r4']),
  tar: new Set(['GHSA-25mm-r35j-6hgm','GHSA-mhqm-9wj8-w7r4','GHSA-jmj2-9c5q-vw73','GHSA-hqgx-p3r3-2cfg','GHSA-gvrf-jx37-rjv5','GHSA-6wwr-g865-f46r','GHSA-4pf9-5fpx-xmr6','GHSA-3wwj-8j6r-q339','GHSA-98v3-7xjr-fg83','GHSA-wpwg-r92p-fjjh','GHSA-rgjp-p5j7-w36x','GHSA-qv2w-fc3h-pm27','GHSA-p96f-8xj2-g85p','GHSA-mpg7-vg3p-wc3m','GHSA-ffhw-4r4q-5cwv','GHSA-7c32-79xj-j3jp','GHSA-72fp-85cc-g945','GHSA-xm6h-2993-3ch9','GHSA-9hmx-4f52-v64x'])
};
const chains = {
  '@firebase/firestore': ['@grpc/grpc-js'],
  '@firebase/firestore-compat': ['@firebase/firestore'],
  firebase: ['@firebase/firestore','@firebase/firestore-compat'],
  '@firebase/rules-unit-testing': ['firebase']
};
const severities = ['info','low','moderate','high','critical'];
const fail = message => { throw Error(message); };
export function evaluate(report, lockBytes, now = Date.now()) {
  if (!report || report.error || report.auditReportVersion !== 2 || !report.vulnerabilities || !report.metadata?.vulnerabilities) fail('npm audit report missing or invalid');
  const findings = report.vulnerabilities;
  const counts = Object.fromEntries(severities.map(s => [s,0]));
  for (const [name, v] of Object.entries(findings)) {
    if (!v || v.name !== name || !severities.includes(v.severity) || !Array.isArray(v.via) || !v.via.length || !Array.isArray(v.nodes) || !v.nodes.length) fail(`Invalid audit entry: ${name}`);
    counts[v.severity]++;
  }
  for (const s of severities) if (counts[s] !== report.metadata.vulnerabilities[s]) fail(`Audit count mismatch: ${s}`);
  if (Object.values(counts).reduce((a,b)=>a+b,0) !== report.metadata.vulnerabilities.total) fail('Audit total mismatch');
  if (counts.critical) fail('Critical vulnerabilities are never exempt');
  if (!counts.high) return [];
  if (now >= EXPIRES) fail('Temporary dependency exceptions expired (2026-12-17 JST)');
  if (createHash('sha256').update(lockBytes).digest('hex') !== LOCK) fail('Lockfile changed; dependency exceptions require a fresh review');
  const packages = JSON.parse(lockBytes).packages;
  const accepted = new Set();
  const visit = (name, stack = new Set()) => {
    if (accepted.has(name)) return;
    if (stack.has(name)) fail(`Unexpected audit dependency cycle: ${name}`);
    const v = findings[name];
    if (!v || v.severity !== 'high' || (!Object.hasOwn(direct,name) && !Object.hasOwn(chains,name))) fail(`Unreviewed high dependency: ${name}`);
    // All reviewed affected packages were top-level nodes in the exact PR lockfile.
    if (v.nodes.length !== 1 || v.nodes[0] !== `node_modules/${name}` || !packages[v.nodes[0]]) fail(`Unexpected affected installation: ${name}`);
    const next = new Set([...stack,name]);
    for (const via of v.via) {
      if (typeof via === 'string') {
        if (!Object.hasOwn(chains,name) || !chains[name].includes(via)) fail(`Unreviewed dependency chain: ${name} -> ${via}`);
        visit(via,next);
      } else {
        const id = typeof via?.url === 'string' ? /^https:\/\/github\.com\/advisories\/(GHSA-[\w-]+)$/.exec(via.url)?.[1] : undefined;
        if (!Object.hasOwn(direct,name) || via?.name !== name || !severities.includes(via.severity) || via.severity === 'critical' || !direct[name].has(id)) fail(`Unreviewed advisory: ${name} ${via?.url ?? ''}`);
      }
    }
    if (Object.hasOwn(direct,name) && !v.via.some(a=>typeof a==='object' && a?.severity==='high')) fail(`Missing high advisory: ${name}`);
    accepted.add(name);
  };
  for (const [name,v] of Object.entries(findings)) if (v.severity === 'high') visit(name);
  return [...accepted].sort();
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = spawnSync('npm',['audit','--json','--audit-level=high'],{encoding:'utf8',maxBuffer:16*1024*1024,timeout:120000});
    if (result.error || ![0,1].includes(result.status)) fail(`npm audit failed: ${result.error?.message ?? result.status}`);
    if (result.stderr) process.stderr.write(result.stderr);
    const report = JSON.parse(result.stdout);
    const accepted = evaluate(report,readFileSync('package-lock.json'));
    if ((result.status === 1) !== (accepted.length > 0)) fail('npm audit exit status does not match report');
    console.log(JSON.stringify(report,null,2));
    if (accepted.length) console.warn('[SECURITY] Temporary, lock-bound exceptions (expire 2026-12-17 JST): '+accepted.join(', '));
    console.log('[SECURITY] Dependency audit policy passed. Browser bundle exclusion is separately enforced by build.');
  } catch(e) { console.error('[SECURITY] '+e.message); process.exitCode=1; }
}
