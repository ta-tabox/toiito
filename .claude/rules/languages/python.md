---
paths:
  - "**/*.py"
---

# Python への写像

核（`coding.md`）の原則を Python のイディオムへ写す。
書き方だけを持ち、toolchain（uv / ruff / mise）の設定は持たない。

## 不変を既定に

- データ保持は `@dataclass(frozen=True)` か `NamedTuple` を第一候補にする
  `@dataclass` 自体は Data Class 臭とは無関係で、検証は `__post_init__`、計算はメソッドとして同じクラスに同居させれば健全（ロジックを外に出したときだけ悪臭）
- 設定は生成時に注入する
  モジュールレベルの可変グローバルは、読む側と書く側の順序を暗黙にする

## 不正状態の表現不能化

- 型ヒントは公開関数で必須
  `Any` は `object` + 絞り込みか型変数で置き換える
- 状態の直和は `Union` + パターンマッチ、または状態ごとの dataclass で表す
- ドメインの概念（ID、金額、範囲）は `NewType` か値オブジェクトで表し、生の型に埋没させない

## 関数・エラー

- 「無い」の表現: コレクションは空を返す / 正常系の欠損は `T | None` を型で明示する / 異常系は例外
  `None` を暗黙に返す関数（return 忘れ）は型ヒントで露わにする
- 例外は具体的な型で捕り、回復できないなら再送出する
  `except Exception: pass` は握りつぶしである
- 「空」と「無い」を区別すべき場面では `is not None` で明示する
  真偽値の暗黙変換（`if items:`）は両方を同じに扱う

## 命名

- PEP 8 準拠（snake_case / PascalCase / UPPER_SNAKE）
- 名前は英語で書き、テストの関数名も英語にする
  テストの名前が言う前提と結果は英語の snake_case で書く（`test_missing_module_docstring_reports_use_module_header`）
- ゲッターはプロパティか素の名前にする
  `get_` は Java の癖

## 余白

- 関数内は論理ブロックごとに空行を 1 行入れる
  `ruff format` は無い空行を足さないので、関数内部の区切りは自分で入れる
- 内包表記は 1 段まで
  ネストや条件が絡んだら for 文へ戻す

## docstring

- モジュール冒頭の docstring は PEP 257 の形（1 行要約 → 空行 → 本文）に従い、要約は「何に責任を持つか」を能動で書く
- docstring には型が語れないこと（単位・不変条件・例外を投げる条件・呼び出し順の制約）を書く
  `:param x: x` の形は型ヒントと重複する

## 機械が見ている分

検査の入口が見る規則は記憶で守らず、報告が出てから直す。
ruff の規則と `scripts/lint_comments.py` の規則は、warn と書いた行を除いて終了コードを赤にする。
`ruff check` の行は `pyproject.toml` の `[tool.ruff.lint] select` に `E`・`W`（pycodestyle）・`F`（Pyflakes）・`I`（isort）・`B`（flake8-bugbear）・`UP`（pyupgrade）を入れた前提で書いてあるので、`select` が違うリポジトリは差を `languages/python.project.md` に書く。
「何のために」の列は、各規則が防ぐものを一句で持つ。

| 規則 | 道具 | 何のために |
|---|---|---|
| 可変の既定引数（`def f(x=[])`） | `ruff check` `B006` | 呼び出し間で値を共有させない |
| 既定引数での関数呼び出し | `ruff check` `B008` | 定義時に一度だけ評価される値を、呼ぶたびの値と取り違えない |
| except 節の中の `from` の無い `raise` | `ruff check` `B904` | 送出し直した例外に元の原因を残す |
| 型を書かない `except:` | `ruff check` `E722` | 捕る例外の型を書かせる |
| `None` との `==` 比較 | `ruff check` `E711` | `is None` で同一性を比べる |
| 1 行に複数文（`;` 連結・1 行 if） | `ruff check` `E701`・`E702` | 書き手には短く、読み手には遅い形を止める |
| 1 行 100 桁 | `ruff check` `E501` | 横に送らずに読める |
| 未使用の import・変数、未定義の名前 | `ruff check` `F` | 死んだコードと打ち間違いを残さない |
| import の並び | `ruff check` `I` | 並べ替えの差分をレビューに出さない |
| 古い構文（`Optional[T]`・`typing.List`） | `ruff check` `UP` | `T \| None` と組み込みの型に書き揃える |
| 行末の空白・ファイル末尾の改行・不正なエスケープ | `ruff check` `W` | 画面に見えない差分を残さない |
| 定義の間の空行（トップレベル 2 行・メソッド間 1 行）と関数内の連続空行 | `ruff format --check` | 定義の区切りを揃える |
| モジュール冒頭の docstring の有無（テストのファイルは除く） | `scripts/lint_comments.py` | 中身を読む前に、責務と境界が分かる |
| コメントと docstring の改行が句点にあるか（箇条・表・コードフェンスの行は除く） | 同上 | 桁で折った跡を残さない |
| コメントと docstring の 1 行に 2 文以上置いていないか（括弧の内側の句点は除く） | 同上 | 一文直した diff が 1 行で済む |
| 言い切った文への `——` の後置き（warn） | 同上 | 閉じた文へ読み手を戻さない |
| 関数とメソッドの docstring の有無（テストの `test_` 関数は除く、warn） | 同上 | 何を保証するかを書く前に言えるか確かめる |
| 関数・クラス・代入の直前に空行を挟まず置いた `#` のコメント（道具への指示と、ファイルの最初の塊は除く、warn） | 同上 | 説明を `help()` とホバーに届かせる |
| 関数の docstring の空行より下の理由が 2 文を超えていないか（箇条・表・コードフェンスは除く、warn） | 同上 | 全関数に理由の段落が付くのを数で止める |
| 禁止語の表と `banned.tsv` の語の一致 | `tests/test_vocabulary.py` | 写しの直し忘れを止める |
| コメントと docstring の禁止語 | `scripts/lint-vocabulary.sh`（git の追加行） | 初見の読み手に辞書の無い語を使わない |

この表に無い作法（命名・`except Exception: pass` の握りつぶし・関数内の論理ブロックの空行・内包表記の段数・docstring の中身）は機械が見ないので、書く前にこのファイルを読むこと以外に守る手段が無い。
