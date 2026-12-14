# Review Rush — 製品仕様書 v1.0

## 1. 目的
「コードを書く時代から、コードの正しさを判断する時代へ」。AI生成コードを含む実務コードのレビュー能力を鍛える無料の独立した学習・模擬試験サイト。従来型アルゴリズム試験とは異なり、根拠のある指摘、重大な欠陥の発見、誤指摘の抑制を重視する。将来の採用試験を想定するが、実在企業の試験を再現・保証するものではない。

## 2. 利用者・体験
初級〜上級エンジニア。ログイン不要で開始し、言語・カテゴリ・難易度を選択、PRの背景・要件・コードを読み、行または範囲を選んで根拠（必要なら修正案）を回答する。指摘の分類・重大度は選んだ根拠から自動で決まり、採点にもその値を使う。複数指摘を登録・削除でき、指摘なしで承認することも可能。提出後に採点、見逃し、誤指摘、修正例、根拠、関連教材を表示。練習は即時解説、模擬試験は全問提出後に解説。復習・能力診断へ遷移。

## 3. MVP
- 問題一覧、フィルタ、ランダム出題、練習、制限時間付き模擬試験（例: 10問30分、設定可）、復習、結果・履歴。
- GitHub風差分（追加・削除・文脈、旧新行番号、複数ファイル、全文切替）、キーボード操作、モバイル対応。問題の位置が存在しない場合はファイル全体を指摘可能。
- 100問を目標（最初の公開可能な縦切り20問）。Go、TypeScript、Python、Java、SQLを各20問目安。正常コードを全体の20%以上含める。問題ごとの難易度、仕様、実行環境、前提、複数欠陥を明示（欠陥数は出題時に非表示）。
- 分類: security, concurrency, database, error-handling, performance, business-logic, design, testing, ai-generated-errors。重大度 critical/high/medium/low。好みの問題を重大バグと扱わない。
- 日本語・英語、ライト・ダーク、アクセシビリティ。外部AI/API・サーバー不要で学習可能。AI禁止/許可は自己申告の練習条件であり監督機能ではない。
- MVP外: 自由記述の意味評価、AIとの対決、外部PR取込、ユーザー間ランキング、認証、採用用途の不正防止。自由記述はメモのみで採点対象外。

## 4. 採点仕様
正解指摘を一意のIDで管理し、許容アンカー（file/side/start/end または file-level）とカテゴリが一致した場合にマッチ候補とする。回答 UI では根拠だけを選ばせ、カテゴリと重大度は選んだ根拠が属する正解指摘から導出して保存する（根拠 ID は問題内で一意）。範囲は教材で定義した許容アンカー内の選択を受理し、複数指摘にまたがる広範囲選択を許容しない。一対一最大重みマッチング（同点はID順）で重複得点を防ぐ。重大度重み critical=4/high=3/medium=2/low=1。各一致の獲得重みは正解重み×(0.6+0.2×根拠正解+0.1×修正案正解+0.1×重大度正解)。根拠・修正案は選択肢IDで判定。未一致指摘はFP、未一致正解はFN。問題得点=round(100×clamp((獲得重み合計−FP件数)/正解重み合計,0,1))。正常問題は指摘0なら100、1件以上なら0。試験得点は問題得点の平均。発見率=TP/(TP+FN)、適合率=TP/(TP+FP)、分母0は該当なし表示。カテゴリ診断は該当正解の獲得重み率と誤指摘件数を別表示。重大見逃しはcritical/highのFN。採点は純粋関数でバージョン管理し、履歴に問題版・採点版を保存。時間切れは未回答を0点として一度だけ自動提出。

## 5. データ契約
Question: id, version, language, difficulty, tags, localized title/context/requirements, files[{id,path,language,before,after}], findings[{id,category,severity,anchors[],reasonOptions[],correctReasonId,fixOptions[],correctFixId,explanation,correctedCode}], source{type,url,license,attribution}, reviewStatus。選択肢・解説は日英対応、IDは言語間共通。Answer: questionId/version, findings[{fileId,side,start,end,category,severity,reasonId,fixId}], elapsedMs, aiAllowed。Attempt: id, schemaVersion, scoringVersion, mode, answers, score, startedAt, submittedAt。行番号1始まり、削除行はold、追加行はnew、ファイル全体は専用アンカー。問題バージョン変更で過去結果を改変しない。
公開静的アプリでは正解データを閲覧可能。試験は自己学習用途と明示。外部入力はテキストとして表示し、コードを実行しない。

## 6. 教材品質
オリジナルを基本とし、OSS/事故例は公開資料・ライセンス・帰属を確認し、実在の秘密や個人情報を含めない。AI生成問題を無検証で公開しない。各欠陥に再現手順またはテスト・仕様上の根拠、修正例、正常例の確認根拠を持たせる。CIでスキーマ、ID一意性、選択肢、アンカー範囲、翻訳、分布、採点fixtureを検証。言語ごとに可能な範囲で教材のコンパイル・再現テストを隔離して実行する。教材の検証状態を記録。

## 7. 技術設計
React + TypeScript + Vite、コード表示はMonaco Editor候補（必要に応じ軽量な代替）、JSON教材、LocalStorage（スキーマ版、破損復旧、削除・エクスポート）、Cloudflare Pages向け静的ビルド。UI/採点/教材/履歴を分離。例: src/features/review, exam, results, history; src/domain/scoring; src/content; src/i18n; tests。依存は必要最小限。認証・秘密鍵・外部APIなし。URLで問題共有、正解や履歴はURLに含めない。

## 8. 非機能・リリース
キーボードのみで回答できること、色だけで差分や結果を表現しないこと、画面幅375px以上で操作可能。ユニット・統合・E2E、CIで型検査/lint/テスト/build/教材検証。READMEに起動・教材追加・デプロイ・制約を記載。OGP、サイトマップ、言語別メタ情報。実データや秘密を収集しない。公開前に主要導線を確認し、20問の縦切り→100問のMVP完成の二段階で進める。

## 9. 将来拡張
自由記述レビュー添削（同意・コスト・評価の再現性を設計）、同じ問題でAIモデル比較、出典付き事故教材、OSS修正PR教材、学習エクスポート、公開試験動向を根拠付きで教材に反映。ゲーム性は学習を妨げない短いフィードバックを重視し、利用可能なら sakurai-skill を参照する（未導入時は導入を必須としない）。
