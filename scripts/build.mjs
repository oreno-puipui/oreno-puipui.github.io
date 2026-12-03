import {cp,mkdir,access,readFile} from 'node:fs/promises';
import {APP_VERSION} from '../dist/src/releases.js';
const pkg=JSON.parse(await readFile('package.json','utf8'));
if(pkg.version!==APP_VERSION)throw new Error('package.json と src/releases.ts のバージョンが一致しません。');
await mkdir('dist',{recursive:true});
await cp('public','dist',{recursive:true});
const base='node_modules/pdfjs-dist';
await access(`${base}/build/pdf.mjs`);
await mkdir('dist/vendor/pdfjs',{recursive:true});
for(const name of ['pdf.mjs','pdf.worker.mjs']) await cp(`${base}/build/${name}`,`dist/vendor/pdfjs/${name}`);
for(const name of ['cmaps','standard_fonts','wasm','LICENSE']) await cp(`${base}/${name}`,`dist/vendor/pdfjs/${name}`,{recursive:true});
console.log('Build complete: dist/');

// Bundle only Firebase entry; preserve PDF.js relative paths and existing modules.
const {build}=await import('esbuild');
const result=await build({entryPoints:['src/cloud.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',define:{__PUI_E2E__:'false'},minify:true,write:false});
await (await import('node:fs/promises')).writeFile('dist/src/cloud.js',result.outputFiles[0].contents);
