# PuiPuiWallet 開発指針

## 責務・構成

- 楽天カードの食費精算を登録済みメンバーで共有するスマホ優先Webアプリ。`public/` は画面とアイコン、`src/main.ts` はUI、`src/cloud.ts` は認証・Firestore、`src/model.ts` は型・分類・集計、`src/parser.ts` / `src/pdf.ts` は明細解析、`src/releases.ts` は公開履歴。`firestore.rules` はアクセス制御、`scripts/` / `tests/` はビルド・監査・検証。

## 維持すべき仕様

- Firebase Authenticationのメール/パスワードとFirestoreを使用。`members/{uid}` の登録済みメンバー（member、旧admin/viewer）全員が全明細・設定を読み書きできる。権限はConsoleでのみ管理し、クライアントからのメンバー変更や未登録者のデータアクセスを許可しない。`browserLocalPersistence` は認証状態のみ。Firestore永続キャッシュ、Service Worker、独自暗号化は現行仕様にない。
- PDF原本はローカル解析のみで送信・保存しない。全取引を解析し、確認できない金額・形式・行数は保存しない。同一PDFは変更なし、同月の別明細は置換。還元率は取込時の値を保持し、同月差替で維持する。完全一致の分類を優先し、旧前方一致は最長一致を維持。未設定は対象外。分類と還元率は独立保存し、分類保存で過去集計を更新する。未登録月は平均から除外する。
- `settings/general` に設定とrevision、`statements/{YYYY-MM}` に全取引、`summaries/{YYYY-MM}` に食費集計を保存。明細・集計・設定世代をトランザクションで更新し、世代競合時は中断して最新状態で再操作する。分類変更は全月集計も同時更新。保存形式・既存文書との互換性を守り、Consoleで明細・集計を手動更新しない。権限拒否や形式異常を空データ扱いしない。
- 読込エラーは既存の1秒・3秒再試行と条件付き1回再読込を維持し、オフラインは接続復帰を待つ。未保存変更・処理中は再読込しない。スマホ優先の既存UI、ナイトモード等の実装済み共通部品を尊重し、不要な説明・確認・通信を増やさない。

## 管理者向け設定

- 本番FirebaseプロジェクトのAuthenticationとFirestoreをConsoleで管理。先に本番モードのDBと`firestore.rules`を反映し、登録済みユーザーの`members/{UID}`に`role: member`を設定。公開・開発先の承認済みドメインとAPIキーのサービス制限を確認し、可能ならアプリ外のサインアップも無効化。利用停止時はメンバー文書を削除し必要に応じAuthを無効化する。Rulesの反映は管理者が対象を確認して実行し、通常の文書変更で再デプロイしない。旧手順はREADMEの固定コミットを参照。
- `src/cloud.ts` のWeb設定は公開構成値。Gitleaks例外は現行Firebase公開APIキーの限定例外のみ。管理用秘密鍵、サービスアカウント、UID、実明細や個人情報をGitに入れない。Firebase Hosting/Storage/Functions/Analyticsは使用しない。

## 開発・公開

- Node.js 24.15以上（24系）、npm。`npm ci`、`npm run check`、`npm test`、`npm run build`、`npm run dev`（5400）。RulesテストはJava 21以上で`npm run test:rules`、E2Eは正式ビルド後、Python仮想環境にplaywright==1.57.0、reportlab==4.4.9とChromiumを用意して`npm run test:e2e`。Auth/Firestoreはdemoプロジェクト（9199/8787）と合成データのみ。本番環境や利用者のブラウザを勝手に操作しない。
- `.github/workflows/pages.yml` の監査、`scripts/audit-publication.mjs`、Gitleaks、依存監査、独立runnerの配信ビルドを維持。アプリ変更は関連検証を行い、文書のみの変更はローカルのアプリビルド・回帰・E2Eを不要とする。必須CIは迂回しない。公開単位の版番号は`package.json`、lockfile、`src/releases.ts`を同期し、文書のみなら変更しない。変更対象を明示してコミットし、PR・マージ後にmain同期と作業ブランチ整理を行う。

## 期限付き依存監査例外（2026-12-17 00:00 JST失効）

- 2026-12-03に承認された例外は、PR #1のlockfile SHA-256と一致する場合だけ、`@grpc/grpc-js@1.9.16`、`tar@7.5.24` の既知GHSAおよび指定されたFirebase依存連鎖のHighに限定する。Critical、未知のHigh、形式/通信異常、lock変更、期限切れは停止。詳細の正本は `scripts/audit-dependencies.mjs`。期限延長や除外拡大は行わない。
- esbuildのbrowser metafileでNode専用依存が配信物に含まれないことを検証し、PDF.js原本一致検査を維持する。CIはnpm lifecycle scriptsを実行せず、エミュレーターは合成データのみ。配信物は別runnerで再生成・監査する。Node側CLI・gRPC自体の脆弱性は残存し、公式修正版導入後に例外を削除する。詳細な承認根拠・CI記録・参照先はREADMEの固定コミットに保存されている。
