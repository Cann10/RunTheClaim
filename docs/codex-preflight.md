# 公式Codexをつなぐ前に

AIの「できました」を実行結果で確かめる部分と、外部のAIに接続する部分は別です。**まずはオフラインで試せます。** ZIPを展開して `docs/runtime-report.html` をブラウザーで開くか、展開した `runtheclaim` フォルダで `node review.mjs --demo-runtime --report run-report.html` を実行してください。付属アプリは実際に動きます。修正役は台本です。

## オフラインの事前チェック

```sh
node review.mjs --codex-preflight
```

`--en` で英語、`--json` で機械向けの出力にできます（同時指定不可）。対応Node.jsは22.13.0以降の22系、または24.0.0以上です。事前チェックは付属の実行レポートと検査に関係する11ファイルをこの配布版の参照値と比較します。確認対象のバイトが同じかを見るもので、パッケージ全体の署名確認でも、再試験でもありません。

| 表示・終了コード | 意味 | 次にすること |
| --- | --- | --- |
| 11件一致・公式Codexは未確認（1） | 参照値に一致。公式CLIの有無、ログイン、利用枠、モデル応答は確認していない | 付属デモはオフラインで試せる。実接続は、対応するMacまたはWindowsの限定環境で、本人の個人Plusの付属利用枠と追加利用OFFを確認してから別途試す |
| 一致しないファイルあり（2） | 対象ファイルがない、読み取れない、またはバイトが違う | 信頼できるこの非公開ZIPを展開し直す |
| Node.js更新の案内（2） | 対応外バージョン。レポートや検査ファイルの比較は未実施 | 対応するNode.jsで再実行する |

オフライン事前チェックは、Windows・macOS・Linuxのいずれでもモデルを起動しません。同梱ファイル11件の一致は、ログイン、利用枠、AIとの往復の証明ではありません。別途、架空の遷移1件だけを使う[公式Codexの限定パイロット](codex-pilot.md)があります。模擬応答と実モデルの結果は区別してください。

このコマンドは指定した同梱ファイル以外のデータを取り込まず、認証情報・設定ファイルには触れません。Codexの起動、通信、モデル実行、ログインの再試行や書き込みは行いません。外部サービスの契約や費用も確認しません。

## English

`node review.mjs --codex-preflight --en` inspects 11 bundled report and test files against this package's pinned reference. It does not rerun tests, verify a package signature, inspect credentials/settings, or launch Codex. Exit 1 means the offline files match but official connectivity is still UNVERIFIED; exit 2 means an input, runtime, or reference check failed. For the separate, explicitly opted-in synthetic live trial and its narrow platform/version requirements, see [the Codex pilot](codex-pilot.md). A preflight result by itself never proves a live connection.
