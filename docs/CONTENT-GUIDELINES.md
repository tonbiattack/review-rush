# 問題数の維持方針と追加ガイド（Issue #33）

最終更新: 2026-12-15 / 対象: `src/content/questions` の全 120 問・139 指摘

## 1. 目標問題数と分野バランス

模擬試験は最大 50 問（`ExamPage` の `MAX_QUESTIONS = 50`）。50 問の試験を複数パターン出しても問題が尽きないことを基準に、次を目標とする。

| 項目 | 目標 | 現状（120 問） | 不足 |
| --- | --- | --- | --- |
| 合計 | **120 問以上** | 120 | 0 |
| go | 20 問以上（30 問目安） | 40 | 0（追加停止） |
| typescript | 20 問以上（25 問目安） | 34 | 0（追加停止） |
| python | 20 問以上 | 19 | 1 |
| java | 20 問以上 | 14 | 6 |
| sql | 20 問以上 | 13 | 7 |

- 合計 120 問以上は満たした。全言語 20 問以上にするには、python 1・java 6・sql 7 の計 14 問を追加する（134 問）。
- 当面は **go / typescript を追加せず、python / java / sql の不足を優先する**。量産より質を優先し、追加ペースは「週に数問、監査を通ったものだけ」でよい。
- 難易度は全体で初級 35%・中級 50%・上級 15% 前後を目安にする（現状は初級 39 / 中級 58 / 上級 23）。各言語に初級・中級・上級を最低 2 問ずつ含める。
- 正常コードは全体の 20% 以上（validation で強制）。現状 25/120（20.8%）。9 分類すべてを維持する。
- 既存問題の書き換えは原則せず、新しい概念を追加する。

## 2. 周回暗記対策

1. **模擬試験の問題は毎回ランダム**（`ExamPage.start` が `shuffle` した集合から抽選）。
2. **実務試験の選択肢は試験ごとに並び替え**（Issue #33 で追加）。試験セッション ID を seed にして、分類・重大度・根拠・修正案の並びを変える。再開・再読み込みでは同じ試験の並びを保つ。実装は `src/features/review/options.ts` の `collectOptions` / `categoryChoices` / `severityChoices` と `FindingFields` の `optionSeed`。
3. 練習の「次の問題へ」は未回答を優先する（`nextQuestion.ts`）。
4. タイトル・タグ・選択肢 ID で答えを漏らさない。validation の `leaky-title` / `leaky-tag` / `leaky-option-id` / `leaky-option-text` で検査する。
5. 正常コード（findings なし）を一定割合混ぜ、問題文の雰囲気だけで「欠陥がある」と推測できないようにする。

## 3. 追加の型

### 3.1 追加手順

1. 追加する言語・難易度・分類を決める（不足している言語を優先）。
2. `src/content/questions/<language>/<id>.json` を作る。ID は `^[a-z]{2,6}-[0-9]{3}$`（同じ ID は 1 つの問題だけ）。
3. 下のテンプレートを埋める。**日本語と英語は同じ PR で同時に書く**（日本語先行の後追いはしない）。
4. 出典確認を行い、`references` と（必要なら）`source` / `docs/ATTRIBUTION.md` を書く。
5. `npm run content:validate` と `npm run test:unit` を通す。
6. 既存問題を修正した場合は `version` を 1 上げる（新規は `1`）。
7. 実行ハーネスを追加・更新した場合は `npm run content:exec` を実行し、`npm run content:exec:report` で [EXECUTION-VERIFICATION.md](EXECUTION-VERIFICATION.md) を更新する（手で編集しない）。

### 3.2 テンプレート（新規問題の骨子）

```json
{
  "id": "py-016",
  "version": 1,
  "language": "python",
  "difficulty": "intermediate",
  "tags": ["python", "error-handling"],
  "title": { "ja": "中立的な見出し（欠陥を書かない）", "en": "Neutral title (do not reveal the defect)" },
  "context": { "ja": "PR の背景", "en": "PR context" },
  "requirements": { "ja": "要件・期待動作", "en": "Requirements" },
  "environment": { "ja": "実行環境（任意）", "en": "Environment (optional)" },
  "prerequisites": { "ja": "前提知識（任意）", "en": "Prerequisites (optional)" },
  "files": [
    {
      "id": "handler",
      "path": "app/handler.py",
      "language": "python",
      "before": "変更前のファイル全体",
      "after": "変更後のファイル全体"
    }
  ],
  "findings": [
    {
      "id": "f01",
      "category": "error-handling",
      "severity": "medium",
      "anchors": [{ "file": "handler", "side": "new", "start": 10, "end": 10 }],
      "reasonOptions": [
        { "id": "r-f01-1", "text": { "ja": "理由 A", "en": "Reason A" } },
        { "id": "r-f01-2", "text": { "ja": "理由 B", "en": "Reason B" } },
        { "id": "r-f01-3", "text": { "ja": "理由 C", "en": "Reason C" } }
      ],
      "correctReasonId": "r-f01-1",
      "fixOptions": [
        { "id": "f-f01-1", "text": { "ja": "修正 A", "en": "Fix A" } },
        { "id": "f-f01-2", "text": { "ja": "修正 B", "en": "Fix B" } },
        { "id": "f-f01-3", "text": { "ja": "修正 C", "en": "Fix C" } }
      ],
      "correctFixId": "f-f01-1",
      "explanation": { "ja": "なぜ問題か", "en": "Why it is wrong" },
      "references": [
        {
          "title": { "ja": "公式ドキュメント名", "en": "Official doc name" },
          "url": "https://example.com/official-doc"
        }
      ],
      "correctedCode": "修正後のコード断片",
      "title": { "ja": "指摘の見出し", "en": "Finding title" }
    }
  ],
  "source": { "type": "original" },
  "reviewStatus": "reviewed"
}
```

- 妥当な別解がある場合は `acceptedFindings`（`id`, `title`, `note`, `categories`, `severities`, `anchors`, `weight`）を追加する。`weight` は `0 < weight <= 1`。
- 正解の理由・修正案が複数ある場合は `acceptedReasonIds` / `acceptedFixIds`。重大度が複数妥当なら `acceptedSeverities`。
- 選択肢 ID は `r-<findingId>-<n>` / `f-<findingId>-<n>` 形式にする（`r1` / `correct` などは `leaky-option-id` で拒否される）。選択肢の並びや日本語・英語の文言を正解の位置で判別できないようにする。
- 正常コードの問題は `findings: []`。タグに `normal` / `clean` 等の答えを示す語を入れない。

### 3.3 追加時のチェックリスト

- [ ] タイトルが中立的で、欠陥や「正常」を示していない
- [ ] タグが分野・言語のみで、答えのヒントになっていない
- [ ] コードは実際にコンパイル/実行可能な形で、`after` のアンカー行番号が正しい
- [ ] 指摘は 1 件 1 欠陥に分け、分類・重大度・解説が SPEC の基準と一致する
- [ ] `reasonOptions` / `fixOptions` は各 3 件、正解 1 件、誤答は「もっともらしい別の誤り」
- [ ] `references` は公式ドキュメントまたは公開資料の HTTPS URL を 1 件以上
- [ ] `correctedCode` は実際に動く修正（未定義変数・型エラーを含まない）
- [ ] 日英の両方を自然な文で書いた（`untranslated-*` 警告を出さない）
- [ ] 既存問題を修正したら `version` を上げた
- [ ] `npm run content:validate` / `npm run test:unit` が通る
- [ ] 実行ハーネスに対応させた場合は `npm run content:exec` が通る（対象は [EXECUTION-VERIFICATION.md](EXECUTION-VERIFICATION.md)）
- [ ] `npm run share:images` で `public/og/<id>.jpg` を生成し、コミットした（ビルド時に問題共有ページ `/q/<id>/` と sitemap.xml が生成される）
- [ ] 事故ベース（`source.type: "incident"`）は `source.url` / `source.license` / `source.attribution` を埋め、`docs/ATTRIBUTION.md` に追記した

## 4. 日英追加の方針

**日英同時追加を必須とする。** 片方だけの追加は validation の `untranslated-*` 警告の対象になり、公開サイトは `ja` / `en` を切り替えられるため、翻訳のない問題は公開しない。翻訳は意味的に同じ内容にし、タイトル・解説・選択肢・根拠のタイトルをすべて埋める。
