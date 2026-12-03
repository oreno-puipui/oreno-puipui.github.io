import {initializeApp} from 'firebase/app';
import {initializeAuth,browserLocalPersistence,onAuthStateChanged,signInWithEmailAndPassword,signOut,connectAuthEmulator,type User,type Auth} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,collection,getDocFromServer,getDocsFromServer,onSnapshot,runTransaction,type Firestore,type Unsubscribe} from 'firebase/firestore';
import {summarize,type State,type Summary,type Statement,type Rule} from './model.js';
// Public Firebase Web configuration, not an administrator credential.
const config={apiKey:'AIzaSyAEMrMAu8FVQtZk2Pk8ajofYYHervjfBWA',authDomain:'puipui-wallet.firebaseapp.com',projectId:'puipui-wallet',appId:'1:1021301968410:web:181d1c2bfcd78d9c238ba3',messagingSenderId:'1021301968410',storageBucket:'puipui-wallet.firebasestorage.app'};
// Replaced only by the isolated E2E build. The public build always uses false.
declare const __PUI_E2E__:boolean;
export type Role='member';
export type ConnectionStage='auth'|'role'|'data';
export function connectionFailure(stage:ConnectionStage,error:unknown):string {
 const labels={auth:'ログイン状態の確認',role:'ユーザー権限の取得',data:'保存データの読み込み'};
 const raw=typeof error==='object'&&error!==null&&'code' in error?error.code:undefined;
 const allowed=['permission-denied','unauthenticated','unavailable','deadline-exceeded','failed-precondition','resource-exhausted','cancelled','internal','auth/network-request-failed','auth/invalid-api-key','auth/operation-not-allowed','auth/web-storage-unsupported','timeout'];
 const code=typeof raw==='string'&&allowed.includes(raw)?raw:'unknown';
 const reason=code==='permission-denied'?'サーバーがアクセスを拒否しました。':code==='timeout'||code==='deadline-exceeded'?'通信が時間内に完了しませんでした。':code==='unavailable'||code==='auth/network-request-failed'?'サーバーと通信できませんでした。':code==='unauthenticated'?'認証状態を確認できませんでした。':'処理を完了できませんでした。';
 return `${labels[stage]}に失敗しました。${reason}（${stage}: ${code}）`;
}

// Only transient read errors are retried; authorization and malformed data fail closed.
export function isRetryableReadError(error:unknown):boolean {
 if(error instanceof ConflictError)return true;
 const code=typeof error==='object'&&error!==null&&'code' in error?error.code:undefined;
 return typeof code==='string'&&['unavailable','deadline-exceeded','cancelled','internal','timeout'].includes(code);
}

export interface ViewSummary extends Omit<Summary,'total'|'rows'> {rows:Omit<Statement['rows'][number],'line'>[]}
export interface Snapshot {state:State;revision:number;summaries:ViewSummary[]}
export class ConflictError extends Error {constructor(){super('別の端末でデータが更新されました。最新データを確認してから再操作してください。')}}
export function publicSummary(s:Statement,rules:Rule[]):ViewSummary {const {month,foodTotal,points,allPoints,rows,merchants}=summarize(s,rules);return {month,foodTotal,points,allPoints,rows:rows.map(({date,merchant,amount})=>({date,merchant,amount})),merchants}}
const settingsRef=(d:Firestore)=>doc(d,'settings','general');
function decodeSettings(data:Record<string,unknown>|undefined){if(!data)return {revision:0,rules:[],rate:1};const {revision,rules,rate}=data;if(!Number.isSafeInteger(revision)||Number(revision)<1||!Array.isArray(rules)||typeof rate!=='number'||!Number.isFinite(rate)||rate<0||rate>100)throw Error('保存データの形式が正しくありません。');return {revision:Number(revision),rules:rules as Rule[],rate}}
export class FirestoreRepository {
 constructor(private readonly database:Firestore){}
 async load():Promise<Snapshot>{for(let attempt=0;attempt<3;attempt++){const before=decodeSettings((await getDocFromServer(settingsRef(this.database))).data());const docs=await getDocsFromServer(collection(this.database,'statements'));const after=decodeSettings((await getDocFromServer(settingsRef(this.database))).data());if(before.revision!==after.revision)continue;const state:State={statements:Object.fromEntries(docs.docs.map(d=>[d.id,d.data() as Statement])),rules:before.rules,settings:{rate:before.rate}};return {state,revision:before.revision,summaries:Object.values(state.statements).map(s=>publicSummary(s,state.rules))}}throw new ConflictError()}
 async replace(previous:State,next:State,expected:number):Promise<number>{const d=this.database;const revision=expected+1;const changedRules=JSON.stringify(previous.rules)!==JSON.stringify(next.rules);const months=new Set([...Object.keys(previous.statements),...Object.keys(next.statements)]);const changes=[...months].filter(m=>changedRules||JSON.stringify(previous.statements[m])!==JSON.stringify(next.statements[m]));if(changes.length>249)throw Error('一度に更新できる月数を超えています。');await runTransaction(d,async tx=>{const current=decodeSettings((await tx.get(settingsRef(d))).data());if(current.revision!==expected)throw new ConflictError();for(const m of changes){const statement=next.statements[m];const sr=doc(d,'statements',m),pr=doc(d,'summaries',m);if(statement){if(JSON.stringify(previous.statements[m])!==JSON.stringify(statement))tx.set(sr,statement);tx.set(pr,publicSummary(statement,next.rules))}else{tx.delete(sr);tx.delete(pr)}}tx.set(settingsRef(d),{revision,rules:next.rules,rate:next.settings.rate})});return revision}
 watchMember(receive:(snapshot:Snapshot)=>void,fail:(error:unknown)=>void):Unsubscribe{let seq=0;const stop=onSnapshot(settingsRef(this.database),{includeMetadataChanges:true},s=>{if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;const n=++seq;void this.load().then(data=>{if(n===seq)receive(data)}).catch(error=>{if(n===seq)fail(error)})},error=>{++seq;fail(error)});return()=>{++seq;stop()}}
}
let auth:Auth,db:Firestore;
export let repository:FirestoreRepository;
export async function startAuth(receive:(user:User|null)=>void,fail:(error:unknown)=>void){
 const app=initializeApp(typeof __PUI_E2E__!=='undefined'&&__PUI_E2E__?{...config,apiKey:'fake-api-key',projectId:'demo-puipui-wallet'}:config);
 auth=initializeAuth(app,{persistence:browserLocalPersistence});db=getFirestore(app);
 if(typeof __PUI_E2E__!=='undefined'&&__PUI_E2E__){connectAuthEmulator(auth,'http://127.0.0.1:9199',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8787)}
 repository=new FirestoreRepository(db);
 return onAuthStateChanged(auth,receive,fail);
}
export const login=(email:string,password:string)=>signInWithEmailAndPassword(auth,email,password);
export const logout=()=>signOut(auth);
export function watchRole(uid:string,receive:(role:Role|null)=>void,fail:(error:unknown)=>void):Unsubscribe{return onSnapshot(doc(db,'members',uid),{includeMetadataChanges:true},s=>{if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;const role=s.data()?.role;receive(role==='member'||role==='admin'||role==='viewer'?'member':null)},fail)}
