# 実行検証（Executable Verification）

> この文書は `npm run content:exec:report` で `verification/execution.json` と教材データから生成される。手で編集せず、manifest またはハーネスを更新して再生成すること。

## 目的

Review Rush の教材はコードレビュー問題であり、指摘の妥当性は文章だけでは検証できない。実行検証は、各言語の代表的な欠陥例・正常例について、教材の `after` コードを最小限のハーネスと一緒に隔離された一時ディレクトリでコンパイル・実行し、次を機械的に確認する。

- 欠陥例: 教材の `after` コードは失敗し、`patch` で組み立てた修正版は成功する。
- 欠陥例: `mutation` で意図的に壊した修正版は失敗する（テストが空回りしていないことの確認）。
- 正常例: 教材の `after` コードはそのまま成功する。

## 実行方法

必要なツール: Node.js 22 以上、Go 1.22 以上、Python 3.12 以上、JDK 21 以上（`sealed` / `record` / switch パターンを使うため）。SQL は Python 標準の `sqlite3` の `:memory:` データベースで実行し、方言は **SQLite** とする。

```powershell
$env:TEMP=(Join-Path $PWD ".tmpbuild"); $env:TMP=$env.TEMP
npm run content:exec
npm run content:exec:check
```

各ケースは OS の一時ディレクトリに教材の `after` と `verification/cases/` の最小ハーネスをコピーして実行し、終了時に削除する。Go は `GOPROXY=off`・`GOSUMDB=off`・`GOTOOLCHAIN=local`・`CGO_ENABLED=0`、Python は `-B`（`__pycache__` を作らない）で動かす。外部ネットワーク・実サービス・DB サーバーへの依存はない。1 コマンドのタイムアウトは 120 秒で、失敗時は出力の末尾 30 行を表示する。

## 実行対象（代表例）

| 問題ID | 言語 | 種別 | 検証内容 | after | 修正版 | 変異版 |
| --- | --- | --- | --- | --- | --- | --- |
| err-002 | Go | 欠陥 | A wrapped ErrNotFound must be detected by Handle. The after code compares with == and misses the wrap; the fixed code uses errors.Is. | 失敗 | 成功 | 失敗 |
| norm-004 | Go | 正常 | Clamp keeps page >= 1 and bounds size to [1, 100], defaulting non-positive sizes to 20. | 成功 | — | — |
| sec-004 | TypeScript | 欠陥 | The deep merge copies inherited keys and pollutes Object.prototype through __proto__. The fixed version iterates own keys and blocks prototype keys. | 失敗 | 成功 | 失敗 |
| norm-006 | TypeScript | 正常 | parsePage treats null, blank and non-positive values as the fallback and accepts positive integers. | 成功 | — | — |
| py-007 | Python | 欠陥 | A mutable default argument is shared across calls. The fixed version uses None and copies the caller's list. | 失敗 | 成功 | 失敗 |
| py-003 | Python | 正常 | A frozen dataclass validates attempts and delay_seconds in __post_init__. | 成功 | — | — |
| jv-007 | Java | 欠陥 | String identity comparison fails for an equal but distinct String. The fixed version uses equals. | 失敗 | 成功 | 失敗 |
| jv-004 | Java | 正常 | A sealed Shape hierarchy is handled exhaustively by a pattern-matching switch. | 成功 | — | — |
| sql-003 | SQL | 欠陥 | Wrapping created_at in date() prevents index use. The fixed range predicate uses the index and matches the same two rows. | 失敗 | 成功 | 失敗 |
| sql-014 | SQL | 正常 | IS NOT is null-safe and keeps unassigned open tasks, whereas <> would drop NULL owner_id rows. | 成功 | — | — |
| sql-015 | SQL | 正常 | Filtering the right table in ON keeps empty departments, and COUNT(e.id) yields 0 for them. | 成功 | — | — |
| sql-016 | SQL | 正常 | A single UPDATE with on_hand >= :quantity decrements safely and updates no rows when stock is insufficient. | 成功 | — | — |

## 全教材カバレッジ

| 言語 | 実行検証あり | 手動確認のみ | 合計 | 実行率 |
| --- | --- | --- | --- | --- |
| Go | 2 | 38 | 40 | 5% |
| Java | 2 | 12 | 14 | 14% |
| Python | 2 | 17 | 19 | 11% |
| SQL | 4 | 12 | 16 | 25% |
| TypeScript | 2 | 32 | 34 | 6% |

| 問題ID | 言語 | 難易度 | 種別 | 指摘数 | 検証方式 | 備考 |
| --- | --- | --- | --- | --- | --- | --- |
| ai-001 | TypeScript | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| ai-002 | Go | 中級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| ai-003 | Go | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| ai-004 | TypeScript | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| biz-001 | Go | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| conc-001 | Go | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| conc-002 | Go | 上級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| conc-003 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| conc-004 | TypeScript | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| conc-005 | Go | 上級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| conc-006 | Go | 上級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| conc-008 | Go | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-001 | Go | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-002 | SQL | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-003 | Go | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-004 | TypeScript | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-005 | SQL | 上級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-006 | TypeScript | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-007 | TypeScript | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-008 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| db-009 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| design-001 | TypeScript | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| design-002 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| design-003 | TypeScript | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| design-005 | TypeScript | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| err-001 | Go | 初級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| err-002 | Go | 初級 | 欠陥 | 1 | 実行検証（CI） | A wrapped ErrNotFound must be detected by Handle. The after code compares with == and misses the wrap; the fixed code uses errors.Is. |
| err-003 | Go | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| err-004 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| err-005 | TypeScript | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| err-006 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| err-009 | Go | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| go-001 | Go | 中級 | 欠陥 | 4 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| go-010 | Go | 中級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| gx-001 | Go | 上級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| gx-002 | Go | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| gx-003 | Go | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| gx-004 | Go | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| gx-006 | Go | 初級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| inc-001 | TypeScript | 上級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| inc-002 | Go | 上級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| inc-003 | TypeScript | 上級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| inc-004 | Python | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-001 | Java | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-002 | Java | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-003 | Java | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-004 | Java | 中級 | 正常 | 0 | 実行検証（CI） | A sealed Shape hierarchy is handled exhaustively by a pattern-matching switch. |
| jv-005 | Java | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-006 | Java | 初級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-007 | Java | 初級 | 欠陥 | 1 | 実行検証（CI） | String identity comparison fails for an equal but distinct String. The fixed version uses equals. |
| jv-008 | Java | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-010 | Java | 上級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-011 | Java | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-012 | Java | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-013 | Java | 上級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-014 | Java | 上級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| jv-015 | Java | 上級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| net-001 | Go | 中級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| norm-002 | Go | 初級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| norm-003 | TypeScript | 初級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| norm-004 | Go | 初級 | 正常 | 0 | 実行検証（CI） | Clamp keeps page >= 1 and bounds size to [1, 100], defaulting non-positive sizes to 20. |
| norm-005 | TypeScript | 初級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| norm-006 | TypeScript | 初級 | 正常 | 0 | 実行検証（CI） | parsePage treats null, blank and non-positive values as the fallback and accepts positive integers. |
| norm-007 | TypeScript | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| norm-008 | TypeScript | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| norm-010 | TypeScript | 初級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| perf-001 | TypeScript | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| perf-002 | Go | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| perf-003 | Go | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| perf-004 | Go | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| perf-005 | Go | 上級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| perf-006 | TypeScript | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| perf-008 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| perf-009 | TypeScript | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-001 | Python | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-002 | Python | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-003 | Python | 初級 | 正常 | 0 | 実行検証（CI） | A frozen dataclass validates attempts and delay_seconds in __post_init__. |
| py-004 | Python | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-005 | Python | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-006 | Python | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-007 | Python | 初級 | 欠陥 | 1 | 実行検証（CI） | A mutable default argument is shared across calls. The fixed version uses None and copies the caller's list. |
| py-008 | Python | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-009 | Python | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-011 | Python | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-012 | Python | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-013 | Python | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-014 | Python | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-015 | Python | 中級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-016 | Python | 上級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-017 | Python | 上級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| py-018 | Python | 上級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| react-007 | TypeScript | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sec-001 | TypeScript | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sec-002 | Go | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sec-004 | TypeScript | 中級 | 欠陥 | 2 | 実行検証（CI） | The deep merge copies inherited keys and pollutes Object.prototype through __proto__. The fixed version iterates own keys and blocks prototype keys. |
| sec-005 | TypeScript | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sec-006 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sec-007 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sec-008 | Go | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-003 | SQL | 初級 | 欠陥 | 1 | 実行検証（CI） | Wrapping created_at in date() prevents index use. The fixed range predicate uses the index and matches the same two rows. |
| sql-004 | SQL | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-005 | SQL | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-006 | SQL | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-007 | SQL | 中級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-008 | SQL | 上級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-009 | SQL | 上級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-010 | SQL | 上級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-011 | SQL | 上級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-012 | SQL | 上級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-013 | SQL | 上級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| sql-014 | SQL | 中級 | 正常 | 0 | 実行検証（CI） | IS NOT is null-safe and keeps unassigned open tasks, whereas <> would drop NULL owner_id rows. |
| sql-015 | SQL | 中級 | 正常 | 0 | 実行検証（CI） | Filtering the right table in ON keeps empty departments, and COUNT(e.id) yields 0 for them. |
| sql-016 | SQL | 中級 | 正常 | 0 | 実行検証（CI） | A single UPDATE with on_hand >= :quantity decrements safely and updates no rows when stock is insufficient. |
| test-001 | TypeScript | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| test-002 | TypeScript | 中級 | 欠陥 | 2 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| test-003 | TypeScript | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| test-004 | Python | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| test-005 | TypeScript | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| test-006 | TypeScript | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| ts-001 | TypeScript | 初級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| ts-002 | TypeScript | 中級 | 正常 | 0 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| ts-012 | TypeScript | 初級 | 欠陥 | 1 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |
| ts-013 | TypeScript | 上級 | 欠陥 | 3 | 手動確認のみ | 実行ハーネス未整備（#46 で代表例から段階導入） |

## 未検証の理由と限界

- #46 は段階導入であり、実行ハーネスを持つ代表例だけが CI の実行検証を通る。それ以外の教材は「手動確認のみ」であり、この一覧で「検証済み」と誤読されないよう区別している。
- SQL の正常例（sql-014〜sql-016）も CI で実行検証する。SQLite の標準ライブラリだけで動くようハーネスを書いており、PostgreSQL / MySQL の方言固有の挙動はスキーマ・前提で明示した教材側の情報に依る。
- 実行検証は教材の `after`（レビュー対象コード）と修正例のテスト可能性を確認するもので、解説文・重大度・根拠 URL の妥当性は確認しない。それらは #47 の監査で扱う。

## CI での実行

- `.github/workflows/ci.yml` の `verify` ジョブで Go・Python・Java をセットアップし、`npm run content:exec` と `npm run content:exec:report -- --check` を実行する。意図的に壊した修正例が通ってしまえば `content:exec` が失敗し、一覧が教材や manifest とずれていれば `--check` が失敗する。
- ローカル（Windows, Go 1.27 / Python 3.13 / JDK 21 / Node 26）での計測は約 9 秒。

## 安全性・再現性

- 実行コードはリポジトリ内の教材と、レビュー済みの最小ハーネスに限る。一時ディレクトリは OS の一時領域に作り、終了時に削除する。
- 依存は各言語の標準ライブラリのみ。バージョンは CI で Node 22・Go 1.22・Python 3.12・Temurin JDK 21 に固定し、ローカルの検証も同じ系統で行う。SQLite は Python 標準のものを使用する。
- ハーネスや manifest の変更は通常のコードレビュー対象であり、テスト期待値の変更（`find` の一致数が 1 でない等）は実行エラーになる。
