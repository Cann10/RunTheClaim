# 申告を、作成役とは別の手順で確かめる

[English notes](#english)

メモアプリの試験なら、作成役が「保存できた」と答えたり、アプリが `Saved` と返したりするだけでは合格にしません。検証役は同じ保存先を別のインスタンスから開き、本文が読み戻せるかを確認します。デモの保存先はメモリ上の Map で、端末の再起動やディスクへの保存を試すものではありません。

## まず履歴を見る

```sh
node review.mjs --demo --audit audit.json
```

初回の `history[0].differences` に、表示テスト成功と実測 `null` の両方が残ります。作成役が受け取るのはこの差分のコピーです。修正後の `history[1].verified` には `mint` が戻ります。前後で検証手順と判定条件のハッシュは同じで、実装と自己テストを含むファイルのハッシュだけが変わります。公開用の架空サンプルに限って値を表示します。

- `--demo` は同梱した2つの版を使います。初回の指摘が想定と合ったときだけ、台本の作成役が修正版を選びます。検証役は毎回、新しい Node プロセスで同じ検証ファイルを実行します。実際のAIがコードを直したという実績ではありません。
- `--demo --json` は同じ監査データを標準出力に出します。`--audit` は新規ファイルだけを作ります。標準表示は最終結果のみです。
- `--claims <ファイル>` は一回の照合です。実装も検証コードも実行しません。`--json` を付けると全項目と**入力・期待値・実測値の生データ**を含みます。非公開で扱い、個人情報や秘密は使わないでください。
- 終了値は 0＝対象の全条件で合格、1＝HOLD、2＝実行・入力のエラー。既存のビルド審査用 `--ci` と新しいモードは併用できません。PRへの自動投稿、公式ベンダー接続、外部送信、自動マージ・自動公開は組み込んでいません。[許可したローカル作成役とのstdio接続例](stdio.md)は別です。

## 小さなプロジェクトに組み込む

[初めての1条件を用意する手順](first-run.md)には `--init-claims` が使えます。判定の共有には、入力・実測値を除いた `--summary` を使ってください。[接続案とキーの扱い](connect-local.md)も参照できます。

最初は外部サービスや別ファイルの読み込みが要らない、単一の JavaScript モジュールで試します。アプリ本体と自己テストをこの1ファイルにまとめます。実際に実行するのはレビュー済みのコードに限ります。監査は認証情報やプロンプト全文を記録しませんが、利用者が手動で公開サンプルに指定した値やIDは記録に残ります。機密を入れないでください。

1. 人が検証条件を決めます。独立した作業用フォルダに `claims.json` と `checks.mjs` を用意します。これらは作成役に変更させません。基準フォルダにはこの段階で実装がなくても構いません。
2. 作成役が各版の実装ファイルと申告IDを用意します。版ごとのフォルダにも同じ条件と検証ファイルを配置します。最小の宣言例は次のとおりです。

```json
{
  "schema": 1,
  "artifact": "notes.mjs",
  "checks": "checks.mjs",
  "evidence": "run.json",
  "claims": [
    {"id":"save","claim":"A saved note survives reopening.","input":"mint","expect":"mint"}
  ]
}
```

3. 検証役には、作成役の自己テストとは別に実際の操作結果を返す `probe` を渡します。下は同梱版と同じ階層に置く `checks.mjs` の例です。読み込むモジュール名は信頼した検証コードで固定し、AIの回答や設定ファイルを実行コマンドに変換しません。

```js
import {record} from '../../../claims.mjs';
await record(import.meta.url, './notes.mjs', ({open,selfTests}) => ({
  save: {
    test: selfTests.save,
    probe(input) {
      const db = new Map();
      open(db).save(input);
      return open(db).latest();
    }
  }
}));
```

自己テストは例として `save(t, input) { t.equal(open().save(input), 'Saved'); }` です。比較は厳密等価、対象は短い文字列・有限の数・真偽値・nullのいずれかです。主な判定は次のとおりです。

| 結果 | 判定 |
|---|---|
| 対応する自己テストで1回以上の比較が全て成功し、独立した動作の実測も一致 | 合格 |
| 比較の失敗、実行時エラー、動作の不一致、成功扱いでも追跡できた比較が0件 | 要確認 |
| テストや実測がない、対象ファイル・検証コード・条件が異なる | 未確認。条件が違う場合は以前の合格を使わない |

比較0件はこの仕組みで追跡できた件数です。他のテスト関数の意味は判定しません。APIの不具合は実行した呼び出しで例外が出た範囲だけです。モジュールの読み込み自体が失敗した場合は検証不能で止まります。依存関係の網羅的な静的解析、未実装の全検出、インポート先の変更追跡はしません。複数ファイルなら、先に依存先を含む1ファイルにまとめてください。

## Handoff

### 作成役だけ差し替える

ソースのルートで次の内容を `compare-makers.mjs` として実行すれば、検証役、試験、対象範囲、修正上限を変えずに2種類の作成役を比較できます。両方ともローカルの台本です。

```js
import {demo} from './demo/claims/replay.mjs';
import {repairMaker, firstTryMaker} from './demo/claims/makers.mjs';

for (const maker of [repairMaker, firstTryMaker]) {
  const audit = await demo({maker});
  console.log(audit.makerId, audit.status, audit.repairs,
    audit.history.map(h => h.counts.pass));
}
// scripted-repair    PASS 1 [1, 6]
// scripted-first-try PASS 0 [6]
```

自分の役を接続する場合は `runLoop({maker: myBuilder, makerId: 'local-v2', ...})` の関数を差し替えます。`makerId` は任意の公開用識別子で、監査のためだけに使用します。認証情報や人名は入れないでください。関数は同期でも非同期でも構いません。実行可能な設定ファイル、モデル名を解釈するローダー、任意コマンドの自動実行機能はありません。

`claim-loop.mjs` の `runLoop` が作成・検証の窓口です。下記は接続の骨組みです。各関数は利用者が用意する信頼済みのローカル実装であり、公式ベンダーのクライアントや呼出設定は同梱していません。動作する例は [デモの接続コード](../demo/claims/replay.mjs) です。

```js
import {runLoop} from './claim-loop.mjs';
import {writeFileSync} from 'node:fs';

async function runTask(request, approvedManifest, maker, checker) {
  const audit = await runLoop({
    request, manifest: approvedManifest,
    maker, checker, maxRepairs: 3, timeoutMs: 10000
  });
  writeFileSync('private-audit.json', JSON.stringify(audit,null,2),
    {flag:'wx', mode:0o600});
  return {status:audit.status, reason:audit.reason,
    attempts:audit.repairs, lastCheck:audit.history.at(-1)?.counts};
}
```

- **作成役** `maker({request,round,feedback,signal})` は初回の指示と、2回目以降は `feedback.differences` を直接受け取ります。返り値は `{manifest,claimed:['save']}` です。申告IDを減らしたり検証基準を変更したりすると止まります。アダプタが用意した許可済みの作業先だけを返してください。AIが返したパスや任意のコマンドをそのまま使わないでください。
- **検証役** `checker({manifest,challenge,round,signal})` は許可済みの版を選び、毎回、新規プロセスで固定した検証ファイルを実行します。子の環境に `FE_CLAIM_CHALLENGE: challenge` を設定し、標準出力のJSONを解析して返します。機密の環境変数は渡さないでください。詳細はデモの `checker` を参照してください。AIの「できた」という返答や合否だけは受け付けません。
- **境界** どちらも `{blocked:'permission'}` または `{blocked:'evidence'}` で中止できます。作成役の自己テストだけが欠け、検証役の動作記録があるときはテスト追加を求めます。実測自体が取れない場合は人に戻します。スコープの変更、退行、同じ成果物の再登場、改善しない指摘の反復、期限切れや異常でも止まります。最初の検証に加え修正は0～3回。`repairs` は試行回数で、`history` は記録を確認できた検証だけを含みます。
- **監査** `differences` にはID・分類・比較回数・実測の区分・修正条件と再確認条件を残します。`verified` には合格した根拠を残します。指示文、エラー本文、内部の思考は保存しません。入力・期待値・実測値は標準で伏せます。公開可能なテスト値だけ `publicSamples` に明示できます。IDにも人名や秘密を使わないでください。
- **限界** 実行ごとの識別子は古い記録の誤用を防ぎますが、署名ではありません。信頼した検証役やJSONの作成者が内容を偽っていないことは証明できません。時間切れ時は `AbortSignal` を通知して判定を閉じます。同期処理を即時に打ち切ったり、別の実行環境を隔離したりはしません。子プロセスにも独立の上限を設けてください。未承認のコードや外部接続を伴う処理を実行する仕組みではありません。

## English

Start with `node review.mjs --demo --en`. The roles are scripted; the tests run locally in fresh Node processes. Inspect `--demo --json` for both attempts or save a new private record with `--demo --audit audit.json`. In the fixture, reopening is a second app instance sharing the same in-memory Map. The demo does not simulate disk persistence.

The local interface is `runLoop({request,manifest,maker,checker,maxRepairs,timeoutMs})`. Pin a human-approved claims file and an independent checker. Each candidate contains one standalone implementation with its self-tests. Use trusted adapters as in [the runnable example](../demo/claims/replay.mjs). The maker receives structured discrepancies directly and returns a pre-approved candidate path and the full set of claim IDs. The checker runs only approved checks under a fresh challenge. Reused builds, regressed checks, missing independent evidence, scope drift, errors or exhausted limits return HOLD. A challenge is not a signature and an abort signal is not process isolation. Review only non-secret fixtures in a disposable environment.

`--claims FILE` compares saved records without running code. Its `--json` output includes the raw sample values; keep it private. Assertions are counted only through the provided equality helper. This is not a general dependency scanner, proof of test quality or a verified vendor integration. The [scripted stdio example](stdio.md) is separate. Passing covers only the declared behaviors.

