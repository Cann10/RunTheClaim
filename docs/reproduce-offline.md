# 同じ再検証の結果を3ファイルで持ち帰る

**見るだけなら**、ZIPを端末に展開して `docs/claim-coverage-try.html` をブラウザーで開きます。保存済みのメモ見本の表示です。アプリやテストを実行しません。

**実際に動かすなら**、Node.js 22.13.0以降の22系、または24.0.0以上で、展開したソースの `runtheclaim` フォルダから実行します。

```sh
node scripts/reproduce-offline.mjs --out demo-evidence
```

付属CSVの空欄で `TypeError` が起きる初版と、用意済みの修正版を、同じ独立テストで確かめます。1コマンドで同じ再検証を記録します。**修正役は台本、検査は実行。** 期待される再現は、初版の空欄でアプリ終了1、修正版の空欄ありで期待2・実測2、空欄なしで期待3・実測3です。

| 作るファイル | 使い方 |
| --- | --- |
| `demo-evidence/runtime-report.html` | ブラウザーで開く。開くだけでは通信も実行も行いません。 |
| `demo-evidence/review-summary.txt` | 必要ならPRなどに貼る短文。自動投稿やマージはしません。 |
| `demo-evidence/manifest.json` | 同じ再現の判定、件数、既知の独立検査のハッシュと、同時に保存した2ファイルのSHA-256を照合するための記録。発行元、改変がなかったこと、実行日時の証明ではありません。 |

作成時に自分のリポジトリやJSONを渡す操作はありません。元監査ログ、環境変数、端末パス、キーは3ファイルに含めません。`sameIndependentChecks` が `false` のときは、期待した比較で同じ独立検査を確認できなかった意味です。チェッカーが変わったと断定しません。

- 明示した `--out` がある場合だけ動き、**既存のファイル・フォルダには書きません**。重複時は `demo-evidence-2` など新しい名前を選びます。名前は半角の英字から始め、英数字・ハイフン・下線だけで入力します。
- 終了0は固定の2条件を再現し保存できた場合です（引数なし・`--help` は案内だけの0）。証拠が不足してHOLDを保存した場合は1。既存先や保存できない場合、使い方などのエラーは2。3点が揃って照合できない出力は証拠にせず、新しい名前で試してください。
- この再現と別に、保存済みメモは5件合格・1件未確認で全体保留です。CSVの合格を、別の入力や本番アプリへ広げません。Windows実機と公式Codex・Claude Code・Orcaとの往復は未確認で、人の時短や完全な安全性は測っていません。

**EN:** From the extracted source, `node scripts/reproduce-offline.mjs --out demo-evidence` runs the fixed CSV fixture and writes an inert HTML report, a copyable summary and a file-comparison manifest. One command records the same local before/after replay; the repair is scripted. Existing destinations are never overwritten. No argument or `--help` only prints help. Exit 0 means the expected replay was saved, 1 means a saved HOLD, and 2 means a usage or output error. This is not live provider integration or an authenticated receipt.
