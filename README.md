<div align="center">
  <img src="public/app-icon-192.png" alt="プイプイウォレット" width="112" />
  <h1>プイプイウォレット · PuiPuiWallet</h1>
  <p>家族の食費を、プイっとひとまとめ。</p>
  <p>
    <img src="https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Firebase-dd8300?logo=firebase&logoColor=white" alt="Firebase" />
    <img src="https://img.shields.io/badge/GitHub%20Pages-475569?logo=github&logoColor=white" alt="GitHub Pages" />
    <img src="https://img.shields.io/badge/PWA-5a4aa8" alt="PWA" />
  </p>
  <a href="https://oreno-puipui.github.io/"><img src="https://img.shields.io/badge/アプリを開く-PuiPuiWallet-b77947?style=for-the-badge" alt="アプリを開く" /></a>
  <p><a href="#主な機能">主な機能</a> · <a href="#初期設定">初期設定</a> · <a href="#プライバシー">プライバシー</a></p>
</div>

---

## 概要

プイプイウォレットは、楽天カードの確定明細から食費を集計し、家族で精算するためのスマートフォン向けWebアプリです。登録済みのメンバーが同じ明細と設定を共有できます。

## 主な機能

| 機能 | 内容 |
| :--- | :--- |
| 明細取り込み | 楽天カードの確定PDFを端末内で解析 |
| 食費の分類 | 取引先ごとに食費・対象外を設定し、過去の明細も再集計 |
| 月別・年間分析 | 食費合計、店舗別集計、年間推移を確認 |
| ポイント計算 | 食費分とカード全体の概算還元額を確認 |
| 家族で共有 | 登録済みメンバーが明細と設定を共同管理 |
| ホーム画面 | 対応ブラウザからアプリとして追加 |

## 初期設定

管理者がFirebase AuthenticationとFirestoreのアクセス権限を設定したうえで、登録済みのアカウントでログインします。公開先にアクセスできても、未登録の利用者はデータを閲覧できません。一般向けの新規アカウント登録は提供していません。

## プライバシー

PDF原本は端末内で解析し、アップロード・保存しません。食費以外も含む解析済みの全取引と設定はFirestoreに保存され、登録済みメンバー全員が閲覧・編集できます。アプリ独自の暗号化は行いません。Firestoreの永続オフラインキャッシュは使用せず、データの取得・保存にはインターネット接続が必要です。

## 技術構成

HTML / CSS / TypeScript · Firebase Authentication / Cloud Firestore · PDF.js · GitHub Pages

Node.js 24.15以上（24系）とnpmを使用します。

```bash
npm ci
npm run build
npm run dev
```

[http://localhost:5400/](http://localhost:5400/) で起動します。ローカル起動時も通常のアプリは本番Firebaseに接続するため、実データの操作に注意してください。開発・管理者向け設定、依存監査の期限付き例外は [AGENTS.md](AGENTS.md) を参照してください。

従来の詳細な技術仕様・開発記録は [整理前のREADME](https://github.com/oreno-puipui/oreno-puipui.github.io/blob/f4b47f37d48d42e145713234158a9f080322383c/README.md) を参照できます。

---

<div align="center">
  <sub>PuiPuiWallet · Personal Web Project · 2026</sub>
</div>
