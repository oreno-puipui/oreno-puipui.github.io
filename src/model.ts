export type Match='exact'|'prefix';
export interface Transaction {date:string;merchant:string;amount:number;line:number}
export interface Statement {month:string;rows:Transaction[];total:number;hash:string;rate:number;importedAt:string}
export interface Rule {id:string;pattern:string;match:Match;food:boolean}
export interface Settings {rate:number}
export interface State {statements:Record<string,Statement>;rules:Rule[];settings:Settings}
export interface Summary {month:string;total:number;foodTotal:number;points:number;allPoints:number;rows:Transaction[];merchants:{name:string;amount:number;count:number}[]}
export const emptyState=():State=>({statements:{},rules:[],settings:{rate:1}});
export const normalize=(s:string)=>s.normalize('NFKC').replace(/\s+/g,' ').trim();
export const key=(s:string)=>normalize(s).replace(/\s+/g,'').toUpperCase();
export function matchingRule(merchant:string,rules:Rule[]):Rule|undefined {const k=key(merchant);return rules.filter(r=>key(r.pattern)&&(r.match==='exact'?k===key(r.pattern):k.startsWith(key(r.pattern)))).sort((a,b)=>Number(b.match==='exact')-Number(a.match==='exact')||key(b.pattern).length-key(a.pattern).length||a.id.localeCompare(b.id))[0]}
export function ruleErrors(rules:Rule[]):string[]{const seen=new Set<string>();const errors:string[]=[];for(const r of rules){const k=r.match+':'+key(r.pattern);if(!key(r.pattern))errors.push('空のルールは登録できません。');if(seen.has(k))errors.push('一致条件と取引先名が重複しています。');seen.add(k)}return errors}
export function summarize(s:Statement,rules:Rule[]):Summary {const rows=s.rows.filter(r=>matchingRule(r.merchant,rules)?.food);const groups=new Map<string,{name:string;amount:number;count:number}>();for(const r of rows){const name=matchingRule(r.merchant,rules)?.pattern||r.merchant;const k=key(name);const g=groups.get(k)||{name,amount:0,count:0};g.amount+=r.amount;g.count++;groups.set(k,g)}const foodTotal=rows.reduce((a,r)=>a+r.amount,0);return {month:s.month,total:s.total,foodTotal,points:Math.round(foodTotal*s.rate/100),allPoints:Math.round(s.total*s.rate/100),rows,merchants:[...groups.values()].sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name,'ja'))}}
export function discovered(state:State){const out=new Map<string,{name:string;count:number;amount:number}>();for(const s of Object.values(state.statements))for(const r of s.rows){const k=key(r.merchant);const v=out.get(k)||{name:r.merchant,count:0,amount:0};v.count++;v.amount+=r.amount;out.set(k,v)}return [...out.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja'))}
// Unmatched merchants are implicitly excluded. Keep existing exact and prefix rules.
export function classificationItems(state:State,rules:Rule[]){
 const names=new Map(discovered(state).map(m=>[key(m.name),m.name]));
 for(const r of rules)if(r.match==='exact'&&!names.has(key(r.pattern)))names.set(key(r.pattern),r.pattern);
 const items:{name:string;food:boolean;prefixId?:string}[]=[...names.values()].map(name=>({name,food:matchingRule(name,rules)?.food??false}));
 for(const r of rules)if(r.match==='prefix')items.push({name:r.pattern,food:r.food,prefixId:r.id});
 return items.sort((a,b)=>a.name.localeCompare(b.name,'ja')||Number(!!a.prefixId)-Number(!!b.prefixId));
}
export function classifyMerchant(rules:Rule[],name:string,food:boolean,id:string):Rule[]{
 if((matchingRule(name,rules)?.food??false)===food)return rules;
 const exact=rules.find(r=>r.match==='exact'&&key(r.pattern)===key(name));
 return exact?rules.map(r=>r.id===exact.id?{...r,food}:r):[...rules,{id,pattern:name,match:'exact',food}];
}
export const monthNow=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,7);
export const shiftMonth=(m:string,n:number)=>{const [y,mo]=m.split('-').map(Number);return new Date(Date.UTC(y!,mo!-1+n,1)).toISOString().slice(0,7)};
export const yen=(n:number)=>new Intl.NumberFormat('ja-JP').format(n)+'円';
export const monthLabel=(m:string)=>`${m.slice(0,4)}年${Number(m.slice(5))}月`;
