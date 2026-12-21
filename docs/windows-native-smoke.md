# Windowsネイティブの追試 / Native Windows smoke

**旧 .20 のWindows実機Edgeで確認したブラウザー比較：** 単体HTMLをローカルで開いて付属見本を試し、ファイル選択から同梱の書き出し2点も照合しました。期待B→Aで正順は3合格、同一は2合格・1要確認、逆順は1合格・2要確認。この旧版の確認には他の版やWindowsネイティブのNode/npmを含めません。

## .28の実測（2026-12-21 JST）

GitHubから取得した公開コミット [`d316c05`](https://github.com/Cann10/RunTheClaim/tree/d316c0538627a79b77d00a972b9233557ce9d102) のZIPを別フォルダへ展開。Windows 10.0.26300、win32/x64、Node v24.22.3、npm 11.19.1、PowerShell 7.7.0。取得ZIPのSHA-256は `381a58cecd11ad0352b275fbcb36f2b81d1431ab29b94cb5a656705ad91fb3d5`。これは今回取得したアーカイブの記録であり、別のZIPのハッシュを保証しません。

| 実行 | 結果 |
| --- | --- |
| `node review.mjs --demo` | 6/6、終了0（台本） |
| `--demo-proof --report` | 追加後3/3、HTML生成、終了0 |
| `--demo-coverage --report` | 2条件合格・第3条件未確認、HTML生成、期待どおり終了1 |
| `node scripts/smoke-offline.mjs` | 終了0（公式Codex接続は未確認） |
| `npm test` | **225中204成功、3失敗、18スキップ、終了1** |

`stdio-maker.test.mjs` の3件でWindows非互換を確認。明示的に `env:{}` を渡した子プロセスにもWindows標準変数11個が現れ、同梱作成役の環境検査で拒否されます。[対象Node/libuvのソース](https://github.com/nodejs/node/blob/v24.22.3/deps/uv/src/win/process.c)にも標準変数を補う処理があります。**この .28 の時点では Windowsネイティブの `--connect` は未対応でした。** カラー／日本語表示は端末の文字コードにも依存します。実AI起動、外部モデル接続・課金、公開パッケージへのインストールは今回行っていません。

## .29 のWindows接続修正（2026-12-21 JST）

WindowsネイティブのNode v24.22.3で同じ3件の失敗を解消しました。Node/libuvが補う標準変数を無条件に許可するのではなく、OSディレクトリと使い捨て作業場を明示し、親のPATH・ログオン先・ユーザー名・ドメインの値を空にします。作成役と検証役に疑似の親秘密値を入れた試験では、引き継ぎなしを検査します。

- `node --test stdio-maker.test.mjs`: 4/4成功（修正前は3失敗）
- `npm test`: 225件中207成功、0失敗、18スキップ（既存の公開版制約による）
- 固定ローカル例の実コードを修正し独立検証で合格。実際のAIサービスやWindows公式Codex CLIはこの修正の検証対象外です。

**EN:** The .29 fix passed the native Windows Node 24.22.3 stdio connector fixture (4/4), and the full existing suite (207 passed, 0 failed, 18 skipped). The passing fixture runs the real local subprocess path and checks the restricted environment on both roles. It does not claim live AI service integration or OS sandboxing.

## 再現するための手順

**以下は配布ZIP・tgzを使った別の追試手順です。** 実機上のPowerShellで、WSL・Linuxコンテナ・ホストCIとは分けて記録してください。本人が許可した検証機で、秘密のない作業場所だけを使います。インストール、管理者権限、外部AI、アカウントの操作は不要です。必要な既設Nodeがない場合は手順を止めます。

## 1. 検証物の同一性と環境

この版のZIPと、配布時の記録にある**同じ版のSHA-256**を用意します。以前の版の値は流用せず、一致を確認できなければCLIを起動しません。

```powershell
$zip = (Resolve-Path -LiteralPath (Read-Host '検証する配布ZIPのパス') -ErrorAction Stop).Path
$want = (Read-Host '同一版の記録済みSHA-256').Trim()
if ($want -notmatch '^[0-9A-Fa-f]{64}$') { throw '配布時のSHA-256を確認してください。' }
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ine $want) {
  throw 'ZIPのSHA-256が一致しません。'
}
$runtime = (& node.exe -p 'JSON.stringify({platform:process.platform,arch:process.arch,node:process.version})') | ConvertFrom-Json
if ($runtime.platform -ne 'win32') { throw 'WindowsネイティブのNode.exeではありません。' }
$version = [version]($runtime.node.TrimStart('v'))
if (-not (($version.Major -eq 22 -and $version -ge [version]'22.13.0') -or $version.Major -ge 24)) {
  throw '対応範囲の既設Node.exeで試してください。設定・権限は変更しません。'
}
$runtime | ConvertTo-Json -Compress
[Environment]::OSVersion.Version.ToString()
$PSVersionTable.PSVersion.ToString()
$work = Join-Path ([System.IO.Path]::GetTempPath()) ('RTC QA 空白 ' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
Expand-Archive -LiteralPath $zip -DestinationPath $work
```

実機番号、ユーザー名、端末ホスト名、PATHは記録しません。Node 22.13.0以降の22系または24.0.0以上がパッケージ要件です。実際に使った版だけ「検証済み」とします。[Microsoft: Get-FileHash](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/get-filehash)。

## 2. 固定レポートと実行を分ける

```powershell
Push-Location (Join-Path $work 'runtheclaim')
try {
  & node.exe .\review.mjs --version
  if ($LASTEXITCODE -ne 0) { throw 'バージョン表示に失敗しました。' }

  $preview = Join-Path $work '読むだけ.html'
  & node.exe .\review.mjs --quickstart --report $preview
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $preview -PathType Leaf)) {
    throw '保存見本を生成できません。'
  }
  & node.exe .\review.mjs --quickstart --en
  if ($LASTEXITCODE -ne 0) { throw '英語の見本表示に失敗しました。' }

  & node.exe .\scripts\smoke-offline.mjs
  if ($LASTEXITCODE -ne 0) { throw '固定例の追試に失敗しました。権限を変えて回避しません。' }
} finally {
  Pop-Location
}
```

| 見る項目 | 正常な結果 |
|---|---|
| 保存見本（JP／ENと静的HTML） | 5合格・0要確認・1未確認、全体HOLD。全削除は自己テストも独立観測もなし。終了0は表示・保存の成功で、検査が合格した意味はない。 |
| 同梱メモの実行 | 固定の独立テスト、修正1回、1/6→6/6。 |
| 同梱CSVの実行 | TypeError／アプリ終了1から同じテストで2/2。作成役は台本。 |
| Codex事前照合 | 11/11一致、公式接続は未確認、モデル起動0。事前照合単体は終了1が正常。スモーク全体の終了0とは別。 |

`読むだけ.html` をローカルブラウザーで開く場合は、HTMLの表示ではアプリや検査が動かないことを確認。`docs/compare-stateink-browser.html` の比較を試すときは、Tab順、フォーカス、条件固定前の後欄、保留時の次手、同じ矢印の両向きで移動元・移動先の候補順が変わらないかを別欄に記録します。自分の保存JSONを用いる必要はありません。Windows PowerShellの `>` はバージョンで文字コードが異なるため、生のJSONをリダイレクトせず、組込みの `--report`／`--audit` で必要なファイルだけを作ります。

## 3. 既にあるローカルtgzだけを確認する（任意）

配布時の記録と一致するローカルtgzがある場合だけ進めます。同じ版のtgz用SHA-256がなければ省略してください。出力の終了コードとnpm版を記録します。公開レジストリやAIへは接続しません。

```powershell
$tgz = (Resolve-Path -LiteralPath (Read-Host '検証するローカルtgzのパス') -ErrorAction Stop).Path
$wantTgz = (Read-Host '同一版のtgz用SHA-256').Trim()
if ($wantTgz -notmatch '^[0-9A-Fa-f]{64}$' -or
    (Get-FileHash -LiteralPath $tgz -Algorithm SHA256).Hash -ine $wantTgz) {
  throw '同一版のtgzだと確認できません。'
}
npm.cmd --version
$localPackage = '--package=' + $tgz
npx.cmd --offline --yes --ignore-scripts --cache (Join-Path $work 'npm-cache') $localPackage runtheclaim --quickstart --en
$LASTEXITCODE
```

## 検証票（架空・手入力のみ）

```text
日時とオフセット:
対象: ソースZIP / ローカルtgz、版、確認SHA-256:
実機 / Hosted runner / WSL の別:
Windows版・ビルド / Win32 arch / Node / npm / PowerShell:
保存見本 JP/EN/HTML: PASS / HOLD / 未実施 / 理由（表示成功とHOLDを分ける）:
付属メモ・CSV: 終了値と固定例の前後:
事前照合: 終了値 / 一致件数 / 公式接続は未確認:
ブラウザー名・版／幅・キーボード（実施した場合だけ）:
npmローカル導入（実施した場合だけ）:
次に確かめること:
```

裸の不具合ログ・スクリーンショットは添付しません。失敗しても管理者昇格、環境の権限緩和、別OSの結果で埋め合わせることはしません。

**EN:** Windows Edge on .20 was tested as a local browser flow only. The .28 public source archive was also tested on native Windows: offline demos and smoke passed as described above, but the test suite reported 204 pass / 3 fail / 18 skip. Native Windows `--connect` was unsupported in that .28 archive because the platform supplied standard environment variables even with an explicit empty environment object. The .29 fix is documented above. The following archive/tgz steps remain separate reproduction instructions. Verify the exact archive hash, native `win32` and the actual Node/npm versions. Observe the saved HOLD independently from the two real scripted demos and the local-only Codex check. Native Windows, WSL, hosted runners and local npm installs are distinct evidence classes.
