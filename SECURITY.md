# 実行前の確認 / Safety before running

## 日本語

`--init-claims` は準備だけです。生成した `checks.mjs` を直接実行すると、候補ファイルの読み込み時を含めて通常のNode.js権限で動きます。`--export` は関数を選ぶだけで、隔離にはなりません。確認済みの単体ファイルと架空の例だけを、通信を遮断し、秘密を置かない使い捨て環境で試してください。

- **実行するものを決める。** `--connect` は `--allow-local-maker` で明示的に許可します。信頼済みの作成役・候補・固定チェッカーだけを、秘密のない使い捨ての作業場で使ってください。許可後は修正版も中間承認なしで実行します。シェルは介さず、人が決めた実行先・引数・作業先を使用。通常の作成役には明示的な環境変数を渡さず、検証役には照合IDを指定します。WindowsではNode/libuvの自動補完を避けるため、OSディレクトリと作業場のHOME/TEMPだけを明示し、PATH・ログオン先・ユーザー名・ドメインは空にします。秘密やその他の親環境変数は引き継ぎません。OSが補う値は環境により異なる可能性があります。これはOSのファイル・ネット隔離ではありません。未信頼コードやリポジトリは実行しないでください。
- **監査と出力を区別する。** 通常は最終結果だけ。任意の `--progress` は状態と回数、`--audit 新しい名前.json` は版・条件・チェッカーのハッシュ、機能ID、判定と停止理由などを新規保存します。例：`save / behavior_mismatch / [private]`。監査はソース、依頼文・AI応答の全文、例外詳細を収めず、確認値は既定で伏せます。ただし各回の候補ファイルは別の作業場に残ります。作業場は非公開にし、IDや公開サンプル指定にも個人情報や秘密を入れないでください。`--claims --json` と元のテスト記録は確認値を含み得るため、監査と同じ扱いにせず共有前に中身を確認してください。
- **外部のAIは別扱い。** このツールはAPIキーを求めず、運営側の中継もありません。自分でつないだクライアントは、依頼やコードをその提供元に送る場合があります。送信先・範囲・料金・クライアント側の記録を別に確認し、ツールやチェッカーに認証情報を渡さないでください。
- **上限と合格の意味。** 3回は初回チェック後の修正の初期上限で、最適値・時間・費用の保証ではありません。必要な証拠・権限がない、進展がない、期限や上限に達した場合はHOLD。PASSは固定した試験の範囲に限ります。ハッシュは版の照合用で、作成者の証明ではありません。採用・マージ・公開は人が判断します。

## English

`--init-claims` sets up files only. Running the generated `checks.mjs` directly runs code with your normal Node.js permissions, including at module-load time. `--export` only identifies a function; it is not isolation. Use reviewed, standalone code with fictional samples in a disposable environment with no secrets or network access.

- **Run only what you trust.** `--connect` requires the explicit `--allow-local-maker` flag. Use a trusted maker, candidate and fixed checker in a disposable workspace without secrets. Once authorized, revised candidates run without another approval. Commands use fixed executables, arguments and workspaces without a shell. The maker normally receives an explicitly empty environment; the checker receives the verification ID. On Windows we explicitly supply the system directory and disposable workspace HOME/TEMP values, with PATH and account/logon fields blank, rather than inheriting the standard values that Node/libuv would fill. Other parent environment values are not forwarded. Platform-supplied variables may still vary. This is not OS filesystem or network isolation. Do not run untrusted code or repositories.
- **Know what is recorded.** The default output is the final result. Optional `--progress` reports state and round. `--audit new-file.json` creates a new file with artifact, policy and checker hashes, claim IDs, outcomes and stop reasons. Example: `save / behavior_mismatch / [private]`. The audit does not retain source, full prompts, full AI replies or exception details; observed values are masked by default. Candidate files still remain in the workspace. Keep the workspace private and sensitive data out of IDs and public samples. `--claims --json` and raw test records can include actual values; inspect them before sharing.
- **An external client is separate.** There is no shared key or service relay. A client you connect may send requests or code to its provider. Review its destinations, data, charges and logs separately; keep credentials out of this tool and checker.
- **A cap is not a guarantee.** Three repairs following the first check is a starting limit, not an optimum or a guarantee of time or cost. The loop can return HOLD earlier when evidence or permissions are missing, progress stalls, or time runs out. PASS covers the pinned checks only. Hashes identify the checked version, not its author. A person decides whether to accept, merge or publish.
