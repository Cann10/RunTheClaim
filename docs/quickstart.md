# はじめに：全体が保留になる理由を見る

ZIPを展開し、`docs/claim-coverage-try.html` をブラウザーで開くと、Node.jsなしで保存済みの合成例を見られます。「実施した5件」と「申告された6件」を切り替え、全体が保留のままになる理由を確かめられます。表示だけで通信・再実行・投稿はしません。

## ターミナルでは1コマンド

展開した `runtheclaim` フォルダに移動し、次を実行します。必要なのはNode.js 22.13.0以降の22系、または24.0.0以上です。JSON、パッケージの追加インストール、アカウントは不要です。

```sh
node review.mjs --quickstart
```

**申告6件のうち、実施した5件は合格。全削除を試していないので1件は未確認、全体は保留。** 付属メモ例の保存済みの結果を、同梱の実装・検査・申告の版に照合します。このコマンドではアプリも検査も再実行しません。

```sh
node review.mjs --quickstart --report claim-preview.html
```

未使用の `.html` ファイル名を選び、できたファイルをブラウザーで開いてください。付属の架空の申告名だけを表示します。自分の記録を個別表示する `--claim-report` は元のIDを既定で隠します。HTMLは通信しません。

見本の表示や保存に成功すると**終了コード0**です。見本の**判定はHOLDのまま**。見本のファイルがない、同梱時と内容が違う、保存先が無効な場合は終了コード2で止まります。既存ファイルを上書きしません。見本の範囲外や発行元の真正性を保証するものではありません。

- **切り替えて見たい：** ZIP内の `docs/claim-coverage-try.html` を開きます。保存した1枚だけを読むなら `docs/claim-coverage-demo.html` です。
- **実際に動かしたい：** `node review.mjs --demo-runtime --report run-report.html` は別のCSV例を実行します。修正役は台本、試すのは同梱の2条件です。
- **開発者向け：** 展開したソースで `npm run smoke:offline` を実行すると、この見本・二つの固定デモ・オフラインの事前チェックをまとめて確認できます。公式クライアントへの接続試験ではありません。出荷前に全テストとローカルパックまで合わせて確認するなら、ソースで `npm run verify:release-offline` を使います。実行環境自体の通信を遮断する機能ではありません。

## English

Run `node review.mjs --quickstart --en` to display the bundled saved notes evidence. Five checked claims passed; Clear All is unverified; overall HOLD. Exit 0 means the preview was displayed, not that the example passed. `--quickstart --report new.html` writes the Japanese static report to a new file. It does not rerun tests or call a provider. Open `docs/claim-coverage-demo.html` to see the bundled report without Node.js.
