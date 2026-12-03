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
const result=await build({entryPoints:['src/cloud.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',define:{__PUI_E2E__:'false'},minify:true,write:false,metafile:true});
// Node-only dependency exceptions must never enter the browser artifact.
const forbidden=/(?:^|\/)node_modules\/(?:@grpc\/grpc-js|tar|firebase-tools|@firebase\/rules-unit-testing)(?:\/|$)/;
const inputs=Object.keys(result.metafile.inputs);
if(inputs.some(p=>forbidden.test(p.replaceAll('\\','/'))||/\.node\.(?:cjs\.)?(?:js|mjs)$/.test(p)))throw Error('Node-only dependency in browser build');
if(Object.values(result.metafile.outputs).some(o=>o.imports.some(i=>i.external)))throw Error('Unexpected external browser dependency');
console.log(`[SECURITY] Browser bundle dependency audit passed (${inputs.length} inputs).`);
await (await import('node:fs/promises')).writeFile('dist/src/cloud.js',result.outputFiles[0].contents);
