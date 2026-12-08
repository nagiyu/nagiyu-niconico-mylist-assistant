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
| `capture/` | 画面の仕様 (`docs/specs/screen/`) に載せるスクリーンショットを撮る仕組み。ルートとは別の npm プロジェクト |
| `docs-site/` | `docs/` を GitHub Pages に公開する VitePress のサイト。ルートとは別の npm プロジェクト |
| `docs/` | 要件と仕様。置き方は `docs/layout.json` にある |
| `.claude/skills/` | Claude のスキル。`exploratory-test` は探索的テストの、このサービスに固有の部分 (起動の手順と勘所) |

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

`capture/` と `docs-site/` も同じく、それぞれの中で `npm ci` してから、各 script を使う (lint・format:check・test:coverage と、型の確かめの `npx tsc -p .`。`docs-site/` は、サイトのビルドの `npm run build` も)。

PR では `.github/workflows/check.yml` が検査を流す。

## 画面の撮影

`docs/images/screen/` の画像は、手で撮らず、`capture/` で撮る。web をビルドして起動し、データを初期化して状態を作って、スマホと PC の幅で撮る。web を動かすため、ルートで `npm ci` と core のビルドをしてから、`capture/` で `npm ci` する。

```sh
npm ci
npm run build --workspace=@nagiyu/niconico-mylist-assistant-core
cd capture
npm ci
npm run capture                     # 全部の画面を撮り直す
npm run capture -- --screen <画面>  # 画面を絞る (繰り返して複数指定できる)
```

| 環境変数 | 使いどころ |
|---|---|
| `CAPTURE_OUT_DIR` | 出力先を変える。撮り直して差分が出ないかを、今の画像と比べるとき |
| `CAPTURE_BASE_URL` | web を起動せず、その URL を撮る。シナリオを試すとき |
| `CAPTURE_CHROMIUM_PATH` | Playwright の版に合うブラウザが無い環境で、ほかの Chromium を使う |

- 画面と状態は `capture/src/service.ts` にあり、撮影に使うデータは `capture/src/niconico-mylist-assistant-data.ts` にある。状態を足したら、画面の仕様の「画面の見た目」にも同じ名前で足す
- ファイル名は `<画面>-<状態>-<端末>.png` で、画面の名前は `docs/specs/screen/` の文書の名前にそろえる
- `capture/package.json` の `@playwright/test` の版は、ルートの `package.json` と同じにする
- 同じ環境なら同じ画像になるよう、見た目を固定している。ブラウザの版やフォントが違うと、文字の幅が変わって、折り返しの位置がずれることがある。差分が出たら、画面を変えたせいか、環境のせいかを分けてから載せる

## docs のサイト

`docs/` の文書は、`develop` と `integration/**` に入ると、`.github/workflows/docs-pages-deploy.yml` が https://nagiyu.github.io/nagiyu-niconico-mylist-assistant/ に公開する。手元で見るときは、`docs-site/` で依存を入れて開く。

```sh
cd docs-site
npm ci
npm run dev
```

文書は `docs/layout.json` の配置のどれかに置く。当たらない場所に置くと、PR の検査とサイトのビルドが落ちる。検査と公開の仕組みは `docs/specs/ci/docs.md` にある。

## ブランチとリリース

進め方は nagiyu-platform の [ブランチの規約](https://github.com/nagiyu/nagiyu-platform/blob/develop/docs/platform/rules/branching.md) のとおり。このリポジトリで違う点だけを書く。

- 版は、web と batch の `package.json` の `version` で、それぞれ持つ。`release/vX.Y.Z` の `X.Y.Z` は web の版にそろえる。デプロイで `APP_VERSION` として渡り、`/api/health` に出る版である
- develop と `integration/**` に入ると dev へ、master に入ると prod へ、`.github/workflows/deploy.yml` がデプロイする

## ライセンス

MIT と Apache-2.0 のどちらかを選んで使える (`MIT OR Apache-2.0`)。

- [MIT License](./MIT_LICENSE)
- [Apache License 2.0](./Apache_LICENSE)
