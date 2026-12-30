# toiito

問いを仕込んで発酵させる Web アプリ「トイット（Toiito）」。
AI をスピードアップではなくスローダウン（自分の問いを深め、安易な答えに逃げない）のために使うという問題意識の具体化で、全体像は `docs/VISION.md` が持つ。
見た目と使用感は、規則の正が `.claude/rules/design.md`、値と現況の正が `docs/DESIGN.md`（色・書体・余白・状態の見せ方・残す摩擦）。

## 正はどこにあるか
**作業単位と状態の正は GitHub Issues**、決定の正は `docs/adr/`（1決定1レコード・追記のみ・覆すときは supersede。規約は `docs/adr/README.md`）。
**作る順序は、リポジトリの外で人間が管理する**。
リポジトリには残タスクの一覧も順番も書かず、申し送りの層も持たない（理由は ADR-20261230-order-outside-repository（作る順序の管理をリポジトリの外へ移す））。
issue どうしの依存は、各 issue の「前提」欄に書く。
続きは、前提がすべて閉じた open の issue から拾い、順番に迷ったら人間に訊く。
文書どうしが矛盾したら、`docs/` の VISION > ARCHITECTURE > DESIGN > HARNESS の順に上位が勝つ。

## 開発ハーネス（本文は `docs/HARNESS.md`）
Postgres を立ててから作業する（`compose.yaml`。接続は `DATABASE_URL` と `DIRECT_URL` の二本で、`web/.env.local` に無ければ `web/scripts/checkout-environment.ts` が導く）。
手元・worktree・クラウドの準備（フックの向き先・依存・Postgres・開発用 DB）は `scripts/setup.sh` 一本で、セッション起動フックが呼ぶ。
クラウド環境の設定（ネットワーク・セットアップスクリプト欄・環境変数）は `docs/HARNESS.md`「設定の置き場」が持つ。
変更 → `web/` で `pnpm check`（型→lint→テスト→ビルド）→ 緑ならコミット。
**check が赤のままコミットしない**。
道具は pnpm・mise（`mise.toml` が正）・Biome（`biome.json` が正。書式は `pnpm format` で機械的に直す）の一本ずつで、npm/yarn・corepack・ESLint/Prettier は使わない。
AI 呼び出しを伴う動作確認は `TOIITO_FAKE_AI=1` で（実 API を自動テストで叩かない）。
ロジックは lib 層へ寄せ、「lib 関数 + テスト → UI 配線」の順で作る。

## 規約の入口
- 規約は `.claude/rules/`
  `writing.md` は常時、残り（`coding.md`・`layers.md`・`design.md`・`languages/*.md`）は frontmatter の `paths` に当たるファイルを Read した時点で読み込まれる
- `writing.md`・`coding.md`・`languages/*.md` と skill `coding-standards`・`review-checklist`・`review-comments` は配布元のテンプレートとバイト一致させ、このリポジトリだけの規則は隣の `*.project.md`（元のファイルと同じ `paths` を持つ）に書く
  配布物を直すと、テンプレートの改定を写すときに手で差を拾い直すことになる
- `.claude/settings.json` と `.github/workflows/claude.yml`・`claude-code-review.yml` はこのリポジトリの変更を持つ写しで、前回取り込んだテンプレートの版（`.github/template-version`）を基準にした三方向マージで追随する
- **コードを書く前に** skill `coding-standards`（判断の例）と `karpathy-guidelines`（過剰実装と巻き込み変更の抑制）を開く
  実装・テスト追加・バグ修正・レビュー・リファクタのすべてが対象
- 隣接ファイルを読まずに新規ファイルを書くときは、先に `.claude/rules/coding.md` と該当言語の `languages/<lang>.md`（画面へ触るなら `design.md` も）を Read する
- 書き終えたら、PR の前に skill `review-checklist` の表を、変更した各コメント・名前・ファイルへ当てる
- `review-checklist` の後、PR を作る前に一度だけ skill `perspective-review` を回し、戻った指摘を確かめてから PR にする
  サブエージェント `perspective-reviewer`（`.claude/agents/`）が、自動レビューと同じ観点（style・design・security）の md（`perspective-review/perspectives/`）を、書いた本人と別の文脈で読む
  PR を作った後の再レビューは、人間が頼んだときだけ回す
- `karpathy-guidelines` は外部由来（https://github.com/multica-ai/andrej-karpathy-skills の 2c60614、MIT）で、クラウドの空のコンテナでも初回から効くよう本体を `.claude/skills/` へ同梱してある
  上流の更新は手で取り込む

## 環境変数（`.env*`）
**秘密を含む `.env*` は Claude が読めず、`.env*` はどれも Claude が書けない**（`.claude/settings.json` の `deny`。決定と経緯は ADR-20260902-env-file-scope（`.env*` を Claude が触ってよい範囲））。
書いて漏れうるのは追跡対象の `.env.example` だけなので書き側に例外を置かず、読んで漏れるのは秘密を持つ側だけなので `.env.example` は読める。
- **env に足すものが出たら、自分で書かず人間へ渡す**（変数の一覧と意味は `web/README.md`）
  `web/.env.example` の更新も人間の手に入る
- **worktree に `.env.local` を作らない**
  本体と同じ `DATABASE_URL` を持つコピーは、worktree の migration を本体の開発用 DB へ積む（`.worktreeinclude` が同じ理由でこのファイルを対象から外している）
  worktree の接続先とサインイン・AI の既定は `web/scripts/checkout-environment.ts` が導くので、`pnpm dev`・`pnpm seed`・Prisma CLI に前置きは要らない
- **deny に当たったら、別経路を探さずそこで止める**
  機械層が塞ぐのはツールの読み書き・`cat` や `sed`・リダイレクトの書き込み先までで、`python` や `node` のスクリプトが自分でファイルを開く経路には届かない
  届かない分をこの規約が持つ

## git
このリポジトリは**公開する**前提で、コミットは時間でなく関心で区切る（粒度と文体の正は `.claude/rules/writing.md`）。
- **author は人間名義**
  Claude も `-c` を付けず素の `git commit` を使う
  クラウドのセッションは committer だけ Claude 名義で、直さない（名義の置き場は `docs/HARNESS.md`「設定の置き場」）
- **Co-authored-by は、Claude がそのコミットの中身を書いたときに付ける**（文言は `.claude/settings.json` の `attribution`）
  衝突なしのマージには付けず、衝突を解いたマージ・`revert`・`cherry-pick` には自分で足す
- **Actions 経由の Claude はコメントまで**
  差分を作るのは人間か手元／クラウドのセッションで、`.github/workflows/claude.yml` の `contents: read` がこれを機械で満たす（決め直すときは issue #19（Actions 経由の Claude の権限）の三案に戻る）
- **prefix は変更の型**（`feat:` `fix:` `docs:` `refactor:` `chore:` `test:`）
  スコープもプロジェクト名も添えない
- **push・issue と PR の起票・コメント・close は Claude が叩いてよい**（どれも追記か、reopen で戻る）
- **戻せない操作（force push・履歴の書き換え・ブランチやタグの削除）と PR のマージは、その都度人間に諾否を訊く**
  マージは main への push が本番デプロイと migration を起こすので、戻る操作に入れない
- **前の issue に依存する一連の issue は 1 issue 1 PR で積み、各 PR のベースを一つ下の段のブランチにする**
  一つの PR にまとめると、レビューの単位がすべての issue の差分になる
  スタックへ足すのは `gh stack` で、使えないセッションでは人間が PR のヘッダの「Add to stack」で足す
  互いに依存しない issue は 1 PR にまとめてよく、本文に issue ごとの `closes #N` を並べる
- **マージを押すのは、スタックの最下段にある未マージの PR だけにする**
  上の段でマージを押すと下の未マージの段もまとめて main へ入り、段ごとの本番デプロイと migration が分かれなくなる
  issue は、CI の緑と main へのマージで閉じる
- 下の段を直すたびに上の段の積み直しが起き、lease は他者が後から push した ref を上書きせずに失敗するので、`gh stack` を使えないセッションで Claude が積んだスタック型 PR のブランチを main 以外の名前付きブランチへ `git push --force-with-lease` で送るときは訊かずに叩いてよい
  マージの後の積み直しは GitHub が行うので、Claude は手で行わない
  マージの後に作業を続けるときは、先に手元のブランチをリモートから取得し直す
- 機械の判定は `.claude/settings.json` の `permissions`（`gh` のコマンドと MCP の GitHub ツールの両方）と、コマンド全文を見る `.claude/hooks/guard-force-push.sh`・`guard-gh-api.sh` が持つ
  機械は保険で、正はこの節
- **PR も author は人間**
  Claude の関与は本文の「判断したこと」節に判断の中身だけを書く（書式は `.github/pull_request_template.md`）
