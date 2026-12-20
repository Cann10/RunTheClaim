# 手元のAIを作成役につなぐ / Bring your own AI

[English](#english) · [デモと実AIの実証結果](live-pilot.md)

**このページはベンダー接続の設計です。** Claude Code・Codex・OrcaやAPI向けの変換プログラムは同梱せず、実接続も未検証です。同梱の[ローカルstdioの台本例](stdio.md)とは別です。このCLIからキーを発行・入力・送信する手順ではありません。

## 日本語

1. **起動前に、誰に何が送られるかを確認する。** 選んだクライアントが、依頼・渡した差分・読み取れるコードを提供元に送る場合があります。送信と料金に同意してから、自分で認証したクライアントを使います。APIキーはRunTheClaimの引数、設定、環境変数、テスト、監査に渡しません。クライアント側だけで管理してください。
2. **作業先を分ける。** 最初は架空のファイルだけをコピーした使い捨ての作業場を使い、本番リポジトリや個人データは開きません。作成役に渡すファイルと編集範囲を利用者が固定します。独立テスト、合格条件、成果物の取り込み先は作成役の外で管理します。権限の迂回や未確認のフック・MCPの有効化で解決しません。
3. **作成役から受け取るのは申告IDだけ。** 既に許可したクライアントを、利用者が用意するローカルの `maker` 関数から使います。依頼と、2回目以降の必要な差分だけを渡します。応答は `{"claimed":["save"]}` のように受け、合意済みのID集合と完全一致することを自分の関数で確認します。パスは関数の外側で固定し、モデルが返したコマンド、実行ファイル名、引数、パスを採用しません。

| クライアント候補 | 自分で接続する際に確認すること |
|---|---|
| Claude Code | `-p`、`--output-format json`、`--json-schema` で応答の `structured_output` だけを取り出す構成。拒否などで項目がない場合は中止します。作業場とツール権限は別に設定します。設定を読み込む非対話実行を未確認のリポジトリで起動しないでください。公式の bare モードを選ぶ場合は、契約ログインと認証方法が異なります。[非対話実行](https://code.claude.com/docs/en/headless#get-structured-output) · [権限設定](https://code.claude.com/docs/en/permissions) |
| Codex | `codex exec` の `--output-schema` で最終応答を絞ります。必要なら `--output-last-message` の保存先も利用者が固定し、非公開の一時領域で扱います。まず読み取り専用で試し、編集を許すときだけ隔離した作業場に限定します。プロジェクトの信頼・MCP設定も先に確認します。[非対話実行](https://learn.chatgpt.com/docs/non-interactive-mode#create-structured-outputs-with-a-schema) |
| APIクライアント | 利用者の側で認証済みのクライアントを使って `maker` を用意します。RunTheClaimにキーを教える方法ではありません。契約・送信・利用上限はクライアント側で管理します。 |

接続の口は [`runLoop` の作り方](claims.md#handoff) の `maker` です。`maker` が返すのは `{manifest, claimed}`。 `manifest` は利用者が管理する版のパスです。許可がない場合は `{blocked:'permission'}`、必要な応答や結果がない場合は `{blocked:'evidence'}`。応答の全文や標準エラーは保存せず、スキーマで絞ったデータだけを受け取ります。シェル文字列を組み立てて実行する接続は避けます。

検証役はAPIキーを持たず、別プロセスで人が決めたローカルテストだけを実行します。実行する候補コードは事前に信頼できる範囲に限定し、検証役へキーや環境変数一式を引き継ぎません。合格しても、自動でマージ・リリースする仕組みではありません。

無料公開を予定しているのはツール本体です。共通キー、開発者運営の実行サーバー、中継APIはありません。付属デモ・ローカル検証はAI料金なし。利用者のクライアントによる利用は、提供元の契約・従量料金の対象になり得ます。

## English

**Vendor integration design only.** No Claude Code, Codex, Orca or API adapter is bundled or tested here. The [scripted local stdio example](stdio.md) is separate and does not launch a vendor client.

1. **Review what will leave your machine before connecting.** Your authenticated client may send the task, selected findings and files it can read to its provider. Approve the scope and applicable provider charges first. Put credentials only in the client's own configuration or authentication context. Do not pass them to RunTheClaim, the tests or their logs.
2. **Stage a disposable workspace.** Start with synthetic files. Pin readable files and permitted edits before starting the client; keep the approved checker and policy outside maker control. Review permissions, hooks and MCP settings rather than bypassing approval. Do not use production repositories or private data for a first run.
3. **Accept claim IDs, not instructions.** A caller-owned `maker` may use Claude Code's `-p`, `--output-format json` and `--json-schema` to read just `structured_output`, or Codex's `codex exec --output-schema` to read the final response (optionally through a fixed, private `--output-last-message` path). See [Claude Code automation](https://code.claude.com/docs/en/headless#get-structured-output), [Claude Code permissions](https://code.claude.com/docs/en/permissions) and [Codex non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode#create-structured-outputs-with-a-schema). Start non-interactive clients only in a reviewed workspace: Claude Code can load project hooks and MCP config, and its bare mode uses a different authentication path. An authenticated API client can play the same role. Parse only a known payload such as `{"claimed":["save"]}`; require the exact approved ID set. Do not turn model-supplied text into a shell command or use it as an executable name, option or path.

Your code supplies the fixed candidate `manifest`, then returns `{manifest, claimed}` via [`runLoop`](claims.md#handoff). If permissions or evidence are missing, return `{blocked:'permission'}` or `{blocked:'evidence'}`. Run only pre-approved local tests in a separate credential-free checker. Don't retain full model output or raw provider diagnostics. Passing does not merge or publish anything.

The tool is intended to be free. The demo and local checks incur no AI charges. There is no shared credential, developer-operated execution server or proxy. If you bring a client, it handles authentication, provider communication and any plan or usage charges; this package has no credential intake, storage or forwarding.

