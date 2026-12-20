# StateInkの反転が書き出しに反映されたか、元のJSONで確かめる

画面で直した矢印が、書き出したファイルでも直っているかを見ます。**StateInkのJSONを2つ、そのまま比較**します。RunTheClaimが状態遷移図やOCRを実行するものではありません。

## ターミナルを使わずに比較する

単体HTML、またはZIPを展開した [docs/compare-stateink-browser.html](compare-stateink-browser.html) をブラウザーで開きます。JavaScriptは必要ですが、Node.jsやアカウントは不要です。

1. **ファイルなしで見本を試す。**「付属の見本を試す」で前は A → B。「B → A を条件にする」と「組になる見本で照合」で3条件合格です。同じ期待で「同じ『前』で照合」すると2合格・1要確認。「前後を入れ替える」で条件を決め直し、同じ B → A を固定して組を照合すると1合格・2要確認。保留の原因を先に体験できます。これは下記原本のデータをその場で比較する例で、結果の録画でもStateInkやOCRの再実行でもありません。
2. **自分の書き出しに替える。**「自分のJSONに切り替える」（初画面なら「自分のJSONを比べる」）→前のJSON → 対象の矢印・反転後に期待する移動元と移動先を固定 → 後のJSON。後のファイルから期待を推定しません。移動元／移動先は表示名順、同じ名前はID順で、前の矢印の向きが変わっても並びは同じです。「前のJSONで読んだ向き」と「固定前の期待」を比べ、同じ向きなら前のファイルか指定を確認します。途中で前または期待を変えたら、後のファイルを選び直します。モードを切り替えると、選択と結果が消えます。

ファイルや結果は送信・保存しません。結果を別ファイルに残す場合やJavaScriptなしで比較する場合はCLIを使ってください。

## ターミナルで同梱の実出力を試す


Node.js 22.13.0以降の22系、または24.0.0以上。ZIPを展開し、runtheclaim フォルダで実行します。npmインストールやアカウントは不要です。

~~~sh
node review.mjs --compare-stateink demo/stateink-comparison/before-stateink.json demo/stateink-comparison/after-stateink.json --transition qa-link --expect qa-b qa-a --report stateink-comparison.html
~~~

作られた stateink-comparison.html をブラウザーで開きます。未使用のHTML名を選んでください。HTMLは作成済みの結果を表示するだけで、開いても比較されません。この保存用HTMLでは比較できません。手元で比較するにはCLIか、上で紹介した端末内の比較画面を使います。[保存済み見本](stateink-comparison-demo.html)はNode.jsなしで開けます。

同梱JSONは、[固定版StateInk（348d355）](https://github.com/Cann10/StateInk/tree/348d355aeef24a51edef6fe93da0b8b3182badb5)の通常画面の **EXPORT → JSON** からダウンロードした未編集ファイルです。Mac WebKitで同じ合成図と固定認識応答から2試行し、片方だけReviewで一回「向きを反転」してEditorに確定しました。OCRは置き換えたため、OCRの精度や公開稼働版はこの例では確認していません。

| 未編集の付属ファイル | 保存された向き | SHA-256 |
| --- | --- | --- |
| before-stateink.json | A → B | 883f85e6fc30fcb6ae95a5ac44e5092749e31366cb4a3043b82a7c57edf12067 |
| after-stateink.json | B → A | 2c327ab3ae2b4f92d251099bb124276f920e87bc044012b16dab3f88cd780595 |

## 自分の2ファイルに替える

1. **先に期待を決めます。** 反転前の元JSONを閲覧するだけで、対象の矢印ID（transitions の id）と状態ID（states の id、矢印上の from と to）を確認できます。表示名やイベント名ではありません。「どちらからどちらへ直すか」は、反転後の出力を見て写すのではなく、先に決めます。
2. **両方を別名で保存します。** 固定版ではEditorに確定するとReviewが閉じます。まず反転しない試行を確定してJSONを保存し、別の試行で同じ元画像からReviewを開き直します。そちらだけ反転してEditorに確定し、JSONを保存します。出力名は両方 stateink-machine.json なので保存先を分けるか別名にし、内容は編集しません。2回の読み取りで矢印IDや端点状態が揃わなければ合格にはしません。
3. **前、後の順で指定します。** --transition は矢印1本のID。--expect の直後は **反転後の FROM ID、TO ID** の順です。日本語などのIDはそのまま引用符に入れ、表記を変えないでください。自己ループを反転する比較ではありません。

~~~sh
node review.mjs --compare-stateink "反転前.json" "反転後.json" --transition "qa-link" --expect "qa-b" "qa-a" --report "stateink-review.html"
~~~

固定版で確認した標準JSON構造（states と transitions の配列、1ファイル最大1 MiB、UTF-8）に対応します。OCR APIの認識応答、SVG、PNGは対象外です。IDやイベント、状態名、パスは結果に出しません。--json は件数・分類・入力バイト照合用のハッシュ、--en は英語テキストです。ハッシュは出所や本物であることの証明ではありません。比較結果の表示にはこのコマンドの --report を使います。

## 判定の範囲

- **終了0：合格。** 前は期待と逆、後は指定どおり、同じ矢印ID・イベント・端点2状態（名前、座標、開始／終了）を保持。この **1本の3条件だけ** を確認しました。他の状態・矢印の正しさ、画面描画や操作そのもの、OCR、公開版、ファイルの発行元は評価しません。
- **終了1：保留。** 変わっていない・期待と異なる場合は要確認。指定した矢印または状態が足りなければ未確認。HTMLは保留でも作れます。前後を入れ替えたり同じ結果を二重に渡したりしても合格しません。
- **終了2：比較不能。** ファイルが開けない、JSON形式が違う、重複項目や重複ID、存在しない状態を指す矢印など。エラーに従って元のJSONを取り直します。HTMLは作らず元ファイルも変更しません。

これは新旧JSONの直接比較です。過去のPRの追加要件を再判定する [公開記録の照合](stateink-pr22.md) とは別の入口です。旧 .20 はWindows実機のEdgeでブラウザー比較を確認済みです。WindowsネイティブCLI・物理iPhone・公式AI連携は未確認です。[Windowsの確認範囲](windows-native-smoke.md)
