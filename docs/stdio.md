# 固定のローカル作成役をつなぐ / Connect a local maker

[English](#english) · [安全と記録](../SECURITY.md)

**合意済みの実験用コードと独立テストに限ります。** この接続口は、利用者が明示した作成プログラムと候補コードをローカルで実行します。シェルを介さず明示的に子の環境変数を指定しますが、プラットフォームにより標準変数が補われる場合があり、**OSの隔離機能やネット遮断ではありません。** 起動するプログラムが内部で使う機能や、孫プロセスまで制約する機能ではありません。 本番リポジトリ、未確認のコード、秘密のある作業場では起動しないでください。採用・マージ・公開は別に人が決めます。

**Windowsネイティブ:** .28の同梱作成役はNode/libuvの標準変数補完で失敗しました。.29でWindowsに必要なOSディレクトリと使い捨ての作業場を指定し、親のPATH・アカウント情報等を引き継がず、固定ローカル作成役・独立検証役の往復を実測確認しました。[Windows実測記録](windows-native-smoke.md)。Windowsで動く別入口のClaude Code限定実証と混同しないでください。

## まずローカルで試す

Node.js 22.13.0以降の22系、または24.0.0以上が必要です。対応外なら接続や監査ファイルの作成は行いません。展開したソースのルートで、名前が未使用のサンプル用フォルダを選びます。セットアップだけではテストも作成役も動きません。

```sh
node demo/stdio/setup.mjs local-stdio-demo
node review.mjs --connect local-stdio-demo/config.json --allow-local-maker --progress --audit local-stdio-demo/audit.json
node review.mjs --summary local-stdio-demo/audit.json --json > local-stdio-demo/summary.json
```

作成プログラムは**同梱の無害な台本**です。独立した実行では、自己テストが「文字列」とだけ確認する一方、実測に余計な空白があり最初は不一致です。差分がstdinへ返った後に候補が変わると、同じ検証を再実行して合格1件になります。通常の最終表示と監査から、修正1回・検証2回を確認できます。実際のAI製品は起動していません。

`docs/result-view.html` をブラウザで開き、`local-stdio-demo/summary.json` だけを選ぶと、安全に絞った同じ概要を読めます。元の `audit.json` はprivate領域に残します。概要の表示はテストを再実行せず、採用判断でもありません。

繰り返しHOLDを試す場合は、別の新規フォルダで `node demo/stdio/setup.mjs hold-stdio-demo repeat` を実行し、そちらの設定で同じように接続します。同じ候補が返るため停止し、終了1です。

## 自分で選ぶプログラムにつなぐ場合

1. 送信してよい範囲と、提供元の契約・料金を確認します。利用者が管理する固定プログラムを準備します。プログラムに渡す作業説明・ソース・見せる差分は架空または許可済みデータだけにしてください。未認証のままプロバイダへ接続したり、権限を広げたりしません。
2. [JSONを書かずに作る雛形](first-run.md)の1条件を人が整えます。接続版では `claims.json`、人が決めた `checks.mjs`、候補 `candidate.mjs`（初回は無くても可、単一のモジュール）が対象です。条件とテストを作成役に変更させません。検証コードはこのCLIに同梱の `claims.mjs` だけに依存する想定です。
3. 生成サンプルを参照して自分で設定ファイルを用意します。 `manifest` と `workspace` は設定からの相対パスまたは絶対パス。 `workspace` は**存在しない新規ディレクトリ**を指定します。 `maker.executable` は信頼した実行ファイルの絶対パス、`maker.args` は人が固定した配列です。秘密を設定や引数に含めません。`--allow-local-maker` を明示しないと起動せずHOLDになります。

```json
{
  "schema": 1,
  "task": "Trim the synthetic label without changing its spelling.",
  "manifest": "approved/claims.json",
  "workspace": "staged",
  "maker": {"executable": "/absolute/path/to/reviewed-program", "args": []},
  "maxRepairs": 3,
  "timeoutMs": 10000,
  "publicSamples": ["  Mint  ", "Mint"]
}
```

- **stdin** に1個のJSON：`{schema:1,task,round,feedback,source,claimed}`。初回の `feedback` は `null`、元の候補がない場合の `source` も `null`。差分の値は標準で伏せ、公開可能な架空値だけを `publicSamples` に入れます。
- **stdout** に1個のJSON：`{claimed:[...],source:"単一候補の内容"}` または `{blocked:"permission"}` / `{blocked:"evidence"}`。申告IDは固定条件と一致させます。追加フィールド、ログ混入、過大出力、コマンドやパスの持ち込みは許しません。受け取った文字列は、元のリポジトリに適用せず新規作業場の候補ファイルとしてのみ保存します。
- **検証**：別Nodeプロセスに人の固定チェックを渡し、照合します。補助的にNodeのファイル読み取り権限を絞りますが、[Nodeの権限機能](https://nodejs.org/api/permissions.html#permission-model)は悪意あるコードを隔離する機能ではありません。候補の実行に先立ち、ワークスペース全体を信頼できる範囲に制限してください。
- **出力**：最終結果はstdout 1回。`--json` は監査、`--audit` は新規名の場合のみ保存、`--progress` はstderrに固定状態 `starting`、`checking`、`repair` と回数だけを出します。コマンド・内部パス・ソース・キー・子プロセスの生ログは進捗に載せません。監査ファイルは合意済みのIDと公開指定の値を含み得るので非公開で扱います。
- **停止**：初回に加えて既定は修正3回まで。進まない、適合する証拠がない、承認不足、時間切れ等で止まります。これは提供元への呼出回数や総料金を保証しません。終了0は設定した条件のPASS、終了1はHOLD、終了2は設定や呼出のエラーです。

## 料金と製品別の制約

このツールに共通キー・実行サーバー・仲介APIはありません。使う人が選んだクライアントだけが提供元と通信し、認証・契約を管理します。従量の概算は、呼出ごとの入力・キャッシュ読み書き・出力を提供元の区分ごとにトークン数×単価で足し、別料金があれば加えます。サブスクは契約条件によります。こちらの実験で課金用トークンや料金は計測していません。

[Claude Code / Codexの公式仕様に基づく接続案](connect-local.md)や [Orcaなど、普段の画面で要約を読む手順](first-run.md) は別です。ベンダーCLIにこの設定をそのまま渡せるわけではありません。本人が認証・送信を承認したクライアント用の変換プログラムが必要で、接続済み製品も対応バッジもありません。

## English

**For reviewed code and independent checks in a disposable workspace only.** No shell and an explicit child environment do not constitute OS isolation or network blocking. In .29, native Windows `--connect` passes the fixed local fixture after explicitly supplying minimal Windows context, without inheriting the parent PATH or account fields. Live provider calls are not part of this test. The adapter may start subprocesses; the deadline is not a guarantee that descendants stop. Do not run untrusted repositories or use a workspace containing secrets. You must decide whether to accept or publish the result.

Use Node.js 22.13.0 or later in the 22.x line, or 24.0.0 or newer. Run the three commands above from the extracted source. Setup writes a new local configuration, not a credential or an actual agent. The bundled maker is a **scripted local fixture**. A real fixed checker catches one mismatch, then passes the corrected sample after one repair. Run the setup with `repeat` in another folder to observe HOLD. Open `docs/result-view.html` and choose only the exported summary; keep raw evidence and audit files private.

The config pins one user-reviewed executable and its arguments. `--allow-local-maker` opts in explicitly. The child receives one JSON object with task, round, feedback, source and claim IDs. The only accepted reply is one JSON result containing the required IDs and the one candidate's text, or a blocked reason. No reply field is treated as a command or file path. Only a separate new staging folder is written. A reviewer-owned checker runs in a fresh Node process. The current connector is scoped to one standalone module and the generated check format.

Optional progress writes only state and round on stderr. The final result stays on stdout. Save full audit only to a new private file. No credentials, raw child logs or candidate source are emitted as progress. The default of three repairs is a starting attempt budget, not a bill or API-call cap. No vendor authentication or external execution occurred in this test; configured client connections require your own review, permission and billing account.

