# 実AIでの小さな検証 / Live-AI pilots

2026-12-16、Node.js 24.24.0。**架空の3題で、実際の作成役が不合格の差分を受けて修正し、同じ独立テストで再確認できました。** 製品を実際の利用者が導入した事例ではありません。

| 題材 | 初回 | 修正1回後 | 開始から最終判定 | 独立テストの子プロセス |
|---|---|---|---:|---:|
| ラベル整形 | 合格3、要確認1、未確認0 | 4/4合格 | 74.752秒 | 89ms → 60ms |
| 家計簿CSV（14の架空入力・7条件） | 合格4、要確認3、未確認0 | 7/7合格 | 72.563秒 | 99ms → 124ms |
| 予約枠判定（8条件・各回24比較） | 合格5、要確認3、未確認0 | 8/8合格 | 86.897秒 | 80ms → 103ms |

ラベル整形では、文字列の型を見る自己テストが通ったのに、独立テストで `Mint|mint|Lime|lime` が返りました。期待値は `Mint|Lime`。実際の作成役が重複除去を追加し、同じ条件で期待値に一致しました。CSVでは返金の端数、引用符付きの入力、不正な引用符の3点が修正されました。予約枠では、予約が接するだけのケース、取り消し済みの枠、閉店時刻ちょうどの扱いが修正されました。

人は先に両方のAstra MAX役を起動しました。その後、既存のv0.5.0の検証ループに作成・検証の窓口を接続し、実測の差分と修正版をローカルで受け渡しました。人が途中で結果をコピーした回数は0。修正版は事前に用意せず、検証条件と独立テストのハッシュは前後で一致しました。

**限界：** 所要時間はモデル・ツールの待機を含む1題1回の観測。手作業の対照がないので時短率は未計測です。付属の `--demo` は別の台本の例です。配布CLI単体からのAI起動、Claude Code・Codex・APIの接続、実利用での効果は確認していません。

ここに載せているのは架空パイロットの集計です。詳細の監査ログは私有のまま、この配布物には含めていません。同梱の台本デモで確認できるのは検証の流れであり、上の実AI試行の再現ではありません。

**比較の範囲：** [CodeRabbit Verify](https://docs.coderabbit.ai/verify) や [Greptile TREX](https://www.greptile.com/blog/trex) にも動作を試す機能があります。この候補は、手元で固定した試験に申告を結び、再試験・記録・未確認をローカルの同じ判定として読めることに絞っています。競合との速度・品質比較はしていません。

## English

On 2026-12-16, three synthetic pilots used live Astra MAX workers and an unchanged copy of the v0.5.0 verification loop. For label formatting, three of four checks passed initially and four passed after one repair (74.752 s overall; test processes 89 ms and 60 ms). For expense CSV, four of seven checks passed initially and all seven passed after one repair (72.563 s overall; test processes 99 ms and 124 ms). The CSV suite used 14 synthetic inputs. Room booking went from 5/8 to 8/8 after one repair (86.897 s overall; test processes 80 ms and 103 ms, with 24 comparisons in each run).

Workers were started separately before each run. The loop fed actual discrepancies to the maker via a local handoff; a live maker wrote the repair, and an independent checker reran the same frozen tests. No person forwarded findings or patches during any of the three runs. The packaged demo still uses scripted roles. Neither vendor CLI nor an API connected from the packaged CLI, and autonomous model launch by this package was not tested.

These are three elapsed times including tool and worker waits, not a comparison with manual work, a measure of adoption, or a promise that other apps are faster. This page includes aggregate observations only. Detailed pilot logs remain private and are not distributed. The separate bundled scripted demos illustrate the workflow; they are not a replay of these live pilots.

