# 1枚で読める実行結果

## 付属の例を実行して保存する

```sh
node review.mjs --demo-runtime --report run-report.html
```

展開したソースで実行し、できた `run-report.html` をブラウザーで開きます。Node.jsは22.13.0以降の22系、または24.0.0以上が必要です。試すのは同梱CSVの2条件だけ。用意済みの修正版を返す台本を使い、テストは実際に動きます。終了0はこの範囲で合格、1は保留、2はコマンドや保存先などのエラーです。

先に [実行見本](runtime-report.html) だけ読むこともできます。すでに取った、付属例の記録です。

## すでにある記録を表示する

```sh
node review.mjs --report local-result.json saved-report.html
```

保存した `--audit`、`--json` の判定、または `--summary ... --json` の概要を選びます。入力のJSONは1MiBまでです。実装もチェックも起動せず、記録の発行元や改変の有無は確認しません。元の個別記録と件数・判定が合わない場合は終了2で止まり、HTMLを作りません。保存した元の結果を取り直してください。件数だけの概要では元の個別記録を確認できません。終了0は**HTMLに変換できた**という意味で、元の判定が保留でも0です。

どちらのHTMLも新しい拡張子 `.html` のファイル名を指定します。既存ファイルは上書きしません。HTMLにスクリプト、外部画像やフォントはなく、開くだけでは通信も再実行もしません。一般の記録からは本文・実測値・機能ID・パス・ハッシュ・生ログを入れず、必要な件数と判定だけを載せます。付属サンプルを実行してその場で作成したレポートだけ、CSVの公開用の実測例も表示します。保存済みJSONから作るレポートは、付属サンプルの記録であっても件数と判定のみです。変換したHTMLを共有する場合も、内容と共有先を確認してください。元の監査JSONは私有のまま扱います。

## 件数に加えて、申告ごとに見る

`--claim-report saved-result.json new-file.html` では、元の個別記録から各申告の判定と理由を表示します。検証前後の記録があるときは初回と最後を並べ、PR用の短文もコピーできます。件数のみの `--summary --json` は、引き続き上の `--report` で表示してください。[詳しい手順](claim-report.md)。

## English

`--demo-runtime --report new-file.html` runs the bundled CSV fixture and writes a Japanese, offline HTML report. `--report saved-result.json new-file.html` only displays the saved result, without authenticating or rerunning anything. An export exit code 0 does not change the PASS/HOLD verdict inside the report. General inputs contribute bounded counts and fixed status labels, not logs, paths, claim IDs or payloads. The synthetic detail is shown only in a report printed from the actual bundled demo run. A file exported from saved JSON, even if it originated in the bundled demo, has counts and labels only.
