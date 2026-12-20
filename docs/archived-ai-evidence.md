# 保存資料の再照合 / Archived evidence replay

公開ソース・npmアーカイブには元の実証ZIPを含みません。正規の別添を既にお持ちの場合、展開・変換せずに標準入力で渡してください。

```sh
node review.mjs --verify-ai-evidence < archive.zip
```

Windows PowerShellではZIPをテキストとして読み込まず、コマンドプロンプトにリダイレクトを任せます。

```powershell
cmd.exe /d /v:off /c "node review.mjs --verify-ai-evidence < archive.zip"
```

終了0は対応する保存記録と固定のローカル検査が一致したことを示します。1は不一致、2は入力なし・タイムアウトなど。新しいAI実行・公式接続・実行主体の本人性の確認ではありません。

The original archive is not distributed with public source or npm. If you already have an authorized copy, pipe the original binary bytes as shown. A match is not a live model run or authentication.
