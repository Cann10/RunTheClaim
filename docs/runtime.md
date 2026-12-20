# 実行時エラーを確認する / Check a runtime error

```sh
node review.mjs --demo-runtime
node review.mjs --demo-runtime --en
node review.mjs --demo-runtime --report run-report.html
node review.mjs --demo-runtime --audit runtime-audit.json
node review.mjs --summary runtime-audit.json
```

Node.js 22.13.0以降の22系、または24.0.0以上。`node --version`で確認してください。対応外なら検証を開始せず終了コード2です。展開したフォルダで実行します。npmや外部AIに接続する必要はありません。`--audit` は新しいファイル名だけ使えます。要約は保存した判定を表示するだけで、再実行しません。HTMLは新しい名前で作成します。詳しくは[保存方法と読み方](report.md)へ。

| 実測されたこと | 判定と次の動き |
| --- | --- |
| 独立チェックが固定した関数を呼び、付属アプリで `TypeError` と終了コード1を同時に記録 | **要確認**。同じ試験で直ったかを確認するための修正へ。 |
| 修正版で、空欄ありのケースが期待2件・実測2件。空欄なしの対照も合格 | **2/2合格**。試した条件だけ。採用は人が判断。 |
| 時間切れ、権限不足、起動しない、不正な応答、理由の裏づけのない非0終了 | **未確認 / HOLD**。アプリに問題があったとは決めず、修正役へ渡さない。 |

保存されるのは合格・不一致・未確認、例外の種類、付属例の終了コード、実測の例、実装と検証コード／条件のハッシュです。生の例外文・スタック・出力ストリームは監査に載せません。2回の検証コードと条件は同じで、実装のハッシュは変わります。何度も修正させるデモではなく、作成役は用意済みの修正版を返す台本です。

`--init-claims` で新しく作った検証では、明示した関数を呼んで出た例外を区別します。起動できない、必要な依存関係がない、操作が許可されない場合は検証不足です。普通のコールバック・自己テストだけが例外を報告しても、新しい修正依頼は出しません。古い結果は出所を記録していない場合があります。自分のコードで試すときは [信頼済みの単体関数の手順](first-run.md) に従ってください。任意の本番アプリやOSのクラッシュをこのデモから判定することはできません。

## English

`--demo-runtime` runs only the two reviewed bundled CSV fixtures with a fixed checker. It records an application exception only when the reviewed exported function was called and its bounded exception marker agrees with the actual child exit status. Failure to run or read a result, including timeout, denial, or an uncorroborated nonzero exit, stays unverified and cannot request a repair. The existing file comparison and summary never run the cited program.

The repair is scripted, but red and green are real local executions with the same checker and expectations. The demo is not a general process runner, a vendor-model integration, a production crash diagnosis or a sandbox for unknown code. Raw stderr, stacks and exception messages are not retained; use a local summary for sharing.
