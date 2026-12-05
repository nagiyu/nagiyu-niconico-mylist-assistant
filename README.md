# nagiyu-niconico-mylist-assistant

Niconico Mylist Assistant は、取り込んだニコニコ動画の動画から条件に合うものを選び、マイリストへまとめて登録する、本人専用の補助ツール。目的と要件は [`docs/`](./docs/) にある。

運用ルール・skill・agent・docs の正本は [nagiyu-platform](https://github.com/nagiyu/nagiyu-platform) にある。

## 構成

| 場所 | 中身 |
|---|---|
| `core/` | web と batch が共有するロジック (`@nagiyu/niconico-mylist-assistant-core`)。publish しない |
| `web/` | Next.js のアプリ (`@nagiyu/niconico-mylist-assistant-web`)。Lambda で動かす |
| `batch/` | マイリストに登録するバッチ (`@nagiyu/niconico-mylist-assistant-batch`)。AWS Batch で動かす |
| `dev-sync/` | prod の DynamoDB を dev へ写す同期 (`@nagiyu/niconico-mylist-assistant-dev-sync`)。Lambda で動かし、dev にだけデプロイする |
| `infra/` | AWS CDK のアプリ。ルートとは別の npm プロジェクト |
| `docs/` | 要件と仕様 |

core・web・batch・dev-sync は、ルートの `package.json` の npm workspaces で並べている。

## 開発

```sh
npm ci
npm run build --workspace=@nagiyu/niconico-mylist-assistant-core  # web と batch は、ビルドした core を使う
npm run lint
npm run format:check
npm run test:coverage --workspace=@nagiyu/niconico-mylist-assistant-web  # カバレッジが 80% を下回ると失敗する
npm run test:e2e --workspace=@nagiyu/niconico-mylist-assistant-web
```

`infra/` は `infra/` の中で `npm ci` してから、各 script を使う。

PR では `.github/workflows/check.yml` が検査を流す。

## ブランチとリリース

進め方は nagiyu-platform の [ブランチの規約](https://github.com/nagiyu/nagiyu-platform/blob/develop/docs/platform/rules/branching.md) のとおり。このリポジトリで違う点だけを書く。

- 版は、web と batch の `package.json` の `version` で、それぞれ持つ。`release/vX.Y.Z` の `X.Y.Z` は web の版にそろえる。デプロイで `APP_VERSION` として渡り、`/api/health` に出る版である
- develop と `integration/**` に入ると dev へ、master に入ると prod へ、`.github/workflows/deploy.yml` がデプロイする

## ライセンス

MIT と Apache-2.0 のどちらかを選んで使える (`MIT OR Apache-2.0`)。

- [MIT License](./MIT_LICENSE)
- [Apache License 2.0](./Apache_LICENSE)
