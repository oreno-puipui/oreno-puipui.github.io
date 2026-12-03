# プイプイウォレット v1.0.2

楽天カードの食費精算用。HTML / CSS / TypeScript、スマホ優先。Firebase Authentication と Cloud Firestore を使用し、GitHub Pages の静的サイトとして公開します。

## Macで起動・検証

Node.js 24.15以上（24系）、npm、Firestoreエミュレーター用Java 21以上を使用します。`npm ci`、`npm run check`、`npm test`、`npm run build`、`npm run dev`。ブラウザで http://localhost:5400/ を開いてください。終了は Ctrl+C。ポート変更は `PORT=5401 npm run dev`。

- `npm run test:rules`: Firestoreエミュレーターで登録済みメンバー・未認証・未登録者、データの整合性、競合、権限剥奪を検証します。
- `npm run test:e2e`: 先に正式ビルドを実施し、Python仮想環境に `playwright==1.57.0` と `reportlab==4.4.9` をインストールして `python -m playwright install chromium` を実行してください。仮想環境を有効にした状態で実行します。AuthenticationとFirestoreエミュレーター上の架空ユーザー・架空PDFのみを使用し、本番には接続しません。
- `node scripts/audit-publication.mjs --dist`: 公開対象の検査。`npm audit --audit-level=high`、GitleaksのGit履歴およびdist検査もCIで実施します。
- Java/エミュレーターの初回準備にはネットワーク接続が必要です。テストポートはFirestore 8787、Auth 9199を使用します。既存localhost:5400やユーザーのブラウザは操作しません。

## 本番Firebaseの初期設定（公開前）

Firebase Consoleのプロジェクト `puipui-wallet` を使用します。設定・公開は管理者が実施し、アプリに管理用秘密鍵・パスワード・サービスアカウントを含めません。

1. Authenticationのメール/パスワード方式を有効にする。本人と両親の3アカウントをConsoleのUsersで作成する。各UIDを控える（公開リポジトリに記録しない）。
2. Cloud Firestoreのデフォルトデータベースを本番モードで作成する。Firebaseの承認済みドメインに必要な公開先と開発先を設定する。Web APIキーを使用するFirebaseサービスに制限し、別用途のAPIキーと共用しない。サインアップ無効化設定を利用できる場合は、アプリ外からのアカウント作成も無効化する。未登録UIDにはデータアクセス権がない。
3. **先にRulesを反映**する。CLIの認証・対象プロジェクトを確認後、`npx firebase deploy --only firestore:rules --project puipui-wallet` を実行する（またはConsoleへ `firestore.rules` の内容を反映）。データベースを全員に開放しない。
4. ConsoleのFirestoreデータ画面で 各人の `members/{UID}` に文字列フィールド `role: member` を作成する。既存の `admin` と `viewer` も同じメンバー権限として扱うため変更不要。クライアントから権限を書き換えることはできない。アカウントを停止するときは `members` の対象文書を削除し、必要に応じてAuthentication側のユーザーも無効化する。
5. 複数メンバーで認証、取得、編集、同期、ログアウトを確認した後、通常のPR/CIを通して公開する。Firebase Hosting、Storage、Functions、Analyticsは利用しない。

Web設定は `src/cloud.ts` に含む公開構成値です。Firebaseサービス専用の公開APIキーだけをパスと値で限定してGitleaksの除外対象としています。サービスアカウント秘密鍵等には適用されません。

## 操作と保存

- 登録済みメンバーは楽天カードの確定PDFをホームで取り込めます。全取引を解析し、請求年月の画面へ移動します。同一PDFは変更なし、同月の別明細は置換します。原本は端末内で解析し、送信・保存しません。
- 初期状態では食費ルールがなく、全取引が対象外です。全期間の取引先を設定の単一一覧に表示し、食費または対象外を選択します。未設定の取引先は対象外です。取引先ルールの「保存」で過去分も再集計します。保存済みの前方一致ルールは互換性のため一覧に明示して維持し、店舗単位の変更は完全一致で優先します。完全一致を最優先し、前方一致は最長のルールを優先します。全角半角・大小文字・空白を正規化します。
- 還元率は専用の「保存」で独立して更新します。取引先ルールの「クリア」はルールの未保存変更のみ破棄します。還元率は取込時の値を保持します。同月の差し替えではその月の元の率を維持します。分析は請求年単位で、未登録月を平均から除外し、食費分および対象カード全体の概算還元を表示します。
- 登録済みメンバー全員が明細の追加・差替・削除、分類・還元率の変更を行えます。全取引（食費以外を含む解析済み明細）へのアクセスも可能です。メンバー管理は引き続きConsoleでのみ行います。
- Authenticationの `browserLocalPersistence` でログイン状態のみを保持します。Firestoreの永続オフラインキャッシュは有効にしません。再読み込み時はサーバーから取得します。旧版のメモリデータに永続移行元はありません。旧版タブのデータは必要なら元のPDFから再取込してください。
- 一時的な保存データ読込エラーは1秒・3秒後に自動再試行し、必要なら未保存の設定・処理中の操作がない場合に限りページを1回再読み込みします。オフライン時は接続復帰を待ちます。権限拒否・形式異常は自動復旧の対象外です。
- `settings/general` にルール・還元率と更新世代、`statements/{YYYY-MM}` に全取引、`summaries/{YYYY-MM}` に公開可能な食費行・店舗別集計・還元額のみを保存します。`members/{uid}` は本人の権限参照のみ。全メンバーは同じ読込経路を使用します。既存の集計文書と保存形式は維持します。
- すべての通常の保存・削除はFirestoreトランザクションで明細・集計・設定世代を更新します。保存時に世代が変わっている場合は中断し、最新状態で再操作できます。複数端末はスナップショットを監視します。分類変更時は全月の集計を同一トランザクションで更新します。Firestoreの書き込み/文書サイズ制限を超える場合は変更を行わずエラーにします。Consoleなどからの手動明細・集計更新は通常運用で行わないでください。

## 検証の範囲

架空明細の解析と整合性を検証するテストを用意しています。実際の楽天カードPDFの全レイアウトを網羅していません。金額・行数・形式を確認できない明細は保存せずエラーにします。実PDFは利用者自身がローカルで確認してください。Firebase実環境の認証・ルール反映・公開は別途確認が必要です。

## 構成

- `public/`: HTML/CSS/アイコン
- `src/main.ts`: 画面と操作
- `src/cloud.ts`: 認証・権限・Firestore Repository
- `src/model.ts`: 型・ルール・集計
- `src/parser.ts` / `src/pdf.ts`: 楽天カード解析とローカルPDF抽出
- `src/releases.ts`: バージョン履歴
- `firestore.rules` / `firebase.json`: アクセス制御とエミュレーター設定（Pagesには含めない）
- `scripts/` / `tests/`: ビルド、監査、回帰・Rules・E2E

Firebase SDKはnpm固定版をビルド時にバンドルします。PDF.jsの依存ファイルも同一オリジンで配信し、公開用distは監査済みのものだけを使用します。バージョン変更時はpackage.json、package-lock.json、src/releases.tsの先頭を一致させてください。

## ホーム画面へのインストール（PWA）

対応ブラウザのメニューからインストールできます。Androidは「ホーム画面に追加」または「アプリをインストール」、iOS Safariは共有メニューの「ホーム画面に追加」、Mac Chrome/Edgeはアプリのインストール、Safariは「Dockに追加」を利用します。`manifest.webmanifest` はホーム画面から独立したウィンドウで起動する設定です。アイコンはヘッダー・faviconと同じキャラメルプイの正面顔を使用し、Androidのマスク可能アイコンとApple用アイコンを別途用意しています。実際の起動画面の表示はOS・ブラウザに従います。

インストールにはHTTPSの公開先またはlocalhostを使用します。Service Workerとオフラインキャッシュは導入しません。インストール後もデータの取得・保存にはFirebaseへの接続が必要です。既存の認証・保存・公開方式は変更しません。


### 2026-12-03: 一時的な依存監査例外（2026-12-17 00:00 JST 失効）

CI の npm audit は継続する。PR #1 の `package-lock.json` の SHA-256 が完全一致する場合に限り、実際の CI #47047997716 で確認した `@grpc/grpc-js@1.9.16` と `tar@7.5.24` の既知 GHSA、および明示した Firebase 依存連鎖のみ High の例外とする。Critical、未知の High、監査通信・形式エラー、lock 変更、期限切れは停止する。Moderate の扱いは従来と同じ。

- `esbuild` の browser metafile で該当 Node 専用パッケージが含まれないことを毎回確認する。PDF.js 配信物は既存の原本一致検査を維持。
- CI は npm lifecycle scripts を実行しない。Firestore/認証テストは localhost の demo project と合成データのみ。実際の Firebase データや管理認証情報は扱わない。
- Pages 配信物は検証ジョブ終了後の別 runner で再生成し、CLI/エミュレーターを起動せずに監査する。テスト環境での問題が配信物へ波及する可能性を低減する。
- 残存リスク: Node 側の gRPC/CLI の脆弱性自体は未修正。テストツール・依存取得に対するリスクは残る。公式修正版の導入後、例外を削除し通常監査へ戻す。
- 参照: https://github.com/firebase/firebase-js-sdk/pull/10412 と https://github.com/firebase/firebase-tools/issues/11626 。
