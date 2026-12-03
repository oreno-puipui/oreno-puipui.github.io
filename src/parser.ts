// Adapted from the observed Finance Rakuten parser layout; stricter validation; all statement rows are imported.
import {normalize,type Transaction} from './model.js';
export class ImportError extends Error{constructor(message:string,readonly log:string[]){super(message);this.name='ImportError'}}
const amountPattern=/^[-−]?(?:\d+|\d{1,3}(?:,\d{3})+)$/;
function amount(v:string){if(!amountPattern.test(v))return null;const n=Number(v.replace(/,/g,'').replace('−','-'));return Number.isSafeInteger(n)?n:null}
function date(y:string,m:string,d:string){const iso=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;const dt=new Date(iso+'T00:00:00Z');return !Number.isNaN(+dt)&&dt.toISOString().slice(0,10)===iso?iso:null}
export interface Parsed {month:string;rows:Transaction[];total:number;log:string[]}
export function parseRakuten(raw:string):Parsed {
 const lines=raw.replace(/\r\n?/g,'\n').split('\n').map(normalize).filter(Boolean);const log=['[INFO] Rakuten parser / 0.1.1',`[INFO] 抽出行数: ${lines.length}`,'[INFO] 対象: 明細の全取引'];const fail=(m:string):never=>{throw new ImportError(m,[...log,'[ERROR] '+m,'[ABORT] データは変更されていません。'])};
 if(!lines.some(l=>/楽天カード株式会社|楽天カード\([^)]+\)/.test(l)))fail('楽天カードの明細と認識できません。');
 const headers=lines.map((l,i)=>({m:/(20\d{2})年\s*(\d{1,2})月\s*ご請求金額/.exec(l),i})).filter(x=>x.m);const months=[...new Set(headers.map(x=>`${x.m![1]}-${x.m![2]!.padStart(2,'0')}`))];if(months.length!==1||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(months[0]!))fail('請求年月を一意に特定できません。');const month=months[0]!;log.push('[INFO] 請求年月: '+month);
 const h=headers[0]!;const totalText=/ご請求金額\s+([-−\d,]+)円/.exec(lines[h.i]!)?.[1]??lines.slice(h.i+1,h.i+6).map(l=>/^([-−\d,]+)円(?:\s|$)/.exec(l)?.[1]).find(Boolean);const stated=totalText?amount(totalText):null;if(stated===null)fail('請求合計金額を特定できません。');log.push('[INFO] 請求合計: '+stated);
 if(lines.some(l=>/請求金額確定前|お支払金額確定前|現在判明分|ご請求金額確定前/.test(l)))fail('未確定の明細は取り込めません。');
 let columns=0,inTable=false,tableCount=0,candidates=0;const rows:Transaction[]=[];let unknown=0;
 for(let i=0;i<lines.length;i++){const l=lines[i]!;if(/^利用日\s+利用店名/.test(l)){tableCount++;inTable=true;columns=/当月請求額\s+翌月繰越残高/.test(l)?(/当月支払額/.test(l)?6:5):0;if(!columns)fail(`未対応の明細列です（抽出行 ${i+1}）。`);continue}if(inTable&&/^※|^リボのお支払予定|^お支払予定表|^リボのお支払金額/.test(l)){inTable=false;continue}if(!inTable||!/^20\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2}\s/.test(l))continue;candidates++;
 const m=/^(20\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})\s+(.+?)\s+(本人|本会員|家族(?:カード)?|ETC)\*?\s+(?:\d+回払い|リボ払い|分割払い|分割\s*\d+回払い\s*\(\s*\d+回目\s*\)|ボーナス払い)\s+(.+)$/.exec(l);if(!m){unknown++;log.push(`[ERROR] 抽出行 ${i+1}: 利用者・支払方法・金額列が未対応（原文非表示）`);continue}
 const nums=m[6]!.split(/\s+/).map(amount);const dt=date(m[1]!,m[2]!,m[3]!);if(!dt||nums.length!==columns||nums.some(n=>n===null)){unknown++;log.push(`[ERROR] 抽出行 ${i+1}: 日付または数値列が不正（期待 ${columns} 列、実際 ${nums.length} 列）`);continue}rows.push({date:dt,merchant:m[4]!,amount:nums[nums.length-2]!,line:i+1});
 }
 log.push(`[INFO] 表: ${tableCount} / 候補: ${candidates} / 解析成功: ${rows.length}`);if(!tableCount||!rows.length||unknown||rows.length!==candidates)fail('明細行の完全な解析を確認できません。');
 const sum=rows.reduce((s,r)=>s+r.amount,0);log.push('[INFO] 全行の当月請求額合計: '+sum);if(!Number.isSafeInteger(sum)||sum!==stated)fail('解析合計と請求金額が一致しません。ポイント支払い・調整・未対応行等を確認してください。');
 log.push(`[OK] 取引: ${rows.length}件 / 合計: ${sum}円`);return {month,rows,total:sum,log};
}
