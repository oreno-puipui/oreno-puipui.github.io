import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const severities = ['info','low','moderate','high','critical'];
const fail = message => { throw Error(message); };
export function evaluate(report) {
  if (!report || report.error || report.auditReportVersion !== 2 || !report.vulnerabilities || !report.metadata?.vulnerabilities) fail('npm audit report missing or invalid');
  const findings = report.vulnerabilities;
  const counts = Object.fromEntries(severities.map(s => [s,0]));
  for (const [name, v] of Object.entries(findings)) {
    if (!v || v.name !== name || !severities.includes(v.severity) || !Array.isArray(v.via) || !v.via.length || !Array.isArray(v.nodes) || !v.nodes.length) fail(`Invalid audit entry: ${name}`);
    counts[v.severity]++;
  }
  for (const s of severities) if (counts[s] !== report.metadata.vulnerabilities[s]) fail(`Audit count mismatch: ${s}`);
  if (Object.values(counts).reduce((a,b)=>a+b,0) !== report.metadata.vulnerabilities.total) fail('Audit total mismatch');
  if (counts.critical || counts.high) fail('High or critical dependency vulnerabilities');
  return [];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = spawnSync('npm',['audit','--json','--audit-level=high'],{encoding:'utf8',maxBuffer:16*1024*1024,timeout:120000});
    if (result.error || ![0,1].includes(result.status)) fail(`npm audit failed: ${result.error?.message ?? result.status}`);
    if (result.stderr) process.stderr.write(result.stderr);
    const report = JSON.parse(result.stdout);
    console.log(JSON.stringify(report,null,2));
    evaluate(report);
    if (result.status !== 0) fail('npm audit exit status does not match report');
    console.log('[SECURITY] Dependency audit policy passed. Browser bundle exclusion is separately enforced by build.');
  } catch(e) { console.error('[SECURITY] '+e.message); process.exitCode=1; }
}
