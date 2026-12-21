# RunTheClaim

**AIの「できました」を信じるな。**

**AIが作り、AIが確かめ、人間は判断する。**<br>
[English](docs/en.md)

AIのコードを全部は読み切れない個人開発者へ。**コードを読んで意見を言うだけでなく、機能を動かして確かめます。** AIの「できた」を、人が決めた独立テストの結果と照合します。

**実行前に**：通常の照合・要約は保存済みの結果を読みます。別機能の `--connect` は、信頼した作成役・候補コード・独立テストを、秘密のない使い捨ての作業場でだけ使ってください。シェルなし・明示的な環境変数の指定はOS隔離やネット遮断ではありません。Windowsネイティブの固定ローカル作成役と検証役の往復は .29 で実測確認しました。本物のAIサービスとの接続を新たに実証したものではありません。[安全と記録](SECURITY.md) · [データの扱い](docs/privacy.md)。

## すぐ試す

- **30秒で仕組みを見る：** [付属テストを動かしたデモGIF](docs/demo-ja.gif)（作成・検証役は台本）。
- **Node.jsなしで操作する：** [ソースZIPをダウンロード](https://github.com/Cann10/RunTheClaim/archive/refs/heads/main.zip) して展開し、`RunTheClaim-main/docs/compare-stateink-browser.html` をブラウザーで開く。付属の前後ファイルでその場で照合を試せます。
- **実際のAIとの往復を確認する：** [WindowsのClaude Code実証](docs/claude-pilot.md) · [Macの公式Codex実証](docs/codex-pilot.md)。どちらも限定した架空データによる実験です。

### CLIで実行する場合

Node.js 22.13.0以降の22系、または24.0.0以上が必要です。追加インストール、npmの公開パッケージ、AIアカウントは不要です。

```sh
git clone https://github.com/Cann10/RunTheClaim.git
cd RunTheClaim
node review.mjs --demo
```

固定デモです。自分のプロジェクトを調べたり、AIを起動したりしません。

## まず見る：あと1件、何が足りない？（Node.js不要）

上のソースZIPを保存・展開し、同梱の [CSV実演記録](docs/csv-proof-walkthrough.html)（展開したフォルダの `docs/csv-proof-walkthrough.html`）をブラウザーで開きます。

**実行した2条件は合格。全件空欄は未確認。** 仮に作者が「対応した」と書いても保留のまま。同じ修正版に全件空欄を実際に渡して期待0件・実測0件だったとき、この3条件は初めて合格になります。ブラウザーの「保存済みの追加結果を見る」は、作成時の記録を表示するだけです。

### 同じ過程を手元で再現する

展開した `review.mjs` のあるフォルダで Node.js 22.13.0以降の22系、または24.0.0以上を使用します。追加インストールやAIアカウントは不要です。

```sh
node review.mjs --demo-proof --report csv-proof.html
```

作られた `csv-proof.html` を開きます。付属CSVのみ。修正役は台本で、追加検査では先の2件を再実行せず、同じ修正版の実測記録を使います。追加を止めるには `node review.mjs --demo-proof --hold-only`。実測が揃わなければ保留（終了1）。[手順と判定の範囲](docs/csv-proof.md)

他の入口：[付属メモの保存済み見本](docs/claim-coverage-try.html)（実行なし）・[StateInkをファイル不要で試す](docs/compare-stateink-browser.html)（ブラウザー内で比較）。

## 手元で動かす：2件とも通っても、全体は保留

展開した `review.mjs` のあるフォルダで、Node.js 22.13.0以降の22系、または24.0.0以上を使います。追加インストールやAIアカウントは不要です。

```sh
node review.mjs --demo-coverage --report csv-coverage.html
```

**作られた `csv-coverage.html` を開きます。** 空欄が一部にあるCSVは、初版で `TypeError`、修正版では同じ独立テストを通過。通常例も通ります。でも、申告した3条件目「すべて空欄なら0件」は実行していないので、**全体は保留（終了1）**です。レポートの書き出し失敗ではありません。修正役は台本。開くだけでは何も実行されません。

合格は試した条件だけです。Windowsネイティブの .28 では、このオフラインCSV例の保留（終了1）、追加検査の合格（終了0）と付属スモークの成功を確認しました（[実測記録・未対応範囲](docs/windows-native-smoke.md)）。このCSV例での公式Codex・Claude Code・Orcaとの往復は未確認。人の時短や完全な安全性は測っていません。[実行の範囲と終了コード](docs/coverage-demo.md)。

<details>
<summary>別の形式で見る／2条件の証拠をまとめる</summary>

- 保存済みメモを見るだけ：`node review.mjs --quickstart`。終了0は表示成功で、例の判定はHOLDのままです。
- 同じCSVの実施済み2条件だけの照合記録をまとめる：`node scripts/reproduce-offline.mjs --out demo-evidence`。HTML・共有用短文・ファイル照合用マニフェストが揃います。[手順](docs/reproduce-offline.md)

</details>

コードレビューは設計や差分を読み、CIは用意した検査を回します。RunTheClaimは**どの申告を、どの条件で確かめ、何が残っているか**を示します。レビューやCIの代わりではありません。

## StateInkで書き出した前後2ファイルを、そのまま比較

**まずはファイル不要で試す。** 単体HTML、またはZIPを展開した `docs/compare-stateink-browser.html` をブラウザーで開きます。「付属の見本を試す」→「B → A を条件にする」→「組になる見本で照合」。組になる見本は3条件合格。同じ「前」で照合すると2条件合格・1条件要確認で保留です。結果を見せるだけのページと違い、付属の2つの書き出しを**その場で比較**します。StateInk本体やOCRは起動しません。

**自分の書き出しを比べる。** 「自分のJSONに切り替える」から、前のJSON → 対象の矢印・反転後に期待する向きの固定 → 後のJSON。状態の並びは矢印の向きで入れ替わりません。「前のJSONで読んだ向き」と「固定前の期待」を見比べてから進めます。見本の条件や結果は持ち越しません。Node.js・アカウント不要で、JavaScriptが使えるブラウザーが必要です。ファイルは送信・保存しません。

**別のHTMLに結果を保存する。** 対応Node.jsのCLIを使います。ZIPにはStateInkの画面で実際に書き出した未編集のサンプルJSON2点も付属します。展開した `review.mjs` のあるフォルダで、次の1行を試せます。

~~~sh
node review.mjs --compare-stateink demo/stateink-comparison/before-stateink.json demo/stateink-comparison/after-stateink.json --transition qa-link --expect qa-b qa-a --report stateink-comparison.html
~~~

**前後1本の照合だけ。** この例では A→B から B→A へ変わり、同じ矢印・イベント・端点2状態のままです。`--expect` の2つは **先に決めた反転後の移動元・移動先の状態ID**。前後のファイルを逆にしたり、同じファイルを2回指定したりすると保留です。ブラウザーで照合するだけならNode.jsは不要です。CLIで書き出した結果HTMLは閲覧専用で、開いても再照合しません。[自分の2ファイルで試す手順](docs/stateink-compare.md) · [保存済みHTML見本](docs/stateink-comparison-demo.html)。

## 実例を読む：StateInkの公開記録を照合

[StateInk PR #22](https://github.com/Cann10/StateInk/pull/22) では、CIは成功。矢印の向きは1/3という記録が残っています。向きの修正は元のPRの対象外です。**向きまで含む追加の受入案**に照らすと、記録上の合格5・要確認1・未確認1で保留です。

```sh
node review.mjs --replay-stateink --report stateink-report.html
```

開くのは `stateink-report.html`。付属の転記データを照合し、HTMLを新規保存するだけ。**StateInk本体・OCR・元のCIは実行しません。** 書き出せても保留のため終了1です。[判定の根拠と次の確認](docs/stateink-pr22.md)。

## 別々の作成役・検証役をつなぐ（架空データ限定）

ラベル集計とは別に、**空いていて、荷物が入り、最も小さいロッカー**を選べるかを試せます。目に見えた1件だけ直しても、空き状態や同じ面積の順序で落ちれば保留です。

```sh
node review.mjs --demo-ai-scenarios
node review.mjs --demo-ai-loop --case locker
```

作成役への提示は不一致1件と宣言データの文法だけです。全8条件が通った後に別の検証役が再計算し、確認して合格します。ロッカー・CSVとも架空データで、実際の予約・荷物・既存プロジェクトは扱いません。**AIを起動する機能ではありません。** Windowsではこの入口は未対応です。[役への依頼・再検証・保留の手順](docs/ai-roundtrip.md)。

### 保存済みの実証を再照合する（別添が必要）

`--verify-ai-evidence` は、正規の別添を既に持っている場合だけ使えます。公開ソースやnpmパッケージには実証ZIPを同梱しません。[実行手順と判定範囲](docs/archived-ai-evidence.md)。

## 自分の保存記録を、申告ごとに見る

保存済みの結果から申告ごとの最初と最後の判定を確認するには：

```sh
node review.mjs --claim-report saved.json claim-report.html
```

`node review.mjs --pr-summary saved.json` でPRに貼れる短文だけを出せます。元の個別記録と件数・判定が矛盾する場合は書き出しません。検査の再実行、出所の確認、自動投稿はしません。合格は記録の条件だけです。[出力例と共有範囲](docs/claim-report.md)。

## Codexをつなぐ前に（任意）

```sh
node review.mjs --codex-preflight
```

付属CSVの検査とHTMLが配布時と同じかを確認できます。**公式Codexへの接続テストではありません。** 認証情報や設定は読まず、CLI起動・通信・サインイン・モデル実行も行いません。同梱ファイルが一致していても公式接続は「未確認」（終了コード1）です。[判定の意味と次の一手](docs/codex-preflight.md)。

## まず実行せずに照合する

対応は **Node.js 22.13.0以降の22系、または24.0.0以上** です。`node --version` で確認してください。22.12以前の22系や23系では、アプリを動かさず更新を案内します。

展開したフォルダから、保存済みの架空の確認結果を読みます。

```sh
node review.mjs --claims demo/claims/fixed/claims.json
```

アプリもテストも起動しません。新しい候補の信頼が不明ならこの照合専用に留め、証拠を確認できないものはHOLD。生の `--json` は入力・期待値・実測値を含むため、共有には [安全な概要表示](docs/first-run.md) を使います。

**自分の概要JSONを開く別の画面：** `docs/result-view.html` で保存済みの概要を表示できます。内蔵例は冒頭のメモ見本とは別です。ここから検証は実行しません。

**30秒デモ｜保存したメモが消えた**

> 最終結果｜申告6件：合格6・要確認0・未確認0<br>
> 修正1回・検証2回。採用するかは人が判断します。<br>
> デモ：作成・検証役は台本。付属テストは実行しました。

Node.js 22.13.0以降の22系、または24.0.0以上。展開した `review.mjs` のあるフォルダで実行します。

```sh
node review.mjs --demo
```

同梱のメモアプリと用意済みの修正版をテストします。追加のインストールや有料APIは不要です。作成役と検証役は台本で、試験は実際に動きます。

![開き直すとメモが消える。検証役が作成役に差を返し、修正版で本文が残ることを確認。](docs/demo-ja.gif)

*実行履歴を30秒にまとめたGIFです。通常表示は上の最終結果3行だけです。*

## 自分の最初の1条件を用意する

名前が `run` でなくても、手元の関数をそのまま選べます。例は「前後の空白を取る」関数 `trimLabel` に、空白つきの文字列を渡す設定です。

```sh
node review.mjs --init-claims my-check --export trimLabel --case "前後の空白を取る" "  Latte  " "Latte"
```

これは**準備だけ**です。アプリを読み込んだり、勝手に実行したりはしません。[信頼済みの単体ファイルを置いて実際に測る手順](docs/first-run.md#named)へ。

- 関数名が違う → **未確認**。接続先を直します。アプリの不具合とは決めません。
- 関数は期待どおりに動いたが、自己テストがない → **未確認**。
- 関数を呼んで例外が出た、または値が違った → **要確認**。

1例の一致では、固定値を返すだけの関数や、意味のない自己テストを見抜けないことがあります。別の出力になる例も試してください。

## 合格の根拠

1. **実測**：自己テストだけでなく指定した動作を試します。
2. **申告との照合**：機能IDごとに、その版の期待と実測を比べます。
3. **再試験**：修正後も同じ条件で確かめます。
4. **独立**：合格条件と検証コードは作成役に変更させません。
5. **記録**：版・試験・条件のハッシュ、判定、差分を残せます。
6. **未確認**：足りない証拠を合格に数えません。

別実験では実AIの修正を同じ独立テストで再確認できました。ラベル整形は3/4→4/4、家計簿CSVは4/7→7/7、予約枠判定は5/8→8/8。配布CLIがAIを起動した実験ではありません。[実測と限界](docs/live-pilot.md)

## 何が直ったのか、後から見る

履歴を残すには、実行時に新しいファイル名を指定します。既存のファイルは上書きしません。

```sh
node review.mjs --demo --audit audit.json
```

`audit.json` で初回の **合格1件・要確認4件・未確認1件** から、修正版の6件合格までを追えます。検証役は同じ条件で再テストします。

- **要確認｜保存**　作成役のテストは `Saved` が返れば合格。検証役が同じ保存先で開き直すと、書いたはずの `mint` ではなく `null` が返りました。検証役はこの差を作成役に返し、修正版で `mint` が残ることを確認しました。
- **未確認｜全削除**　検証役が試すと残りは0件。でも、作成役のテストがありません。未実装とは決めつけず、テストを追加してからもう一度確かめます。
- **合格｜件数**　2件入れると2件と返りました。合格は試した条件の範囲に限ります。

<details>
<summary>ほかの要確認3件と、修正前後の記録を見る</summary>

- **検索**：`MINT` で `mint` が見つかりませんでした。
- **書き出し**：文字列にない `toMarkdown()` を呼び、`TypeError` になりました。
- **ピン留め**：作成役のテストが関数を呼ぶだけで、結果の比較が0件でした。

保存済みの記録と実装を照合するだけなら、次の2つを別々に実行します。最初は終了コード1（保留）、次は0（合格）です。`--claims` はアプリを実行しません。

```sh
node review.mjs --claims demo/claims/broken/claims.json
node review.mjs --claims demo/claims/fixed/claims.json
```

</details>

## どこで人に戻す？

初回の検証に加え、既定は修正・再検証3回までです。人が確認すべき仕事で時間・費用を使い続けないための初期上限で、最適値や総費用を保証するものではありません。通らない場合は **HOLD（人の確認待ち）**。次の場合は早めに止まります。

- 同じ実装が戻ってきた、同じ指摘が続いて進展がない、または解消した問題が再発した。
- 検証役の動作記録が取れない、または確認する条件が途中で変わった。
- 権限が足りない、連携処理に失敗した、時間切れになった。

## 自分のプロジェクトにつなぐ

**作成役だけを差し替えられます。** `runLoop` の `maker` に別の関数を渡しても、検証役や合格条件はそのままです。[同じ試験に2つの作成役をつなぐ例](docs/claims.md#handoff)では、片方は1回の修正後に、もう片方は初回に6件すべて合格します。

CLIから試すなら、[許可したローカル作成役との往復](docs/stdio.md)。同梱の台本プログラムを使い、実際の独立テスト・差し戻し・再検証・HOLDを確認しています。既存のリポジトリは編集せず、新規作業場だけに候補を置きます。

[接続ガイド](docs/claims.md)に沿って、`runLoop` に作成役と検証役を接続します。最初に「何ができれば合格か」を決めてください。試していない箇所のダミーや、存在しないAPIをすべて見つけることはできません。合格しても自動でマージや公開はしません。

### 費用とAIの接続

ソースはMITライセンスで公開しています。共通APIキーや開発者運営の実行サーバー・中継はなく、固定テストと判定は手元で動きます。自分のClaude Code・Codex・APIを接続する場合、認証・送信・契約と従量料金は利用者のクライアント側です。本ツールにキーを渡さず、接続の前に外部へ送る範囲を確認してください。[公式仕様に沿った接続案](docs/connect-local.md)。一般用途の公式ベンダー連携は未対応です。Claude Code は架空データ限定の実験機能です。料金実測はありません。[公開前に残る確認](docs/publication-readiness.md)。

[保守中のNode.js LTS](https://nodejs.org/en/about/previous-releases)の最新パッチをおすすめします。22系の下限は[Node.jsの権限制限を使う標準フラグ](https://nodejs.org/download/release/v22.13.0/docs/api/cli.html#--permission)に合わせています。過去の検証ではLinux上のNode.js 22・24で確認しています。[確認範囲](CHANGELOG.md)。対象アプリのNodeを変更する必要はありません。GitHubでソースを配布しています。npmには公開していません。

<details>
<summary>ローカルのnpmパッケージで試す場合</summary>

`runtheclaim-0.5.0-stdio.28.tgz` のあるフォルダで実行します。ソースから作る場合は、先に `review.mjs` のあるフォルダで `npm pack` を実行してください。

```sh
npx --offline --yes --package=./runtheclaim-0.5.0-stdio.28.tgz runtheclaim --demo-coverage --report csv-coverage.html
```

作られた `csv-coverage.html` を開いてください。この付属例は書き出しに成功しても保留（終了1）です。事前に `node --version` を確認してください。Node.js 22.12.0は対象外です。実行名は `runtheclaim` です。旧 `feature-evidence` も同梱する互換コマンドで、どちらも未公開です。このパッケージはCLI実行用です。画面・GIF・stdioサンプル・実証・雛形の継続利用には展開したソースZIPを使ってください。

</details>

従来のビルド判定：[操作記録との照合](docs/ja.md) · [CIの設定例](docs/ci.md) · [ほかの手段との比較](docs/alternatives.md)

## ライセンスと配布の状態

RunTheClaimのライセンス文面は [MIT（2026 Cann10）](LICENSE) です。依存や第三者の素材に別の条件がある場合は、[その条件](THIRD-PARTY-NOTICES.md)が適用されます。npmには公開していません。

実装・テスト・文書作成にはAIを利用しています。

### Claude Code 限定パイロット（任意）
[架空データで修正→別セッションの確認→ローカル再検証](docs/claude-pilot.md)。通常の使い方はオフラインです。Claude Code を呼び出すのは明示的にオプトインしたときだけです。Windowsの .27 では、架空の状態遷移1件で修正・別セッションの判定・ローカル再検証までPASSを確認しました。任意のリポジトリを自動修正できることは確認していません。

### Codex 限定パイロット（任意・Mac）
[架空の状態遷移だけを使う公式Codexパイロット](docs/codex-pilot.md)。一般のコード修正ではなく、修正案、別スレッドのレビュー、手元での再検証を1件だけ試します。
2026-12-20、Apple Silicon Macの公式Codex CLI 0.173.0で実行し、別スレッドのレビューとローカル再検証3/3が合格しました。対象は架空の状態遷移1件だけで、Windowsネイティブの公式Codexは未対応です。上記のWindowsでのClaude Code検証とは別の結果です。
