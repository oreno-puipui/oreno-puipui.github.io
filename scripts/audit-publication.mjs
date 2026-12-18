import { execFileSync } from 'node:child_process';
import {
  readdirSync, lstatSync, readFileSync
} from 'node:fs';
import { join } from 'node:path';

const fail = message => {
  console.error(`[SECURITY] ${message}`);
  process.exitCode = 1;
};

const files = [...new Set(execFileSync(
  'git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
  { encoding: 'utf8' }
).split('\0').filter(Boolean))];

const allowed = [
  /^\.gitignore$/,
  /^\.gitleaks\.toml$/,
  /^README\.md$/,
  /^AGENTS\.md$/,
  /^LICENSE(?:\.md)?$/,
  /^package(?:-lock)?\.json$/,
  /^tsconfig\.json$/,
  /^setup\.sh$/,
  /^firebase\.json$/,
  /^firestore\.rules$/,
  /^\.github\/workflows\/[\w.-]+\.ya?ml$/,
  /^\.github\/dependabot\.ya?ml$/,
  /^public\/[\w./-]+\.(html|css|svg|ico|webmanifest)$/,
  /^public\/(app-icon-(192|512|maskable)|apple-touch-icon)\.png$/,
  /^src\/[\w./-]+\.ts$/,
  /^scripts\/[\w./-]+\.(mjs|js|sh|py)$/,
  /^tests\/[\w./-]+\.(mjs|js|ts)$/
];

for (const file of files) {
  if (!allowed.some(rule => rule.test(file))) {
    fail(`Unapproved source file: ${file}`);
  }
  if (lstatSync(file).isSymbolicLink()) {
    fail(`Symbolic link: ${file}`);
  }
}

if (process.argv.includes('--dist')) {
  const expected = new Set(
    files.filter(f => f.startsWith('public/'))
      .map(f => f.slice(7))
  );

  for (const f of files) {
    if (/^src\/.*\.ts$/.test(f) && !f.endsWith('.d.ts')) {
      expected.add(f.replace(/\.ts$/, '.js'));
    }
  }

  function walk(dir, prefix = '') {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const relative = prefix + name;
      const stat = lstatSync(full);

      if (stat.isSymbolicLink()) {
        fail(`Symbolic link in dist: ${relative}`);
        continue;
      }

      if (stat.isDirectory()) {
        walk(full, relative + '/');
        continue;
      }

      if (!stat.isFile()) {
        fail(`Unexpected file type: ${relative}`);
        continue;
      }

      if (relative.startsWith('vendor/pdfjs/')) {
        const name = relative.slice('vendor/pdfjs/'.length);

        if (!/^(pdf\.mjs|pdf\.worker\.mjs|LICENSE|(?:cmaps|standard_fonts|wasm)\/[\w./-]+)$/.test(name)) {
          fail(`Unexpected PDF.js asset: ${relative}`);
          continue;
        }

        const upstream = join(
          'node_modules/pdfjs-dist',
          name === 'pdf.mjs' || name === 'pdf.worker.mjs'
            ? 'build/' + name
            : name
        );

        try {
          if (lstatSync(upstream).isSymbolicLink() ||
              !readFileSync(full).equals(readFileSync(upstream))) {
            fail(`Modified PDF.js asset: ${relative}`);
          }
        } catch {
          fail(`Unknown PDF.js asset: ${relative}`);
        }

      } else if (!expected.delete(relative)) {
        fail(`Unexpected published file: ${relative}`);
      } else if (files.includes('public/' + relative)) {
        if (!readFileSync(full).equals(
          readFileSync('public/' + relative)
        )) {
          fail(`Modified static asset: ${relative}`);
        }
      }
    }
  }

  walk('dist');
  const cloud = readFileSync('dist/src/cloud.js', 'utf8');
  if (/demo-puipui-wallet|fake-api-key|127\.0\.0\.1:(9199|8787)/.test(cloud)) fail('Emulator configuration in public bundle');

  for (const missing of expected) {
    fail(`Missing published file: ${missing}`);
  }

  for (const required of ['pdf.mjs', 'pdf.worker.mjs']) {
    const p = join('dist/vendor/pdfjs', required);
    try {
      if (!lstatSync(p).isFile()) fail(`Missing ${p}`);
    } catch {
      fail(`Missing ${p}`);
    }
  }
}

if (!process.exitCode) {
  console.log('[SECURITY] Publication audit passed.');
}
