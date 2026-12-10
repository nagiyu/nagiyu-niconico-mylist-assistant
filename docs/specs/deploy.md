---
sources:
  - infra/bin/app.ts
  - infra/lib/ecr-stacks.ts
  - infra/lib/cloudfront-stack.ts
  - infra/lib/github-actions-stack.ts
  - .github/workflows/deploy.yml
sources_hash: f9c58a893cd473126334ad89519d5517970ae422572fa9570061996b804bc2af
---

# niconico-mylist-assistant のデプロイ先

niconico-mylist-assistant は、Web アプリ (Lambda の Function URL を CloudFront で配信) と、マイリスト登録を行う AWS Batch のジョブを AWS に載せる。dev と prod の両方にデプロイする。加えて、prod の動画基本情報を dev へ写す同期 ([dev への同期](../requirements/functional/dev-sync.md)) を持ち、その Lambda は dev に、prod のテーブルを読むロールは prod にだけ置く。

## ホスト名

| 環境 | ホスト名 |
|---|---|
| dev | `niconico-mylist-assistant.dev.nagiyu.com` |
| prod | `niconico-mylist-assistant.nagiyu.com` |

DNS レコードは、dev は CloudFront の基底スタックが、prod は shared の CNAME が作る。詳しくは nagiyu-platform の [DNS レコードの作り方](https://github.com/nagiyu/nagiyu-platform/blob/develop/docs/platform/specs/deploy.md#dns-レコードの作り方) を参照。

## スタック

`infra/bin/app.ts` が作る。環境は CDK の context `env` (既定は `dev`) で決まり、`{Env}` は `Dev` または `Prod`。dev と prod は別の AWS アカウントにある。

| スタック | 役割 | 含むリソース |
|---|---|---|
| `NagiyuNiconicoMylistAssistantDynamoDB{Env}` | データの保存 | DynamoDB テーブル |
| `NagiyuNiconicoMylistAssistantSecrets{Env}` | シークレット | Secrets Manager のシークレット ([シークレット](./resource/secrets.md)) |
| `NagiyuNiconicoMylistAssistantS3{Env}` | スクリーンショットの保存 | S3 バケット |
| `NagiyuNiconicoMylistAssistantWebECR{Env}` | Web アプリのイメージの置き場 | ECR リポジトリ |
| `NagiyuNiconicoMylistAssistantBatchECR{Env}` | バッチのイメージの置き場 | ECR リポジトリ |
| `NagiyuNiconicoMylistAssistantBatch{Env}` | ジョブの実行 | AWS Batch。DynamoDB・Secrets・S3・Batch ECR のスタックに依存する |
| `NagiyuNiconicoMylistAssistantLambda{Env}` | Web アプリの実行 | Lambda (Function URL つき)。DynamoDB・Secrets・Web ECR・Batch のスタックに依存する |
| `NagiyuNiconicoMylistAssistantCloudFront{Env}` | Web アプリの配信 | CloudFront、Route53 の ALIAS (dev のみ)。Lambda のスタックに依存する |
| `NagiyuNiconicoMylistAssistantDevSyncECRDev` | 同期の Lambda のイメージの置き場 (dev のみ) | ECR リポジトリ |
| `NagiyuNiconicoMylistAssistantDevSyncDev` | 同期の実行と起動 (dev のみ) | Lambda、EventBridge Scheduler のスケジュール ([同期の実行環境](./resource/dev-sync-runtime.md))。DevSync ECR のスタックに依存する |
| `NagiyuNiconicoMylistAssistantDevSyncSourceReaderProd` | 同期が prod のテーブルを読むためのロール (prod のみ) | IAM ロール ([dev-sync の読み取りロール](./resource/dev-sync-source-reader.md)) |
| `NagiyuNiconicoMylistAssistantGitHubActions{Env}` | このリポジトリの GitHub Actions が AWS に入るためのロール | IAM ロール (dev のアカウントは `nagiyu-niconico-mylist-assistant-github-actions-dev` と `-pr`、prod のアカウントは `-prod`) |

ECR のリポジトリは、prod ではスタックを消しても残し、dev ではイメージごと消す (`EmptyOnDelete`)。

CloudFront のスタックは `us-east-1` に固定する (CloudFront の制約)。ほかのスタックのリージョンは、環境変数 `CDK_DEFAULT_REGION` で、未設定なら `us-east-1`。

### GitHub Actions のロール

ロールは、同じ名前の GitHub Environment (`dev` / `prod`) のジョブか、PR のジョブ (`-pr`) だけが引き受けられる。権限は、デプロイが実際に使う操作を、このサービスの資材に絞っている。同じアカウントのロールには同じ権限が付く。

| 権限 | 使うところ |
|---|---|
| CDK の bootstrap のロール (`cdk-hnb659fds-*`) の引き受け | `cdk diff` と `cdk deploy` |
| `nagiyu-niconico-mylist-assistant-web-ecr-{env}` と `-batch-ecr-{env}`、dev は `-dev-sync-ecr-dev` への push (push の最後に確かめるマニフェストの読み取りを含む) と、ECR のログイン | イメージの push |
| `nagiyu-auth-nextauth-secret-{env}` と `nagiyu-niconico-mylist-assistant-vapid-{env}` の `secretsmanager:GetSecretValue` | `cdk diff` と `cdk deploy` に渡す context |
| `NagiyuNiconicoMylistAssistant*` のスタックの `cloudformation:DescribeStacks` | スタックの出力の読み取り |
| public ECR のログイン | イメージのビルド (ベースイメージの pull) |

自分の資材の外に及ぶのは、auth の NextAuth のシークレットの読み取りだけである。

ロールができるまで CI は AWS に入れないため、スタックを最初に作るときは、合成したテンプレートを人が CloudFormation の画面から上げる。

## デプロイの流れ

`.github/workflows/deploy.yml` が行う。

| 項目 | 内容 |
|---|---|
| トリガー | develop・`integration/**`・master への push (文書・テスト・検査のワークフロー・画面の撮影の仕組み・docs のサイトなど、デプロイする資材に関わらないものだけの変更では走らない)。手動実行 (環境と、差分を見るだけ (`diff`) かデプロイまで行う (`deploy`) かを選ぶ。dev へデプロイするときは、対象の PR 番号と、ロックを持ち越すかを渡す。デプロイせずに、ロックを持ち越しに付け替えるだけにもできる) |
| デプロイ先の環境 | 手動実行は選んだ環境。master への push は prod、それ以外の push は dev |
| AWS の認証 | デプロイ先の環境と同じ名前の GitHub Environment の変数 `AWS_ROLE_ARN` のロール |
| 並行実行 | 環境ごとに直列化する。実行中の run は止めず、待機中は最新だけ残す。dev のロックの判定と書き込みも、この直列化の中で行う |
| dev の排他 | dev へのデプロイは、ロックで、ほかのブランチのデプロイと排他する (下の「dev のロック」) |
| イメージのタグ | コミットの SHA。web・batch・dev-sync で同じ |
| 版 | web と batch の、それぞれの `package.json` の `version`。イメージのビルドの `APP_VERSION` に渡す。CDK に渡す `APP_VERSION` は web の版。dev-sync は版を使わず、空を渡す |

```mermaid
flowchart TD
    A[diff<br/>dev のロック・全スタックの差分] --> B[infrastructure-base<br/>ロール・DynamoDB・Secrets・ECR・S3]
    B --> C[build<br/>web・batch・dev-sync のイメージ]
    C --> D[infrastructure-app<br/>全スタック]
    D --> E[verify<br/>ヘルスチェック]
```

| ジョブ | 内容 |
|---|---|
| `diff` | dev へデプロイするときは、先にロックを取る (下の「dev のロック」)。シークレットを取り出し、全スタックの `cdk diff` をログに残す。手動実行で `diff` を選んだときは、ここで終わる |
| `infrastructure-base` | ロール・DynamoDB・Secrets・Web ECR・Batch ECR・S3 のスタックと、dev では DevSync ECR のスタックをデプロイする。ロールに足した権限が、同じ実行の後続のジョブから効くよう、ロールのスタックを先に置く |
| `build` | ECR のスタックの出力からリポジトリを取り出し、web と batch のイメージ (dev では dev-sync のイメージも) を並行してビルドして push する。prod には dev-sync の ECR が無いので、prod では dev-sync を外す |
| `infrastructure-app` | シークレットを取り出し、全スタックをデプロイする (`--all`) |
| `verify` | CloudFront のスタックの出力からディストリビューションのドメイン名を取り出し、そのドメインの `/api/health` が 200 を返すまで確かめる。dev では、載せたブランチとコミットを、ロックの置き場の `nagiyu-niconico-mylist-assistant/current` に書く |

シークレットは、NextAuth のシークレットを `--context nextAuthSecret` に、VAPID キーの公開鍵と秘密鍵を `--context vapidPublicKey` と `vapidPrivateKey` に渡す。渡さないと仮の値 `PLACEHOLDER` で合成される。

CloudFront のキャッシュ削除は行わない。

### dev のロック

dev へのデプロイ (push と、手動実行の `deploy`) と、手動実行の `hold-only` では、`diff` の初めに nagiyu-workflows の dev のロックの部品を呼ぶ。ロックの置き場は dev のアカウントの S3 バケット `nagiyu-dev-lock` で、キーの形と部品の振る舞いは [nagiyu-workflows の dev のロック](https://github.com/nagiyu/nagiyu-workflows/blob/develop/docs/dev-lock.md) にある。手動実行の `diff` と、prod へのデプロイでは、ロックを使わない。

| 場面 | 振る舞い |
|---|---|
| push で、先頭のコミットをマージコミットに持つ PR を引けない | デプロイせずに、成功で終わる (`diff` の後続のジョブは走らない) |
| ほかのブランチのロックがある | 持ち主を警告に出し、差分を取らずに `diff` が成功で終わる。後続のジョブは走らず、デプロイしない。ロックが消えたら、手動実行で流し直す |
| 手動実行 | 渡した PR 番号をロックの持ち主にし、実行したブランチの最新を載せる。持ち越しを選ぶと、ロックのキーを `pr-{PR 番号}.hold` にする |
| 手動実行で `hold-only` を選ぶ | デプロイせずに、渡した PR 番号のロックを持ち越しに付け替えて、`diff` が成功で終わる。環境に prod を選ぶと失敗する |
| develop で走る | ロックを取る前に、マージ元の integration のロックを、持ち越しを含めてすべて消す |

ロックへの読み書きは、dev のロール (`nagiyu-niconico-mylist-assistant-github-actions-dev`) で行う。権限はロックのバケットのポリシーが与えるので、ロールのスタックには足さない ([dev のロックの置き場](https://github.com/nagiyu/nagiyu-shared-infra/blob/develop/docs/specs/resource/dev-lock.md))。

## 理由

Lambda のスタックには、Batch のジョブキューとジョブ定義の ARN を、Batch のスタックの出力ではなく、命名規則から組み立てて渡す。ジョブ定義はリビジョンが変わるたびに値が変わり、スタック間の Export の値が変わると CloudFormation が更新を拒否するため、Export と Import を使わない。
