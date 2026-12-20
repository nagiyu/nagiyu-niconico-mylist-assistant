---
sources:
  - infra/lib/batch-stack.ts
  - infra/lib/policies/batch-runtime-policy.ts
  - infra/lib/s3-stack.ts
  - batch/Dockerfile
  - batch/package.json
  - batch/src/lib/job-environment.ts
sources_hash: 2ea733eb542e6cb9560b37c500ca8758c5d4b32fac744af4128d8df33ddadf06
---

# バッチの実行環境

マイリスト登録バッチを動かす AWS Batch (Fargate) の計算環境・ジョブキュー・ジョブ定義と、そのロール・ロググループ、失敗時のスクリーンショットを置く S3 バケット。

## リソース

| 名前 | 種類 | 用途 |
|---|---|---|
| `nagiyu-niconico-mylist-assistant-{env}` | AWS Batch の計算環境 (Fargate) | ジョブを動かす |
| `nagiyu-niconico-mylist-assistant-{env}` | AWS Batch のジョブキュー | [マイリスト登録 API](../api/mylist-register.md) がジョブを投入する先 |
| `nagiyu-niconico-mylist-assistant-{env}` | AWS Batch のジョブ定義 | コンテナのイメージ・資源・環境変数を決める |
| セキュリティグループ | EC2 のセキュリティグループ | ジョブのタスクに付ける。外向きの通信はすべて許可する |
| (自動で付く名前) | IAM ロール (タスク実行ロール) | イメージの取得とログの出力 |
| `nagiyu-niconico-mylist-assistant-batch-job-role-{env}` | IAM ロール (ジョブロール) | コンテナの中のコードが持つ権限 |
| `niconico-mylist-assistant-batch-runtime-{env}` | IAM マネージドポリシー | ジョブロールが持つ業務の権限 |
| `/aws/batch/nagiyu-niconico-mylist-assistant-{env}` | CloudWatch Logs のロググループ | ジョブのログ |
| `nagiyu-niconico-mylist-assistant-screenshots-{env}` | S3 バケット | 失敗した画面のスクリーンショット |

`{env}` は `dev` か `prod`。

## 設定値

| 項目 | 値 |
|---|---|
| 計算環境の最大 vCPU | 4 |
| 計算環境の置き場所 | 共有 VPC のパブリックサブネット |
| ジョブキューの優先度 | 1 (計算環境は 1 つ) |
| ジョブの vCPU | 1.0 |
| ジョブのメモリ | 2,048 MB |
| ジョブのパブリック IP | 付ける |
| ジョブのタイムアウト | 1,800 秒 (1 試行あたり) |
| ジョブの試行回数 | 1 (Batch は再試行しない) |
| コンテナのイメージ | バッチ用の ECR リポジトリの、デプロイ時の環境変数 `IMAGE_TAG` のタグ。なければデプロイが失敗する |
| ログの保持期間 | 1 週間 (ログのストリームの接頭辞は `batch`)。スタックを消すと一緒に消える |
| スクリーンショットの保持期間 | 7 日で自動で削除 |
| バケットの設定 | バージョニングなし。スタックを消すと、prod ではバケットを残し、dev ではオブジェクトごと消す。暗号化・パブリックアクセスの遮断・HTTPS の強制は[サービスの S3 バケット](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/service-bucket.md)が固定する |

- イメージは Playwright の公式イメージ (jammy) を土台にし、Node だけ公式のバイナリのメジャー 26 の最新に差し替える。版は nodejs.org の `latest-v26.x/` の `SHASUMS256.txt` で決め、tarball は版の決まった `dist/v<版>/` から取り、その `SHASUMS256.txt` で sha256 を検証する。起動のコマンドは `node batch/dist/index.js`
- タグは `Application` が `nagiyu`、`Service` が `niconico-mylist-assistant`、`Environment` が環境名

## 環境変数

ジョブ定義が渡す値。投入のたびに変わる値 (利用者・動画・マイリスト名・セッション) は、[マイリスト登録 API](../api/mylist-register.md) が投入のときに渡す。

| 名前 | 意味 | 値の出どころ |
|---|---|---|
| `DYNAMODB_TABLE_NAME` | [単一テーブル](../data/main-table.md)の名前 | テーブルの名前 |
| `AWS_REGION` | リージョン | スタックのリージョン |
| `ENCRYPTION_SECRET_NAME` | セッションの暗号化キーのシークレット名。コードは旧名 `SHARED_SECRET_KEY` でも読む | [シークレット](./secrets.md)の暗号化キー |
| `VAPID_PUBLIC_KEY`、`VAPID_PRIVATE_KEY` | 完了通知の署名キー | [シークレット](./secrets.md)の VAPID キー。デプロイ時に取り出して渡す |
| `ERROR_EVENTS_TABLE_NAME` | エラー履歴の書き込み先 | `nagiyu-error-events-{env}` |
| `SCREENSHOT_BUCKET_NAME` | スクリーンショットを置く S3 バケット | 上のバケットの名前 |

## 権限

| ロール | 対象 | 許可する操作 |
|---|---|---|
| タスク実行ロール | AWS 管理ポリシー `AmazonECSTaskExecutionRolePolicy` | イメージの取得とログの出力に必要な操作 |
| タスク実行ロール | バッチ用の ECR リポジトリ | イメージの取得 |
| ジョブロール (マネージドポリシー) | 単一テーブルとそのインデックス | `Query`、`GetItem`、`PutItem`、`UpdateItem` (`DeleteItem` は許可しない) |
| ジョブロール (マネージドポリシー) | バッチのロググループ | `logs:CreateLogStream`、`logs:PutLogEvents` |
| ジョブロール (マネージドポリシー) | 暗号化キーと VAPID キーのシークレット | `secretsmanager:GetSecretValue` |
| ジョブロール (マネージドポリシー) | スクリーンショットのバケットの全オブジェクト | `s3:PutObject`、`s3:PutObjectAcl` |
| ジョブロール | [エラーイベントのテーブル](https://github.com/nagiyu/nagiyu-platform/blob/develop/docs/platform/specs/data/error-events.md) | `dynamodb:PutItem` (`grantErrorEventsWrite` が付ける) |

- VAPID キーのシークレットの読み取りを許可しているが、バッチは VAPID キーを環境変数から読む

## 確かめること

| 成り立つこと | 担保する場所 |
|---|---|
| マイリスト登録 API が投入したジョブが、計算環境 (Fargate) で起動し、バッチのイメージで完走する | dev 結合環境 |
| ジョブが、単一テーブルを読み書きでき、項目を消せない | dev 結合環境 |
| ジョブが、暗号化キーと VAPID キーのシークレットを読める | dev 結合環境 |
| ジョブのログが、バッチのロググループに出る | dev 結合環境 |
| ジョブが、失敗した画面のスクリーンショットをバケットに置ける | dev 結合環境 |
| ジョブが、エラーイベントのテーブルに書ける | dev 結合環境 |
| バッチのイメージの中で、Playwright のブラウザが起動する (npm の版とイメージのタグが合っている) | dev 結合環境 |
| バッチのイメージの Node が、ビルドの時点で nodejs.org の `latest-v26.x` が指していた版 (メジャー 26 の中の最新。マイナーを含む) である | dev 結合環境 |
| 暗号化キーのシークレット名を、`ENCRYPTION_SECRET_NAME` が無ければ旧名 `SHARED_SECRET_KEY` から読む | ユニットテスト |
| 計算環境の最大 vCPU が 4 である | dev 結合環境 |
| 計算環境が、共有 VPC のパブリックサブネットに置かれる | dev 結合環境 |
| ジョブキューの優先度が 1 で、計算環境を 1 つ持つ | dev 結合環境 |
| ジョブの資源が 1.0 vCPU・2,048 MB である | dev 結合環境 |
| ジョブのタスクにパブリック IP が付く | dev 結合環境 |
| ジョブのタイムアウトが 1 試行あたり 1,800 秒である | dev 結合環境 |
| ジョブの試行回数が 1 で、Batch が再試行しない | dev 結合環境 |
| ジョブ定義のイメージが、バッチ用の ECR リポジトリの `IMAGE_TAG` のタグである | dev 結合環境 |
| `IMAGE_TAG` が無いと、デプロイが失敗する | 担保なし (dev のデプロイは常に渡すので試さない。`infra/` のコードで確かめる) |
| ログの保持期間が 1 週間で、ログのストリームの接頭辞が `batch` である | dev 結合環境 |
| スタックを消すと、ロググループが一緒に消える | 担保なし (スタックを消して試さない) |
| スクリーンショットが 7 日で自動で削除される | dev 結合環境 |
| バケットのバージョニングが無効である | dev 結合環境 |
| スタックを消すと、prod ではバケットが残り、dev ではオブジェクトごと消える | 担保なし (スタックを消して試さない) |
| バケットの暗号化・パブリックアクセスの遮断・HTTPS の強制が効いている | dev 結合環境 |
| リソースに `Application`・`Service`・`Environment` のタグが付く | dev 結合環境 |

## 理由

- 実行基盤に AWS Batch (Fargate) を使う。100 件を登録するには、動画の間に最低 2 秒の待ちを置くだけで最低 200 秒かかる。再試行やネットワークの遅延を含めると、Lambda の 15 分の上限では足りない。Batch は時間の上限が長く、Playwright をコンテナで動かせる
- ジョブの資源は 1 vCPU・2,048 MB にする。ヘッドレスの Chromium を動かし、最大 100 件の登録を完走するために要る量である。下げるときは、ブラウザが起動して登録を完走することを確かめる
- 計算環境の最大が 4 vCPU なのは、ジョブ 1 つが 1 vCPU を使うので、同時に動くジョブを最大 4 つにするため
- Playwright の版は、npm のパッケージ (`playwright` と `@playwright/test`) と、Docker イメージのタグで同じにする。ずれると、イメージの中にその版のブラウザの実行ファイルがなく、コンテナが起動に失敗する
- Node を差し替えるのは、Playwright の公式イメージに同梱の Node が、最新のパッチに遅れることがあるため。web と dev-sync のイメージ (メジャーだけのタグの `node:26-alpine`、`public.ecr.aws/lambda/nodejs:26`) と同じく、メジャーだけを決め、作り直せば最新のパッチに追従させる。追従するのは、キャッシュを使わずに作り直したときである。キャッシュがあると、差し替えの層が使い回され、版が変わらない
    - メジャーは `batch/Dockerfile` の `ARG NODE_VERSION` の 1 か所で持つ。取る場所 (`latest-v26.x/`) と、ビルドの中の版の確かめが、同じ値を使う
    - 版は `latest-v26.x/` の `SHASUMS256.txt` で決め、tarball は版の決まった `dist/v<版>/` から取る。`latest-v26.x/` は最新の版のファイルしか置かないので、`SHASUMS256.txt` を取ってから tarball を取るまでに新しいパッチが出ると、`latest-v26.x/` からは 404 になる
    - sha256 はリポジトリに固定せず、同じ時に取った `SHASUMS256.txt` で照合する。固定すると、作り直しても固定した版のまま追従しない。改ざんへの備えは配布元から HTTPS で取ることに任せ、配布元そのものが改ざんされたときの備えは手放す
    - 採らない案は次のとおり

        | 案 | 採らない理由 |
        |---|---|
        | パッチの版と sha256 を固定し、手で上げる | 作り直しても最新のパッチに追従しない |
        | Playwright のイメージの同梱の Node に頼る | 最新のイメージ `v1.66.0-jammy` でも Node は 26.15.0 で、パッチに遅れる |
        | `SHASUMS256.txt` の署名 (`.asc`) を検証する | リリース担当の公開鍵をリポジトリで持ち、鍵の入れ替わりを追い続ける必要がある。配布元から HTTPS で取ることで足りるとする |
        | tarball も `latest-v26.x/` から取る | `SHASUMS256.txt` を取ってから tarball を取るまでに新しいパッチが出ると、404 になる |
- スクリーンショットは、失敗の原因を追うための一時的なデバッグ用なので、7 日で消す
- マネージドポリシーの説明文は変えない。変えるとポリシーが置き換えになり、固定の名前が衝突してデプロイが失敗するため

## 手順

### Playwright の版を上げる

1. `batch/package.json` の `playwright` と `@playwright/test` を、同じ新しい版にする
2. `batch/Dockerfile` の `FROM` のイメージのタグ (`mcr.microsoft.com/playwright:v{版}-jammy`) を、同じ版にする
3. 1 と 2 は同時に行い、1 つの変更に含める。片方だけを更新しない
