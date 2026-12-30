---
name: perspective-review
description: 自動レビューと同じ観点（style・design・security）のレビューを、セッションの中でサブエージェント `perspective-reviewer` に頼むときに開く。**PR を作る前に一度だけ開く**（skill `review-checklist` の後）。PR を作った後は、人間が再レビューを頼んだときだけ開く。「PR にして」「PR を作る」「観点レビュー」「サブエージェントにレビューさせて」「design の観点で見て」「セキュリティを見て」「もう一度観点で見て」が合図。
---

# 観点ごとのレビューをサブエージェントに頼む

観点の手順と指摘の条件は、このディレクトリの `perspectives/` が持つ。
GitHub Actions の自動レビュー（`claude-code-review.yml` の job `claude-perspective-review`）も同じ md を読む。
`perspectives/` の `<観点>.paths`・`<観点>.diff` は、自動レビューがその観点を走らせる条件で、セッションの手順は使わない。
書いた本人が当てる表は skill `review-checklist` で、skill `perspective-review` はその後に、書いた本人の推論を見ていない文脈で読ませる。

## 手順

1. 差分の範囲を決める
   既定は `git fetch origin main` の後の `origin/main...HEAD` で、人間が範囲を指定したらそれに従う
   `origin/main...HEAD` はコミット済みの差分だけを持つので、未コミットの変更があればコミットしてから範囲を決める
   範囲の差分が空なら、レビューせずにそう伝える
2. 観点を決める
   人間が観点を名指ししたらそれだけにし、名指しが無ければ `style`・`design`・`security` の 3 つにする
   自動レビューと違い、`perspectives/<観点>.paths`・`.diff` の条件では絞らない
3. 観点ごとに Agent ツールで `subagent_type: perspective-reviewer` を起動する
   観点が複数なら、同じ応答の中で並べて起動する
   指示には観点の名前と差分の範囲だけを書き、書いた本人の判断や意図は書かない
   `style` は `model: haiku` を渡し、他の観点はモデルを渡さない
4. 戻った指摘を一件ずつ、指摘の箇所のコードを Read して確かめる
   確かめられた指摘は直し、確かめられない指摘は直さずに理由を添える
5. 人間へ、観点ごとに「直した指摘」「直さなかった指摘と理由」「指摘無し」を返す

## 持たないもの

- 正しさ（バグ・境界）の観点
  組み込みの `/code-review` か skill `ponytail-review` が見る
- PR へのコメントの投稿
  レビューの結果はセッションの中で直すためのもので、PR へ載せるのは GitHub Actions の経路である
