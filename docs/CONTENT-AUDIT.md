# 教材品質監査（Issue #29）

実施日: 2026-12-15 / 対象: `src/content/questions` の全 105 問・108 指摘

## 結論

- 105 問すべてで、問題文・コード・アンカー・選択肢・解説・修正例の整合を確認した。重大な技術的誤りは見つからなかった。
- 明確に概念が重複していた 4 問（`sec-005`, `test-005`, `db-009`, `perf-008`）は、単純削除ではなく別テーマに書き換えて 105 問・108 指摘を維持した。
- 同一タイトルだった `jv-002` / `jv-012` は、それぞれ別の失敗（環境変数の読み取り / 数値変換）を表すタイトルに変更した。
- 分布は維持している: 言語 go 39 / typescript 33 / python 15 / java 11 / sql 7、正常コード 22/105 (21%)、9 分類すべて存在。

## 監査方法

1. 機械チェック（`npm run content:validate` + `tests/unit/content.test.ts`）
   - JSON Schema（型・ID 形式・選択肢数・必須項目）
   - 意味チェック: ファイル ID/path 重複、空ファイル、finding ID 重複、正解 ID の存在、選択肢 ID 重複、選択肢文言の重複（同一指摘内）、空文言、「正解」「correct answer」等の正解ヒント表現、アンカー範囲、空解説、非 original の出典 URL / ライセンス / 帰属、draft 禁止、未翻訳（日英同一）警告
   - 全体チェック: ID/ID@version 重複、タイトル重複（エラー）、context 重複・コード完全一致（警告）、正常コード比率 20% 以上、5 言語と 9 分類の存在
   - 採点 fixture: 全正解 = 100 点、正常問題で指摘なし = 100 点 / 誤指摘 = 0 点、無回答 = 0 点、各指摘単独で正解、重複提出で 100 点未満かつ FP ≥ 1、根拠だけ誤りで部分点
   - 翻訳・出典: `source.type !== original` は URL / ライセンス / 帰属必須（`docs/ATTRIBUTION.md` に 4 件の incident 教材の参考資料と創作である旨を記載）
2. 人手チェック
   - 全 105 問のタイトル・解説（日本語）を一覧化して確認
   - 重複概念の候補をコード・選択肢・解説まで突き合わせ
   - アンカーが変更行（`before` に同じ行がない箇所、または `after` の変更行）を指しているか確認
   - 正解選択肢が最長になる傾向を集計（学習のヒューリスティック対策の検討材料。正解の固定化は検出していない）

## 修正内容

| 問題 | 変更前の概念 | 変更後 | 分類 / 重大度 |
| --- | --- | --- | --- |
| `sec-005` | `jwt.decode` で署名未検証（`sec-001` と重複） | Origin を検証せず反射する CORS + Allow-Credentials | security / high |
| `test-005` | 実時間 sleep に依存するテスト（`test-001` と重複） | アサーションが catch 内にしかなく、例外が出なくても通るテスト | testing / medium |
| `db-009` | Go の N+1 クエリ（`db-001` と重複） | `rows.Err()` を確認せず部分結果を nil エラーで返す | error-handling / medium |
| `perf-008` | 受信されないチャネル送信による goroutine リーク（`conc-003` と重複） | 値レシーバで `sync.Mutex` ごとコピーされるカウンタ | concurrency / high |
| `jv-002` | タイトル「例外を握りつぶして null を返す」 | 「環境変数の読み取り失敗を null で隠す」 | 変更なし（タイトルのみ） |
| `jv-012` | 同上 | 「数値変換の失敗を握りつぶして null を返す」 | 変更なし（タイトルのみ） |

上記 6 問は `version` を 2 に上げた。

## 重複と判断して残した概念

- `err-002`（`%w` でラップしたエラーを `==` で比較）と `err-004`（`%v` でラップしてチェーンを切る）: 比較方法とラップ方法で学習目的が異なる。
- `py-001`（async ハンドラ内の同期待ちでイベントループを塞ぐ）と `py-011`（同期 HTTP 呼び出しのタイムアウトなし）: 前者は async 実行モデル、後者は同期処理の可用性が主題。
- `py-002` / `py-007` / `py-013`: fixture 隔離・可変デフォルト引数・クラス属性と仕組みが異なる。
- `db-007`（TypeScript の深い OFFSET）と `sql-005`（SQL の OFFSET）: 言語と確認する実行計画が異なる。
- `conc-001` と Java の並行キャッシュ問題: 言語ごとの同期手段が異なる。

## 検証の範囲（自動 / 手動）

- **自動で担保**: スキーマ、ID 一意性、選択肢の構造と正解ヒント、アンカー範囲、翻訳欠落の警告、タイトル/選択肢文言の重複、分布（正常比率・言語・分類）、出典必須、採点 fixture の自己整合。
- **手動で確認**: 各問の技術的正確性、アンカーの意味的な妥当性、解説の記述、正常コードが本当に欠陥を含まないか、修正案の正しさ。各問の `explanation` に根拠となる仕様・言語の挙動を記載している。
- **実行検証**: #46 で言語別のコンパイル・実行による再現テストを代表例に導入した（`npm run content:exec`、CI の verify ジョブで実行）。対象と未検証の理由は [EXECUTION-VERIFICATION.md](EXECUTION-VERIFICATION.md) を参照。それ以外の教材の意味的な妥当性は手動確認のみ。

## 既知の制約

- SQL 教材 7 問に正常コードがない（正常コードの全体比率は 22/105 = 21% で要件を満たすが、言語別では SQL が 0%）。
- 実行検証は #46 で代表例から段階導入した。全教材の意味の妥当性は、実行検証または監査記録・解説・単体の作法チェックで担保する（実行済みと手動確認のみは [EXECUTION-VERIFICATION.md](EXECUTION-VERIFICATION.md) で区別）。

## Issue #30 での教材更新（2026-12-15）

対象: `src/content/questions` の全 108 問・117 指摘（正常コード 22 問 / 20.4%）。

### 正解ヒントの除去

- 問題タイトルを、欠陥や正常例を直接示す表現から対象シナリオの表現へ変更した（全 105 問のうち約 85 問）。検出器を `leaky-title` / `leaky-tag` / `leaky-option-id` として追加し、CI でエラーにする。
- 難易度・ヒントを含むタグ（`normal` / `clean` / `race` / `sql-injection` / `n+1` / `deadlock` 等）を中立語に置き換え、タグから正常コードやカテゴリを推測できないようにした。
- 選択肢 ID を全 finding で `r-<findingId>-<n>` / `f-<findingId>-<n>` に正規化し、`correct` などを含む ID を廃止した。
- 選択肢の並びを決定論的にシャッフルし、正解位置を先頭固定から分散させた（`tests/unit/content.test.ts` で先頭固定でないことを検証）。
- ヒントを含む context 12 問を書き換え、全問の `version` を 2 に上げた。

### 複数ファイル・複数正解の問題

| 問題 | 言語 / 難易度 | ファイル数 | テーマと採点 |
| --- | --- | --- | --- |
| `go-010` | Go / intermediate | 4 | 決済と注文保存の補償。`acceptedFixIds` に 2 つの妥当な修正（返金 or pending 化）を登録。ハンドラの内部エラー露出も独立した finding |
| `ts-013` | TypeScript / advanced | 3 | 冪等キーの同時リクエスト、上流再試行での二重課金、期限切れ記録。`acceptedFixIds` 2 つ + 仕様依存の判断 |
| `py-015` | Python / intermediate | 4 | 公開状態と配信物の不一致、処理前 ack、ストレージ呼び出しのタイムアウトなし。`acceptedFixIds` 2 つ |

3 問とも複数ファイルに指摘または正常な差分を含み、`acceptedReasonIds` / `acceptedFixIds` の別解採点を回帰テスト（`tests/unit/scoring.test.ts`）で検証している。

### 難易度

- 推論段階・影響範囲・必要知識で定義した基準と代表問題を `docs/DIFFICULTY.md` に記載した（各段階の代表問題は単体テストでも存在を検証）。
- `perf-001` / `perf-008` / `test-001` を beginner から intermediate に変更した（現分布: beginner 39 / intermediate 58 / advanced 11）。

### 追加された回帰テスト

- 回答漏洩: 正解ヒントのタイトル・タグ・選択肢 ID、および本番教材全問の検証。
- 複数の妥当解: `acceptedReasonIds` / `acceptedFixIds` の別解でも満点、許容されない修正案は部分点。
- 誤指摘: 正常コードへの指摘は 0 点、定位外の指摘は 0 点かつ偽陽性 1 件。
- 重大見逃し: 重大度 high の見逃しが `majorMisses` に計上されること。
- カジュアルモード: 根拠から分類・重大度を導出する `findingForReason` の単体テストと既存 E2E を維持。

## Issue #32 での採点の妥当性対応（2026-12-15）

対象: `src/content/questions` の全 108 問・117 指摘（採点バージョン 4.0.0 / 正常コード 22 問）。

### 模範指摘の根拠

- 全 117 指摘に `references`（出典タイトルと HTTPS URL）を必須化し、`tests/unit/content.test.ts` の fixture と実教材の検証（`missing-references` / `invalid-reference-url` / `duplicate-reference-url`）を追加した。
- 結果画面（一致・見逃しの解説）に根拠リンクを表示し、別タブで参照資料を開けるようにした。

### 別解・許容範囲の扱い

- 模範指摘の根拠・修正案の許容別解は従来どおり `acceptedReasonIds` / `acceptedFixIds` で満点扱い。
- 重大度の幅を `acceptedSeverities` として定義し、正解の重大度と異なっても許容値なら重大度点を満点にした（重大度の幅テスト: `tests/unit/scoring.test.ts`）。
- 模範指摘とは別の妥当な指摘を `acceptedFindings`（アンカー・カテゴリ・重大度・重み）として定義できるようにした。一対一マッチングでマッチし、誤指摘（FP）にせず部分点（重み×選択正解率）を与える。スキーマ・意味検証（ID 重複、正常問題への指定、重み範囲、カテゴリ・文言・アンカー）と採点テスト（別解一致・1対1・FP にならないこと）を追加した。
- Java 教材の人手監査（模範指摘の網羅性点検）で見つかった妥当な別解を登録した: `jv-003`（タイムゾーン未指定、business-logic/medium、alt01）、`jv-005`（上限・期限のないキャッシュ performance/medium alt01、内部 byte[] 返却 design/medium alt02）。あわせて `jv-004` のコンパイル不能な正常コード（public トップレベル型の重複）を修正、`jv-012` のアンカー範囲を null 返却行まで拡張、`jv-001` の解説の影響範囲を実態に合わせた。対象 5 問は version を 3 に上げた。

### 採点ルールの説明ページ

- `#/scoring` に「採点ルール」ページを追加した。重大度の重み、1 指摘の得点内訳、通常問題の式、正常コードの扱い、補助指標、別解、根拠の扱い、採点バージョンを表示する。
- ナビゲーションと結果画面から遷移できる。E2E（`tests/e2e/scoring.spec.ts`）で説明内容・結果画面の根拠リンク・導線を検証した。

### 検証範囲

- 自動: スキーマ・意味検証（根拠・許容重大度・acceptedFindings）、採点テスト 23 件、教材検証、単体 130 件、E2E テスト。
- 手動/監査: 読み取り専用のサブエージェントによる Java 教材の網羅性監査。Go/TypeScript/Python/SQL の一部監査は実行結果が得られなかったため、未点検の言語がある。

## Issue #46 での実行検証（2026-12-15）

- `verification/execution.json` と `verification/cases/` の最小ハーネスで、Go / TypeScript / Python / Java / SQL（SQLite）の代表的な欠陥例・正常例 9 問（19 バリアント）をコンパイル・実行する `npm run content:exec` を追加した。
- 欠陥例は「教材の `after` が失敗 → patch 適用後の修正版が成功 → mutation で意図的に壊した修正版が失敗」、正常例は「`after` が成功」を確認する。全 108 問の検証方式・カバレッジ・未検証理由は [EXECUTION-VERIFICATION.md](EXECUTION-VERIFICATION.md) に一覧化し、`npm run content:exec:check` で drift を検査する。
- CI の verify ジョブに Go 1.22 / Python 3.12 / Temurin JDK 21 のセットアップと `content:exec`・`content:exec:check` を追加した。
