# 何が合格で、何がまだ分からないか

最初に `docs/claim-coverage-demo.html` をブラウザーで開けます。付属メモの保存・検索など、実施した検査5件は合格しました。**全削除は自己テストも独立した動作確認も行っていません。** 申告6件のうち1件が未確認なので、全体は**保留（HOLD）**です。既存の合格済みデモとは別の例です。

## 手元の記録から1枚作る

```sh
node review.mjs --claim-report saved.json claim-report.html
```

`saved.json` は、`--audit` で保存した検証の記録、または `--claims ... --json` の結果です。拡張子 `.html` の新規ファイル名を選んでください。保留は、理由の分かる項目を冒頭に表示します。個別の申告IDは通常出しません。合格は指定した条件だけです。**要確認**は動作やテストに見直す点が記録されている状態、**未確認**は判定に必要な証拠が足りない状態です。未確認を未実装と断定しません。

同じ申告・合格条件・チェッカーで複数回の記録がある場合は、最初と最後に記録できた回を並べます。直近の試行が中断した場合、以前の記録は出しますが、その試行が合格したとは表示しません。個別記録がない `--summary ... --json` は、従来の `--report` で件数だけを表示できます。

申告には表示内の番号を振ります。手元で元のIDと照らしたい場合だけ `--show-ids` を指定してください。そのHTMLを共有する前にIDを確認してください。元の入力・期待値・実測値・パス・ハッシュ・生ログ・本文は出力しません。

## PRに短文だけ貼る

```sh
node review.mjs --pr-summary saved.json
```

英語は `--en`。件数と判定を、貼り付け用に画面へ出します。HTMLにも同じ短文があり、テキストを選んでコピーできます。短文には申告IDは入りません。再実行・記録の出所や改変の確認・自動投稿・マージ承認はしません。

両コマンドの終了0は、表示・変換ができたという意味です。元のHOLDは変わりません。不整合な元の記録や既存の出力先は終了2で、書き出しません。記録に問題があれば未編集の元の結果を確認し、必要なら信頼済みの検査をやり直してください。件数だけでは判断しません。HTMLを開いても通信や検査は行いません。

## English

Open `docs/claim-coverage-demo.html` to see the bundled notes example: five checked claims passed, Clear All lacks evidence, and the overall result is HOLD. `--claim-report saved.json new.html` displays saved claim rows. IDs are hidden by default; `--show-ids` is for deliberate local use. `--pr-summary saved.json --en` prints a brief with no IDs or raw evidence; it does not post anywhere. Exit 0 means successful export, not a PASS result. Neither mode reruns checks or verifies the origin or authenticity of a saved record.
