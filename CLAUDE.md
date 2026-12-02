# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

従業員用 iPhone アプリ「ワークノート」（別リポジトリ `Ginro540/WorkNote`）の**管理者用アプリ**。仕様は `docs/仕様書.html`、全体の説明は `README.md`。
Firebase プロジェクト `worknote-6dc51`（Spark プラン）を従業員アプリと共有している。

## コマンド

```sh
# Web アプリ（web/）
cd web
npm run dev                 # http://localhost:5173（本番の Firebase につながる）
npm run dev:emulator        # http://127.0.0.1:5174（VITE_EMULATOR=1、エミュレーターにつながる）
npm run build               # tsc -b && vite build → ../firebase/hosting/ に出力
npm run lint                # oxlint
npm test                    # vitest run
npx vitest run src/core/golden.test.ts   # 1ファイルだけ
npx vitest run -t '休暇'                  # テスト名で絞る

# セキュリティルールのテスト（Java が必要。エミュレーターを自動で起動する）
cd firebase/rules-test && npm test

# エミュレーターで動かす（本番に触れない。ログイン admin@example.com / password、UI は :4000）
cd firebase && firebase emulators:start --project demo-worknote
node scripts/seed-emulator.mjs          # テストデータ投入（やり直しも同じ）
cd web && npm run dev:emulator

# 公開
cd firebase && firebase deploy --only hosting
cd firebase && firebase deploy --only firestore:rules
```

デプロイは本番（従業員も使っている）に影響するので、頼まれたときだけ行う。

## 構成の要点

- **web/** — React 19 + TypeScript + Vite（rolldown）+ Mantine + Firebase JS SDK。iPad・Mac・PC のブラウザで使う。
- **ios/** — Web アプリを WKWebView で表示するだけの殻（XcodeGen の `project.yml`、`xcodegen generate` で `.xcodeproj` を作る）。見積書 PDF の作成・共有だけ端末側（`PDFExporter.swift`）。
- **firebase/** — `firestore.rules` は**このリポジトリが正本**（従業員用ルール＋管理者の条件）。従業員アプリ側のルールを反映すると管理者の許可が消える。Firestore のデータ形を変えるときは、ルール・`firebase/rules-test/rules.test.js`・`web/src/data/models.ts` を一緒に直す。従業員アプリにも変更が要るときは `docs/従業員アプリ指示書_*.md` の形で指示書を書く（ルールは管理者側で先に反映してから従業員アプリを公開する順番）。

### web/src

- `core/` — Swift の WorkNoteCore（従業員アプリ）の移植：休憩・実働の計算（`attendance.ts`）、締め日（`closingPeriod.ts`）、日付・JST（`workCalendar.ts`）。**従業員アプリと計算結果が一致することが必須**。`golden.json` は Swift 版で計算した正解データ（`tools/core-golden` で生成、手順は README）で、`golden.test.ts` が照合する。ここを変えるときは Swift 版と同じ挙動を保つ。
- `data/models.ts` — Firestore ドキュメントの型と `parseXxx`（生データ → 型。不正なら null）。
- `data/firestore.ts` — `useQuery` / `useDocument`：`onSnapshot` を購読するフック。`key` 文字列が変わったときだけ購読し直す。オフラインで書いた未送信ドキュメントは `pending` に入る。
- `data/actions.ts` — 管理者の書き込みはすべてここ。`firestore.rules` の管理者の条件に合う形（更新してよいフィールド名など）で書く。差し戻し・修正申請の承認・直接修正などの記録方法は README の「仕様の決め方」の表に従う。従業員の追加は 2つ目の Firebase App（`inMemoryPersistence`）で作り、管理者のログインを切らさない。
- `data/session.tsx` — `AuthProvider`（ログインと `users/{uid}`）と `AdminDataProvider`（従業員・勤務先・設定・休日など全画面で使うデータ）。`App.tsx` の `Gate` が `role === 'admin'` かつ退職していない人だけを通す。
- `pages/` — 画面。ホーム以外は `pages/lazyPages.ts` 経由で遅延読み込みし、ログイン後に `preloadPages()` で先読みする。**新しい画面を足すときは `lazyPages.ts` の `loaders` にも追加**し、`App.tsx` のルートからはそこの export を使う。
- `firebase.ts` — 初期化。Firestore は永続キャッシュ（オフライン対応・複数タブ）。エミュレーター時は `projectId: demo-worknote` とメモリキャッシュ。Storage は画像を見るときだけ `getStorageModule()` で動的 import する（`firebase/storage` を静的 import しない）。

### ビルド・公開まわりの注意

- `vite.config.ts` でライブラリ（firebase / react / mantine）を別チャンクに分けている。依存を足して大きくなるときはグループを見直す。
- Hosting は `/assets/**` を immutable キャッシュ、HTML は no-cache。公開後に古いページが消えたチャンクを読むと `main.tsx` の `vite:preloadError` で1回だけ再読み込みする。`.` を含むパスは index.html に書き換えず 404 を返す。

## 書き方の慣習

- UI の文言・コメント・コミットメッセージは日本語。漢語や専門用語を避けた平易な言い回し（例：「公開」「読み込み直す」）で、既存のトーンに合わせる。
- コミットメッセージは1行目に何をしたか、必要なら箇条書きで理由。
