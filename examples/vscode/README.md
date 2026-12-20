# VS Codeで保存済みの判定を見る

毎回コマンドを入力せず、VS Codeの **Tasks: Run Task（タスクの実行）** から、保存した判定を見るための例です。表示だけで、アプリや検証コードは実行しません。拡張のインストールも不要です。

1. **信頼できるフォルダでのみ**使います。確認済みの配布ZIPを `tools/runtheclaim/` に展開し、既に保存した判定を `local-review/audit.json` に置きます。Node.js 22.13.0以降の22系、または24.0.0以上が `PATH` に必要です。
2. [タスク例](result-summary.tasks.json)を読み、必要なら自分で `.vscode/tasks.json` に追加します。ファイルがある場合は上書きせず、既存の `tasks` に1項目を追記します。
3. コマンドパレットで **Tasks: Run Task → RunTheClaim: 保存された判定を表示** を選びます。結果はVS Codeのタスクパネルに3行で表示されます。出力するのは最終状態・件数・定型の理由のみです。

フォルダを開いただけでは動かず、設定・ライブ進捗・AI接続・外部への投稿は行いません。`--summary` の終了0は表示成功で、**HOLDも終了0**です。目視で判定を読み、採用判断は人が行います。モデルの応答・元ログ・設定・実装を共有しないでください。

[VS Code Tasksの公式ガイド](https://code.visualstudio.com/docs/debugtest/tasks#run-behavior) · [processタスクの公式形式](https://code.visualstudio.com/docs/reference/tasks-appendix)

**確認範囲**：同じ固定プロセスと引数を隔離したLinuxで実行し、保存済みのHOLD／PASSは0、形式エラーは2、元ファイルは未変更と確認。VS Code本体でのボタン操作は未確認です。

## English

Optional, manual setup for a trusted VS Code workspace. Put the unpacked, reviewed CLI at `tools/runtheclaim/` and a saved audit at `local-review/audit.json`. Review the [task template](result-summary.tasks.json) and add it to your existing `.vscode/tasks.json` without replacing other tasks. In the Command Palette, choose **Tasks: Run Task** and the RunTheClaim task. The task panel displays a fixed summary using a supported Node.js version (22.13.0+ in the 22.x line, or 24+), without running checks. It never runs on folder open, installs an extension or posts externally. Exit 0 means the report was displayed, not that it passed. The exact process arguments were tested on Linux; the VS Code UI itself was not tested.
