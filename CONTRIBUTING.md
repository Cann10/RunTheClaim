# 変更を手伝うには / Contributing

**現状は非公開候補です。** 承認された場所の中で作業してください。未承認の公開Issue、PR、ファイル共有、外部AIへの送信、公開リポジトリへのpushはしないでください。

1. どの版のどの条件を変えるか決める。`node review.mjs --version` と `node --version` を控える。
2. 架空データで、操作・期待・実測を1組に絞る。**REVIEW** は動作やテストに見直す点がある状態、**UNVERIFIED** は証拠不足。候補を直すために合格条件や独立テストを弱めない。
3. 承認済みの使い捨て作業場で、`npm test` と `node scripts/smoke-offline.mjs` を実行。Source ZIP の固定デモに限り、外部依存の導入やAI認証は不要。パッケージの変更は `npm run test:pack` も。一式を通すにはソースから `npm run verify:release-offline` を使う。実施していないOS・ブラウザー・AI接続を合格と書かない。
4. 状態や表示を変えたら、テストと日英の説明を合わせる。公開用の結果にはコマンドの種別、版、件数と理由だけ。保存済み結果の表示を再実行と書かない。

**提出前の見直し：** 生の監査、ソース、顧客データ、実測値、アカウント・キー、パス、クラッシュのスタック、端末画面をそのまま送らない。必要なら架空の再現に置き換える。安全や秘密に関わる問題は公開欄に書かず、管理者の確認済み経路を使う。経路が未設定なら詳細を送らない。[データの扱い](docs/privacy.md)

**EN:** Work inside the approved private workspace. Test a small, synthetic case with fixed expectations; distinguish REVIEW from UNVERIFIED. Run the tests and fixed-fixture smoke, and report the environments actually exercised. Do not publish or attach secrets, raw audit files, source, or user data. Use a verified private channel for sensitive issues, if one has been arranged.

**macOS のテスト:** `TMPDIR` を書き換えずに `npm test` を実行できます。macOS の標準一時フォルダーは `/var/folders/…` と表示されても、実体は `/private/var/folders/…` の場合があります。直接パスを前提とするテストは、自分で作る一時フォルダーだけ実体のパスに揃えます。CLI が明示的なシンボリックリンクを拒否する条件や読み書きの許可範囲は変えません。保存資料の入力と誤引数の確認だけなら `node --test saved-proof.test.mjs` です。

macOS arm64 / Node.js 22.13.0 で、書き手側の `EPIPE` とCLIの終了コードを区別する最小確認（リポジトリ直下、入力は0で埋めた10,563バイト）：

```sh
node -e "const r=require('node:child_process').spawnSync(process.execPath,['review.mjs','--verify-ai-evidence','extra.zip'],{input:Buffer.alloc(10563)}); console.log({exit:r.status,writerError:r.error?.code??null})"
```

検証したMacでは `exit: 2, writerError: 'EPIPE'`。書き込みが先に完了する環境では `writerError: null` でも、誤引数の終了コードは同じです。
