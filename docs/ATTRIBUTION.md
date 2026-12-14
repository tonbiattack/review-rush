# 出典・帰属

本リポジトリの教材は、明示がない限りオリジナルです。事故・障害を題材にした教材（`source.type: "incident"`）は、公開されたポストモーテムを参考にした**創作シナリオ**であり、当該資料の文章・コードを転載したものではありません。

## 参照した公開資料

| 教材 | 参考資料 | 備考 |
| --- | --- | --- |
| `inc-001` | [Cloudflare outage on July 2, 2019](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/) | 正規表現設定の一斉配信による障害。シナリオとコードはオリジナル。 |
| `inc-002` | [AWS S3 2017-02-28 障害](https://aws.amazon.com/message/41926/) | 運用コマンドの誤入力による大規模障害。シナリオとコードはオリジナル。 |
| `inc-003` | [GitHub 2018-10-21 ネットワーク分断](https://github.blog/2018-10-30-oct21-post-incident-analysis/) | 二重書き込みと分断時の整合性。シナリオとコードはオリジナル。 |
| `inc-004` | [GitLab 2017-01-31 データベース障害](https://about.gitlab.com/blog/2017/02/10/postmortem-of-database-outage-of-january-31/) | 未検証のバックアップ。シナリオとコードはオリジナル。 |

## 取り扱い

- 参考資料の著作権は各発行者に帰属します。引用・転載は行っていません。
- 教材には実在の個人情報・認証情報・非公開の障害情報を含めていません。
- 新しい事故教材を追加する場合は、参考資料の URL と、コードがオリジナルである旨を `source.attribution` に記録してください。
