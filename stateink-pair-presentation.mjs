// Localized strings for the bounded comparison model; never user data.
const names={
  'before-direction':['反転前：期待と逆の向き','Before: opposite to the expected final direction'],
  'after-direction':['反転後：指定どおりの向き','After: matches the expected final direction'],
  'transition-identity':['同じ矢印・イベント・端点状態','Same transition, event and endpoint states'],
};
const reasons={
  direction_matched:['書き出しの向きが、この段階の条件と一致しました。','The export direction matches this stage.'],
  direction_differs:['書き出しの向きが、この段階の条件と異なります。','The export direction differs from this stage.'],
  edge_missing:['指定した矢印IDが、このファイルにありません。','The selected transition ID is absent from this file.'],
  expected_state_missing:['指定した移動元または移動先の状態IDが、このファイルにありません。','An expected endpoint state ID is missing from this file.'],
  identity_missing:['両方に同じ矢印IDと指定した端点が揃っていません。','The same transition and expected endpoint states are not available in both files.'],
  other_endpoints:['指定した2状態以外につながるか、自己ループになっています。','At least one edge connects other endpoints or is a self-loop.'],
  event_changed:['同じ矢印IDでも、イベントが変わっています。','The event changed on the same transition ID.'],
  state_changed:['指定した状態の名前・位置・開始／終了設定のいずれかが変わっています。','A selected state name, position, initial flag or final flag changed.'],
  transition_preserved:['矢印ID・イベントと、指定した2状態の属性は同じです。','The transition ID, event and attributes of the two selected states are unchanged.'],
};
const guidance={
  scope_complete:['合格は指定した矢印1本だけです。他の矢印、OCR、実行や挙動は別途確かめてください。','PASS is limited to the selected arrow. Check other arrows, OCR and runtime behavior separately.'],
  same_files:['2ファイルの内容が同じです。反転前を残し、反転を確定した後のJSONを別名で書き出してください。','The two files have identical bytes. Keep the before file and export the confirmed reversal under a new name.'],
  check_file_order:['前後の指定順か、反転後の期待方向を確認してください。','Check the before/after argument order and the expected final direction.'],
  find_selected_edge:['両ファイルの transitions に、同じ矢印IDがあるか確認してください。','Check that the same transition ID exists in both exports.'],
  check_expected_states:['表示名ではなく、両ファイルの states にある状態IDを指定してください。','Use the state IDs in both exports, not their display names.'],
  capture_before:['事前に決めた条件と、反転前に書き出したJSONを確認してください。','Check the predeclared direction and obtain the export from before reversal.'],
  capture_after:['Reviewで反転し、Editorへ確定した後に改めてJSONを書き出してください。','Reverse in Review, confirm it in Editor, and export JSON again.'],
  isolate_direction_change:['状態を移動・改名したりイベントを変えたりせず、矢印の向きだけを変えた前後のJSONを取り直してください。','Re-export a pair where only the direction changes; leave the event and endpoint states as they were.'],
};
const labels={PASS:['合格','PASS'],REVIEW:['要確認','Needs review'],UNVERIFIED:['未確認','Unverified']};
const title={
  PASS:['指定した矢印1本は条件どおり。','The selected transition meets the three conditions.'],
  HOLD:['指定した矢印1本は、まだ保留。','The selected transition is still on hold.'],
};
const scope=['保存済みJSON 2ファイルの照合だけ。StateInk・OCRは実行していません。',
  'Compares only two saved JSON files. It does not run StateInk or OCR.'];
export function stateInkPairPresentation(x,en=false){
  const i=en?1:0;
  return {heading:title[x.status][i],scope:scope[i],counts:x.counts,
    rows:x.items.map(item=>({name:names[item.id][i],status:item.status,statusLabel:labels[item.status][i],reason:reasons[item.reason][i]})),
    next:{label:en?'Next:':'次にすること：',message:guidance[x.next][i]},
    limit:en?'File origin, screen interactions, rendering, the rest of the graph and the live deployment are not verified.':'ファイルの発行元、画面操作・描画、図全体、公開版の動作は証明しません。'};
}
