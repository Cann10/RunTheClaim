# 何を読み、何が外へ出るか / Privacy and limits

この非公開候補は、すべての利用方法やOSを安全に隔離する製品ではありません。

| 操作 | 実際にすること |
|---|---|
| `--quickstart`／保存済みのHTMLレポート | 保存済みの記録を確認・表示。アプリやテスト、AIのモデルを起動しません。 |
| [StateInkの端末内比較](compare-stateink-browser.html) | 付属の見本、または自分が選んだ前後JSONをブラウザーで読み合わせます。指定した矢印1本だけを照合し、StateInk・OCR・モデルや入力のコードは実行しません。外部通信、アップロード、永続保存なし。見本と自分の入力は切替時に破棄します。 |
| `--demo`／`--demo-runtime` | 承認済みの付属例と独立テストを手元で実行。修正役は台本。この実演のための外部AIサービス・有料APIは不要。 |
| `--claims`／`--summary`／`--claim-report`／`--pr-summary` | 入力の記録をローカルで照合または表示。外部への投稿、実行の再現、発行元や改変有無の証明はしません。PR用の短文にIDや実測値は載せません。`--show-ids` は明示した場合のHTML表示であり、公開用ではありません。 |
| `--codex-preflight` | 同梱の報告・テスト11ファイルを参照値と比較。認証・CLI・モデル・ネットは触らず、接続成功を示しません。 |
| `--connect`／自分の検査 | 明示指定したローカルの作成役、候補や検査のコードを実行。対象のコードは共有する前にレビューし、専用の使い捨て作業場でのみ。アダプターが別の処理や通信をしても、このツールはOSやネットまで隔離しません。 |

## 事故を避けるために

- **信頼の境界:** 未確認のリポジトリや外部のコードを実行しない。子プロセスへの環境変数を限定する（WindowsではOSディレクトリと作業場を明示し、PATH・アカウント情報は空にする。プラットフォームによる補完はあり得る）、シェルを介さない、Nodeの権限制限、時間切れは、OS隔離・完全なネット遮断や子孫処理の停止を保証しません。実行が必要なら秘密・既存ログインのない使い捨て環境に限定。
- **このツールが持たないもの:** 共通APIキー・中継サーバーなし。任意で外部AIを別に接続する場合、認証・プロンプトや許可したデータの送信先・保存設定・契約料金は利用者の公式クライアントと契約が決めます。外部AIへの支払額はこの非公開版で確認していません。故意に外へ送ってよい合成データ以外は分離。公式Codex／Claude Code／Orcaがこの配布物で接続済みという意味ではありません。
- **生の記録は私有:** 独立検査用の記録、候補ファイル、生の `--claims --json` や `--audit` に、実測値、識別子、ハッシュなどがあり得ます。生の出力をそのまま添付しない。二次メールやGitHubへ貼る前に、値やパスなどがない簡略版を自分で読み、共有先を確認。HTMLやPRテキストはログや本人性の証明ではありません。
- **結果の範囲:** 記録がそろった条件にのみ合格を出します。権限・起動・記録不足などの未確認を、不具合や未実装と断定しません。採用・マージ・公開は人の判断です。

**EN:** Bundled previews and reports are local, and no provider integration is implied. Report generation does not authenticate or rerun saved evidence. Explicit execution can run real programs and is not an OS/network sandbox. Keep raw records private; audit the exact summary and audience before sharing. Optional external clients handle their own authentication, uploads, terms and charges.
