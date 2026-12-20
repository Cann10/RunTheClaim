# 公式Codexをつなぐ前に

AIの「できました」を実行結果で確かめる部分と、外部のAIに接続する部分は別です。**まずはオフラインで試せます。** ZIPを展開して `docs/runtime-report.html` をブラウザーで開くか、展開した `runtheclaim` フォルダで `node review.mjs --demo-runtime --report run-report.html` を実行してください。付属アプリは実際に動きます。修正役は台本です。

## オフラインの事前チェック

```sh
node review.mjs --codex-preflight
```

`--en` で英語、`--json` で機械向けの出力にできます（同時指定不可）。対応Node.jsは22.13.0以降の22系、または24.0.0以上です。事前チェックは付属の実行レポートと検査に関係する11ファイルをこの配布版の参照値と比較します。確認対象のバイトが同じかを見るもので、パッケージ全体の署名確認でも、再試験でもありません。

| 表示・終了コード | 意味 | 次にすること |
| --- | --- | --- |
| 11件一致・公式Codexは未確認（1） | 参照値に一致。公式CLIの有無、ログイン、利用枠、モデル応答は確認していない | 付属デモはオフラインで試せる。実接続は、公式の専用サインインと利用枠が確認できてから別のmacOS試験で行う |
| 一致しないファイルあり（2） | 対象ファイルがない、読み取れない、またはバイトが違う | 信頼できるこの非公開ZIPを展開し直す |
| Node.js更新の案内（2） | 対応外バージョン。レポートや検査ファイルの比較は未実施 | 対応するNode.jsで再実行する |

オフライン試用と、公式AIの接続は別です。Codex・Claude Code・Orca専用アダプターはこの試用版に含めていません。Linuxでもこの事前チェックと付属デモは使えます。公式Codexの隔離起動をオフラインで確認した別試験はmacOSのみです。そこでは専用の保存先で起動準備を確認しましたが、**専用サインインが完了したことや、実際のモデルとの往復は確認できていません。** 模擬応答で修正後を再試験した結果を、公式Codexの成功として扱いません。この配布物に試験用の接続アダプタは含めていません。

このコマンドは指定した同梱ファイル以外のデータを取り込まず、認証情報・設定ファイルには触れません。Codexの起動、通信、モデル実行、ログインの再試行や書き込みは行いません。外部サービスの契約や費用も確認しません。

## English

`node review.mjs --codex-preflight --en` inspects 11 bundled report and test files against this package's pinned reference. It does not rerun tests, verify a package signature, inspect credentials/settings, or launch Codex. Exit 1 means the offline files match but official connectivity is still UNVERIFIED; exit 2 means an input, runtime, or reference check failed. A separate macOS pilot verified isolated startup without network access, not dedicated sign-in or a live model round trip. The pilot adapter is not bundled.
