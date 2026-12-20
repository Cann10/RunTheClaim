# ビルドと操作記録を照合する

[AIの完了報告を確かめる](../README.md) · [English](review.md)

ここでは、手元のビルドとテスト結果、同意を得た成人の操作記録を照合する従来の使い方を紹介します。AIの実装報告とは別の判定です。

## 「失敗」と「未確認」を分けて見る

Node.js 22.13.0以降の22系、または24.0.0以上で、展開したソースのフォルダから実行します。

```sh
node review.mjs demo/review.bundle.json
```

こちらはサンプルのノートアプリをChromiumでテストした記録です。実行すると記録を読み込み、**HOLD（終了コード1）** を返します。

- **失敗**：Tabを2回押してもプレビューにフォーカスが移りません。マウス専用の要素を標準ボタンに変え、TabとEnterで再確認します。
- **未確認**：18〜24歳と60歳以上の初回操作。どちらの年代も参加者がいないので、使えるかどうかは判断しません。
- **確認済み**：データ移行後もノートが残り、初回起動時にリンク先のノートが開きました。

修正前後の比較は2つの年代とも対象外で、合格には数えません。[キーボードのテスト](../demo/notebook.spec.mjs#L17)と[ブラウザで再実行する手順](review.md#rerun-the-browser-fixture)も確認できます。

年代別の結果を見たいときは、次のテストを実行します。

```sh
node --test --test-name-pattern="two cohorts" review.test.mjs
```

架空のデータで、操作に迷う人が多いグループを入れ替えます。「場所を見つける」段階で手助けや離脱が多かった方に、次の確認先が切り替わります。

## 自分のアプリで使う

1. `node review.mjs --init private-data` で記録用のファイルを用意し、対象のビルドを `private-data/candidate.bin` に置きます。
2. `node review.mjs --hash private-data/candidate.bin` でSHA-256を確認します。3つの設定ファイルでビルドID、コミット、ハッシュ、端末・OS、操作課題、成功条件、必要な年代・件数を指定します。
3. `node review.mjs --prepare private-data/bundle.json` で条件を固定します。`node review.mjs --forms private-data/bundle.json` で入力ひな形を表示し、実際のテスト結果と同意を得た成人の操作記録を入力します。
4. `node review.mjs private-data/bundle.json` で結果を読みます。指定した条件をすべて満たしても、公開するかどうかは人が判断します。

年齢層は任意の自己申告です。年齢層が不明でも成人であることの確認は必要です。氏名や生年月日を残さず、記録や少人数の集計結果は非公開にしてください。詳しくは[設定ガイド](review.md)を参照してください。

ビルドがまだない場合は `node review.mjs demo/planning.bundle.json` で確認項目を優先順に表示できます。計画の段階では結果を読み込まず、判定はHOLDのままです。

## GitHubのチェックにする

[GitHub Actions用のサンプル](ci.md)では、PRの概要に最初の問題の分野と次の確認事項を表示できます。`--ci` は証跡の場所や年代別の人数を出力しません。HOLDや入力ファイルの欠落でチェックが失敗します。動作確認はローカルのみで、GitHub上での実行は未検証です。
