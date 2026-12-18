/** Newest first. Update package.json together with the first entry. */
export interface Release { readonly version:string; readonly date:string; readonly changes:readonly string[] }
export const RELEASES:readonly [Release,...Release[]]=[
  {version:'1.0.3',date:'2026-12-18',changes:['Firebaseの依存関係と検証環境を更新。']},
  {version:'1.0.2',date:'2026-12-03',changes:['ポイント還元率と取引先ルールの保存操作を分離。']},
  {version:'1.0.1',date:'2026-12-03',changes:['一時的な保存データ読込エラーの自動再試行・自動復旧に対応。']},
  {version:'1.0.0',date:'2026-12-03',changes:['Firebase認証とクラウド保存を追加。','登録済みの家族全員で明細・設定を共同管理。','複数端末間の同期と競合検知に対応。','取引先の食費・対象外分類を簡素化し、過去分も再集計。','ホーム画面へのインストールに対応し、アイコンと画面表示を刷新。']},
  {version:'0.1.2',date:'2026-12-02',changes:['ヘッダーをコンパクトに調整。','アプリ名・バージョン表示を設定画面の最下部に集約し、バージョン履歴を追加。']},
  {version:'0.1.1',date:'2026-12-02',changes:['アプリ名をプイプイウォレットに変更し、モルモットのアイコンを採用。','権限切り替え・取り込み対象選択を廃止し、取引先ルールの絞り込みを簡略化。']},
  {version:'0.1.0',date:'2026-12-02',changes:['フロントエンド初期確認版。楽天カード明細取り込み、食費集計、年間分析、取引先ルールを実装。']},
];
export const APP_VERSION=RELEASES[0].version;
