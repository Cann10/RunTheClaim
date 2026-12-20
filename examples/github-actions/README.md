# 固定例だけを回す手動CI（未設置）

`fixtures-only-ci.yml` は `examples/` に置く例です。**GitHubに登録・実行していません。** 本人が実施を承認したうえで、既存workflowと外部通信の条件を見直してから、別途設置します。既存のpush・PR起動と置き換わるものではありません。

- 既定ブランチの手動起動だけを想定。未審査のPRやユーザー入力のコマンドを走らせません。`contents: read` のみ、credential永続化・npmキャッシュ・サブモジュールなし。トークンやシークレットの設定、OIDC、公開、PR書き込み、ログ／成果物のアップロードはしません。
- runnerの取得・checkout・Node setupはネットを使い得ます。固定スモークの対象は合成デモとローカル照合だけ。外部AI・npmの公開操作・本番データを使いません。OSやネットの隔離を保証するCIではありません。
- Linux／Windowsを各2つのNodeで予定。実行が成功しても、OS実機やnpmパック、ブラウザーUI、統合の証明ではありません。失敗は隠さず、版・ランナーとともに記録します。

参照：[GitHubの権限記法](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions)／[checkoutの固定版](https://github.com/actions/checkout/releases/tag/v7.0.1)／[setup-nodeの固定版](https://github.com/actions/setup-node/releases/tag/v7.2.0)。

**EN:** Inert example only; no remote workflow was installed or run. Setup may fetch project bytes and Node, then the checked-in smoke executes the bundled fixtures only. There are no configured secrets, provider calls, publishing, write scopes, or artifact uploads. Use a separately reviewed, approved default branch only.
