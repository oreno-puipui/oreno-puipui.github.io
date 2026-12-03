/** Newest first. Update package.json together with the first entry. */
export interface Release { readonly version:string; readonly date:string; readonly changes:readonly string[] }
export const RELEASES:readonly [Release,...Release[]]=[
  {version:'0.1.2',date:'2026-12-02',changes:['ヘッダーをコンパクトに調整。','アプリ名・バージョン表示を設定画面の最下部に集約し、バージョン履歴を追加。']},
  {version:'0.1.1',date:'2026-12-02',changes:['アプリ名をプイプイウォレットに変更し、モルモットのアイコンを採用。','権限切り替え・取り込み対象選択を廃止し、取引先ルールの絞り込みを簡略化。']},
  {version:'0.1.0',date:'2026-12-02',changes:['フロントエンド初期確認版。楽天カード明細取り込み、食費集計、年間分析、取引先ルールを実装。']},
];
export const APP_VERSION=RELEASES[0].version;
