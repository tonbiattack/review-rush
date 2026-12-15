# Review Rush

コードレビュー能力を鍛える無料の学習・模擬試験サイト。
GitHub 風の差分を読み、欠陥・リスク・改善点を指摘すると、重大度・誤指摘・見落としを考慮して採点されます。

- 対象読者・前提知識を入口に明示、初めての方へ解き方と用語集、難易度で選べる問題一覧・模擬試験
- 練習モード: 1 問ずつ、ヒントと模範指摘を確認しながら学習
- 模擬試験: 制限時間・問題数・分野を指定して受験、中断・再開に対応
- 履歴・能力診断: 分野別スコア、弱点の復習キュー、JSON エクスポート/インポート、任意表示の学習の継続（学習日数・連続日数・自己ベスト）
- 日本語 / English 切り替え、ライト / ダーク / 端末設定テーマ
- キーボード操作とスクリーンリーダー対応、axe による重大な違反ゼロ

公開: https://tonbiattack.github.io/review-rush/

## 開発

```powershell
npm ci
npm run dev            # 開発サーバー
npm run verify         # lint + typecheck + 教材検証 + unit + build
npm run test:e2e       # Playwright（初回は npx playwright install chromium）
```

`npm run dev` のほか、`npm run build` の成果物を `npm run preview` で確認できます。

教材のコードは代表例について `npm run content:exec` で実際にコンパイル・実行して検証しています。対象・方式・未検証の理由は [docs/EXECUTION-VERIFICATION.md](docs/EXECUTION-VERIFICATION.md) にまとめています（CI の verify ジョブでも実行）。

## 主なスクリプト

| スクリプト | 内容 |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript（テスト含む） |
| `npm run content:validate` | 問題 JSON・スキーマ・アンカー・正解整合性の検証 |
| `npm run content:exec` | 代表的な問題のコードを隔離環境でコンパイル・実行（Go / TypeScript / Python / Java / SQL(SQLite)、Go・Python・JDK が必要） |
| `npm run content:exec:report` | 実行検証のカバレッジ一覧 `docs/EXECUTION-VERIFICATION.md` を再生成 |
| `npm run content:exec:check` | 上記の一覧が manifest・教材と一致するか検査（CI で実行） |
| `npm run content:stats` | 問題数・分野・言語の集計 |
| `npm run test:unit` | Vitest（unit・カバレッジは `test:coverage`） |
| `npm run test:e2e` | Playwright（ポート 4879、IPv4 明示） |
| `npm run build` | 型チェックと本番ビルド（問題共有ページと sitemap.xml を `dist` に生成） |
| `npm run share:images` | 問題ごとの OGP 画像（1200×630 JPEG）を `public/og/` に生成 |

## 教材

`src/content/questions/<language>/<id>.json` に配置します。追加後は `npm run content:validate` を通し、`npm run share:images` で OGP 画像を更新してコミットしてください。
スキーマは `src/content/schema/question.schema.json`、人向けの説明は `docs/SPEC.md` にあります。
事故・障害を題材にした教材の参考資料と取り扱いは [docs/ATTRIBUTION.md](docs/ATTRIBUTION.md) にまとめています。
問題数の維持方針・周回暗記対策・追加テンプレートとチェックリストは [docs/CONTENT-GUIDELINES.md](docs/CONTENT-GUIDELINES.md) を参照してください。

## デプロイ

`main` への push で GitHub Pages にデプロイされます（`.github/workflows/deploy.yml`）。
`base: './'` とハッシュルーティングのため、サブパス配信でも動作します。

## ライセンス

MIT。詳細は [LICENSE](LICENSE) を参照してください。
