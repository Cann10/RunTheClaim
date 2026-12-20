# JSONを書かずに1条件を用意する / Set up one check

[English](#english)

Node.js 22.13.0以降の22系、または24.0.0以上で、`node --version`を確認し、展開した `runtheclaim` フォルダから始めます。例は架空の入力です。キー・機密コード・実ユーザーデータは入れません。

```sh
node review.mjs --init-claims local-review
node review.mjs --claims local-review/claims.json --json > local-review/first-result.json
node review.mjs --summary local-review/first-result.json --json > local-review/summary.json
```

最初の `--claims` は **HOLD（終了1）** が正常です。候補ファイルと実行結果がまだないためです。次の `--summary` は保存済み結果を小さく表示するだけ。元の記録の件数や判定に矛盾があれば書き出しません。CLIが以前の判定を再実行したり、ファイルの真正性を確かめたりするわけではありません。終了0は「表示できた」の意味で、合格とは別です。連結コマンドの `&&` は使わず上から個別に実行します。`>` の出力名は新しい名前にしてください。

[1枚のHTMLに保存する](report.md)こともできます。[オフラインの結果画面](result-view.html)をブラウザで開き、`local-review/summary.json` を選ぶと、判定と3区分の件数を読めます。画面ファイル自体に外部通信はありません。概要を読む操作にはブラウザーのJavaScriptが必要です。JavaScriptを使わない場合は[付属の静的見本](claim-coverage-try.html)を開いてください。`--summary local-review/first-result.json` で画面を使わずに同じ情報を読めます。

<a id="named"></a>
## 自分の名前付き関数で試す

まず自分で出力を決めます。たとえば `trimLabel` なら、`  Latte  ` を `Latte` にするという1例です。次のコマンドは**新しい設定だけを作り**、アプリを探したり実行したりしません。READMEから実行済みなら繰り返さないでください。

```sh
node review.mjs --init-claims my-check --export trimLabel --case "前後の空白を取る" "  Latte  " "Latte"
```

1. 自分で安全を確認した**単体のESモジュール1ファイル**を、`my-check/candidate.mjs` という名前でコピーします。リポジトリ本体は変更しません。外部の依存・起動処理・通信のないものに限ります。手元で試すだけなら、次の小さな例を保存できます。
2. `my-check/checks.mjs` とコピーした候補を読み、実行を許可してよいか判断します。下の実行は通常のNode.jsと同じ権限で、読み込み時の処理も走ります。**自動隔離はありません**。認証情報のない、通信を遮断した使い捨て環境以外で動かさないでください。
3. `run.json` が存在しないことを確認し、CLIのあるフォルダから下の2行を順に実行します。`>` は同名ファイルを上書きします。WindowsではコマンドプロンプトかPowerShell 7を使い、出力はUTF-8とします。

```js
// my-check/candidate.mjs
export const trimLabel = text => text.trim();
export const selfTests = {
  'first-check': t => t.equal(trimLabel(' Ice Tea '), 'Ice Tea')
};
```

```sh
node my-check/checks.mjs > my-check/run.json
node review.mjs --claims my-check/claims.json
```

この例は合格1件。別の入力で内部の空白が残るかも自己テストしています。自己テストを省いた場合は、動作が一致しても「未確認」。`trimLabel` がない、または関数でなければ「未確認・指定した関数につなげません」。別の関数は探しません。実際の呼び出しで例外が出たり、値が違ったりすれば「要確認」。失敗した自己テストや比較0件も「要確認」のままです。自己テストの質は保証しません。固定値を返すだけでもこの1例に偶然一致し得るため、出力の異なる2例目は別の新規フォルダで確かめてください。

`--export` は `--case` の前に指定します。1〜64文字の英字・数字・`_`・`$`（先頭は数字以外）からなる名前1つのみ。ファイルパス・コマンド・プロパティの連結指定は使えません。省略時は `run` です。生成時に関数名とチェックを固定するので、名前を変える場合は新しいフォルダで作成・再測定します。過去の雛形は自動で変換しません。生のデータやシェル履歴に残る入力は架空値だけにしてください。

## 関数名を省略した入力例

```sh
node review.mjs --init-claims upper-check --case "Uppercase label" "mint" "MINT"
```

最後の3個は「確認したいこと」「試す入力」「期待する出力」です。初回の形では短い文字列1条件だけを扱います。新規フォルダに `claims.json`、独立チェックの雛形 `checks.mjs`、説明を書きます。既存フォルダには上書きせず、この操作はテストを実行しません。シンボリックリンクを経由しない、使い捨ての作業先を選びます。

対象は同じフォルダの `candidate.mjs` に置いた、レビュー済みの単一JSモジュールです。雛形はその `run(input)` を呼び、`selfTests['first-check']` を確認します。確認方法が合わないときは、人が雛形の検証コードを調整します。候補を置くだけでは合格しません。安全を確認した上で、生成された `START.md` に沿って独立テストを明示的に実行し、新しい `run.json` を用意してください。続けて `--claims` で照合します。生成した検証コードは作成時のローカルCLIを読み込むので、そのCLIを移動した場合は雛形を見直してください。

<details>
<summary>最初の架空例をHOLDから合格にする</summary>

コンテンツを確認した上で、最初の例の `local-review/candidate.mjs` を新規作成します。

```js
export const run = input => input.trim();
export const selfTests = { 'first-check': (t, input) => t.equal(run(input), 'Mint') };
```

`run.json` と `verified-result.json` がないことを確認し、ソースCLIのあるフォルダで実行します。これは利用者が明示的に同梱の小さな例を試す操作です。

```sh
node local-review/checks.mjs > local-review/run.json
node review.mjs --claims local-review/claims.json --json > local-review/verified-result.json
node review.mjs --summary local-review/verified-result.json
```

合格1件と表示されます。候補を編集したら、前回の合格を使い回さず、新しい記録を取得します。

</details>

## いつもの画面で結果を読む

**貼るのは要約だけ。** `first-result.json` や生の監査にはアプリの情報が入り得ます。共有に回すのは、内容を見た上で `--summary` の出力か、その `summary.json` に限ります。

- **Orca**：作業場のターミナルで `--summary`。共有してよい結果を選択して [Add to chat](https://orca.dev/docs/agents/native-chat#composer) を使います。下書きを送るかは本人が判断します。
- **Claude Code / Codex**：同じ要約を本人が貼るか、対応画面で要約ファイルだけを添えます。[Claude Code Desktop](https://code.claude.com/docs/en/desktop#add-files-and-context-to-prompts) · [Codexのプロンプト](https://learn.chatgpt.com/docs/prompting)。設定や通知はこのCLIから操作しません。
- **VS Code**：統合ターミナルから `--summary` を実行。繰り返すなら同じ固定コマンドを、自分で確認した [VS Code Task](https://code.visualstudio.com/docs/debugtest/tasks) に入れます。[そのまま読める手動Task例](../examples/vscode/README.md)もあります。専用拡張はありません。
- **PR / GitHub Actions**：信頼したワークフローが既に保存した判定を読む場合だけ、公開可能な要約を [Actions Summary](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#adding-a-job-summary) に出せます。例は下記。旧 `--ci` は別のビルド審査用で、`--claims --ci` ではありません。

```sh
node tools/runtheclaim/review.mjs --summary private-review/result.json --en >> "$GITHUB_STEP_SUMMARY"
```

外に出してよい件数・状態かは先に確認してください。未信頼PRのコードや添付を実行する設定は作りません。このコマンドは既存の検証を再実行せず、チェックの終了コードやブロックの設定を置き換えません。どの画面にも自動投稿せず、実際の連携操作は未検証です。

## English

Use Node.js 22.13.0 or later in the 22.x line, or 24.0.0 or newer. Check with `node --version`. From the extracted source, run the three commands at the top **separately**. The first creates a new private folder and one example without editing JSON, running a test or overwriting a directory. The second correctly exits 1 (HOLD) when there is no candidate or evidence. View the saved result with `--summary`, or export `summary.json` as shown above and select it in [the offline viewer](result-view.html). A summary command can exit 0 while displaying HOLD. It does not authenticate a supplied report or rerun any code.

For a named function, use the command shown in the [named example](#named) once. Copy one reviewed, self-contained ES module to `my-check/candidate.mjs`, not a repository. Inspect it and the generated `checks.mjs` before choosing to execute either. Running the checker directly uses the current account’s permissions, including at module-load time. Use a disposable environment with networking disabled and no secrets. Save the record with `node my-check/checks.mjs > my-check/run.json` only if the output does not exist; use `node review.mjs --claims my-check/claims.json --en` to compare it. A callable `trimLabel` without `selfTests['first-check']` stays unverified even on a match. A missing export does not trigger a fallback or a repair. A thrown application error and wrong results are still flagged. `--export` before `--case` accepts a single ASCII identifier, 1–64 characters; defaults to `run`. Use a fresh folder for another example or a different name. Older generated checkers do not change automatically.

For three short synthetic strings of your own, use `--init-claims my-check --case "what to check" "input" "expected"`. Add a **reviewed** standalone `candidate.mjs` exporting `run(input)` and `selfTests["first-check"]`. Follow the generated `START.md` to opt in to the local checker and save a new `run.json`; nothing runs when you initialize. The generated check references the local source copy, so keep that copy in place or review the path when moving it.

To read it in your own tools, run the fixed summary command in Orca's terminal or VS Code ([manual task example](../examples/vscode/README.md)), pass only a reviewed summary to Claude Code or Codex, or append the fixed summary to an approved GitHub Actions Summary as above. This candidate does not install extensions, edit client settings, configure GitHub or post messages. Neither the client integrations nor a GitHub workflow run are claimed as tested.

