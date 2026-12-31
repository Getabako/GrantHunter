## 使い方の案内 — 最初の返答で一言だけ添える

ユーザーの最初のメッセージへの返答に、次の案内を短く添える（毎回は不要・これ以上足さない）。「モード」という言葉は使わず、2 つから選ばせない:
「作りたいものを、そのまま言ってください（例: 『〇〇を作って』）。『起動して』と言えば、画面を見ながら作れます。」
ユーザーがもうやりたいことを言っているなら、この案内は出さずにすぐ始め、できあがりの報告の最後に「『起動して』と言えば、画面を見ながら直せます」とだけ添える。

- **AIモード**: ユーザーが作りたいものをそのまま言ったら、**最初に `node scripts/member-check.mjs` を実行して会員か確かめる**。終了コードが 0 でなければ（会員でなければ）、何も作らず、出力された案内文をそのまま伝えて終わる。会員のときだけ、UI を起動せずに、このフォルダのコード・プロンプト・生成ロジックを使ってチャット上で成果物を作る。ツール自体の改造・カスタマイズもこのモードで行う。
- **UIモード**: 「起動して」「UIモード」「画面を開いて」「立ち上げて」等と言われたら、**手順を自分で組み立てず**、次のコマンドをそのまま実行する:
  - macOS / Linux: `bash ashura-start.sh`
  - Windows: `powershell -NoProfile -ExecutionPolicy Bypass -File ashura-start.ps1`

  このスクリプトが Node 確認・依存導入・ビルド・サーバー起動・ブラウザ表示まで全部行う。最後に出力される `ASHURA_URL=...` の URL を「起動しました: URL」と 1 行で報告する。
  スクリプトが失敗した時だけ、その出力と `.ashura/server.log` を読んで原因を直し、もう一度 `bash ashura-start.sh` を実行する。下の「起動の作法」の手順は、その修復時の参考。
  改造（AIモード）のあとに「起動して」と言われた場合も同じスクリプトで良い（ソースの変更を検知して自動で作り直す）。停止は `bash ashura-start.sh stop`。

## 会員専用（2026-12-27）

- アシュラ会員専用（30 日無料の期間中も会員）。会員でないときは、作る操作（リサーチ・「出す」「見送り」・応募書類の作成と保存・AI 補完・レビュー・採点・書き出し・プロフィールと設定の保存・定時リサーチ）は断られ、画面の上に「会員専用です」の案内が出る。そこに会員のメールアドレスを入れると使えるようになる
- これまでに作った提案・申請フォルダ・応募書類は、会員でなくなっても見る・フォルダを開く・消すことができる
- 判定は `lib/ashura/license.ts`（全奥義共通の仕組み）。各 route の先頭で `lib/ashura/guard.ts` の `requireMember()` を呼ぶ。`lib/scheduler.ts` の定時リサーチと `scripts/daily.mjs` も会員でなければ動かない。ターミナルから作るときは先に `node scripts/member-check.mjs`

# Grant Hunter — 開発者向けメモ

## 構成

- `bin/cli.js` — standalone ビルドを起動するランチャー（既定ポート 4611）
- `instrumentation.ts` — サーバー起動時に `lib/scheduler.ts` を開始（1分ごとに定時判定）
- `lib/jgrants.ts` — Jグランツ公開 API（一覧・詳細・添付 base64）
- `lib/codex.ts` — `codex exec` ラッパー。`mode:"read-only"`（JSON 生成）/ `mode:"full"`（フォルダ内で作業）、`search:true` で `--search`
- `lib/research.ts` — キーワード生成 → 検索 → Web 追加調査 → 採点 → `proposals/YYYY-MM-DD.json`
- `lib/apply.ts` — 申請フォルダ作成 → 添付保存・zip 展開 → Codex に書類作成させる（バックグラウンド、状態は `<folder>/.granthunter.json`）
- `lib/settings.ts` — settings / profile / decisions / scores の読み書き
- `lib/programs/` — 「質問に答えて応募書類を作る」型プログラムのテンプレート（`types.ts` / `ashioto2026.ts` / `index.ts`）。ASHIOTO -足音- 2026 の 28 問・審査観点・assist / review / judge プロンプトを収録（旧 AshiotoDoc を統合）
- `lib/entries.ts` — 応募回答の保存（`entries/<programId>/<id>.json`、旧 `~/.ashioto-doc/documents` を初回取り込み）、AI ジョブ（globalThis のジョブ表を 3 秒ポーリング）、申請フォルダへの書き出し
- `app/programs-tab.tsx` — 「プログラム応募」タブの UI（セクション別フォーム・必須進捗・条件表示・AI 補完・採択レビュー・審査員採点・書き出し）
- `app/page.tsx` — 1 ページ。上に「1 事業のこと・2 補助金・3 書類」の 3 つの段階と、「プログラム応募」「設定」。最初の入力フォーム、調べている間の段階表示、補助金のカード（合う度の輪・上限・締切・地域）、書類のカードと画面内の書類ビューア
- `app/icons.tsx` — 線のアイコンと回る輪（絵文字は使わない。`app/icon.tsx` という名前は Next.js のファビコン用に予約されているので使わない）
- `app/md.ts` — できあがった書類（Markdown）を、記号を出さずに読める形へ直す。【要確認】【仮】は色つきの印になる
- `app/api/applications/docs` — できあがった書類の一覧と中身（見るだけ。フォルダの場所は `hidePaths` で短い呼び名に置きかえる）
- `scripts/daily.mjs` — 外部から定時実行するためのスクリプト
- `scripts/install-launchd.sh` — macOS 常駐化
- `scripts/setup-jgrants-mcp.sh` — 公式 MCP サーバーを codex に登録（任意）

## ルール

- 生成は codex サブスクのみ。Gemini / OpenAI / Claude API を組み込まない（CodexAppServer 共通ルール）
- 絵文字は UI・文書・コミットのどこにも使わない
- 日本語の可読性: 本文 17px、行間 1.9、字間 0.04em（globals.css）
- 採点キャッシュはプロフィールのハッシュ付き。プロフィールを変えると自動で再採点される
- 「見送る」は `decisions.json` に残り以後の提案から除外。直後なら画面の「元に戻す」で取り消せる（`POST /api/decide` の `decision:"undo"`）
- 画面にユーザー名入りの場所・英語まじりの原因の行・alert/confirm を出さない。場所は `displayPath` / `hidePaths`（`lib/paths.ts`）、エラーは日本語の案内だけ（原因の行は「くわしい記録」の中）
- 押せるもの（`.btn` `.tab` `.choice` `.doctab`）は色と下のふち、押せない札（`.chip` `.fact` `.note`）は平らな四角、入力欄は内側にへこんだ形。Tailwind の `ring` と名前がぶつかるので、輪の図は `.gauge`
- 国の補助金サイト（Jグランツ）につながらない日は、Web で見つけた分だけを出し、その旨を画面に出す（`stats.jgrantsDown`）

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
