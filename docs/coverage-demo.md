# 実施した2件は合格でも、3件全体は保留

展開したソースから実行します。Node.js 22.13.0以降の22系または24.0.0以上。追加インストール・AIアカウントは不要です。

```sh
node review.mjs --demo-coverage --report csv-coverage.html
```

新しい `csv-coverage.html` をブラウザーで開きます。名前がすでにあれば別の未使用名を指定してください。HTMLは静的な表示で、開いても検査は実行せず、送信も行いません。

正常に再現できたときの記録です。

| 事前に宣言した条件 | 初版の観測 | 修正版の再試験 |
|---|---|---|
| 空欄が一部にあってもラベル2件 | 要確認：`TypeError`、アプリ終了1 | 合格：期待2件・実測2件 |
| 空欄のないデータでラベル3件 | 合格：期待3件・実測3件 | 合格：期待3件・実測3件 |
| すべて空欄なら正常終了して0件 | 未確認：テスト未実施 | 未確認：テスト未実施 |

元の[付属CSV検査](runtime.md)は最初の2条件だけを同じ独立チェッカーで調べます。このデモでは実行前に3条件を宣言し、観測された2条件をその範囲に照らします。修正役は用意済みの台本で、未確認の条件への自動修正を有効にするものではありません。未実施は「不具合」や「未実装」とは断定しません。次はすべて空欄の入力を実際に試し、正常終了と0件を確かめます。実プロジェクトでも、`--claims` は先に決めた申告に対応する記録がなければ未確認に残します（[自分の合格条件を設定する](claims.md)）。

- `--demo-coverage` は日本語表示、`--en` は英語、`--json` は付属例の判定と実測だけ。入力ファイルや任意のコマンドは受け取りません。
- 再試験が成功しても、全体は **HOLD（終了1）**。証拠が取れないときも保留ですが、「2件合格」にはしません。使い方・バージョン・出力先のエラーは終了2で、既存ファイルは残します。
- 合格はこの付属例で試した条件だけです。Windows実機、公式Codex・Claude Code・Orcaの往復、ソフトウェア全体の安全性や時短を確かめたものではありません。記録の発行元の証明や承認・公開は行いません。

**EN:** This fixed local demo declares three claims and reruns the same two bundled CSV checks on the original and prepared versions. The mixed-blank case records a real TypeError before, then passes on the prepared version. The regular case passes both times. The all-blank case is not run, so the declared scope remains HOLD (exit 1), including after a successful HTML export. An incomplete replay never inherits a passing result. There is no live provider or arbitrary input.
