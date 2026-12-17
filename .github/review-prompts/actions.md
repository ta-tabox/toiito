# 自動レビューの進め方と出力

`.github/workflows/claude-code-review.yml` の job `claude-perspective-review` が、`.claude/skills/perspective-review/perspectives/` の `criteria.md` と観点の md の前へ連結して、system prompt に読み込む。
観点の手順と指摘の条件はそちらが持ち、このファイルは GitHub Actions の経路の進め方と出力だけを持つ。
説明でなく指示として書く。

## 進め方

- `gh pr view <PR番号>` で本文を、`gh pr diff <PR番号>` で差分を取る

## 出力

- 当たった行に `mcp__github_inline_comment__create_inline_comment` でインラインコメントを付ける
  本文は、観点の名前・根拠・直し方の三文にする
- 結果のまとめはトラッキングコメントへ書き、`gh pr comment` は使わない
- 指摘が無い場合も、何を読み、何と比べて問題無しと判断したかをトラッキングコメントへ書く
