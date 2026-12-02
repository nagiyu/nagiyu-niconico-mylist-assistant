---
sources:
  - infra/bin/app.ts
  - infra/lib/cloudfront-stack.ts
  - infra/lib/github-actions-stack.ts
  - .github/workflows/deploy.yml
sources_hash: 63dc4fb0aeb7f1ba8c0d5be58dc385d3c3aeef9b980f2cfaf9c48c07218f21d5
---

# niconico-mylist-assistant のデプロイ先

niconico-mylist-assistant は、Web アプリ (Lambda の Function URL を CloudFront で配信) と、マイリスト登録を行う AWS Batch のジョブを AWS に載せる。dev と prod の両方にデプロイする。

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
| `NagiyuNiconicoMylistAssistantGitHubActions{Env}` | このリポジトリの GitHub Actions が AWS に入るためのロール | IAM ロール (dev のアカウントは `nagiyu-niconico-mylist-assistant-github-actions-dev` と `-pr`、prod のアカウントは `-prod`) |

CloudFront のスタックは `us-east-1` に固定する (CloudFront の制約)。ほかのスタックのリージョンは、環境変数 `CDK_DEFAULT_REGION` で、未設定なら `us-east-1`。

### GitHub Actions のロール

ロールは、同じ名前の GitHub Environment (`dev` / `prod`) のジョブか、PR のジョブ (`-pr`) だけが引き受けられる。権限は、デプロイが実際に使う操作を、このサービスの資材に絞っている。どのロールにも同じ権限が付く。

| 権限 | 使うところ |
|---|---|
| CDK の bootstrap のロール (`cdk-hnb659fds-*`) の引き受け | `cdk diff` と `cdk deploy` |
| `nagiyu-niconico-mylist-assistant-web-ecr-{env}` と `-batch-ecr-{env}` への push (push の最後に確かめるマニフェストの読み取りを含む) と、ECR のログイン | イメージの push |
| `nagiyu-auth-nextauth-secret-{env}` と `nagiyu-niconico-mylist-assistant-vapid-{env}` の `secretsmanager:GetSecretValue` | `cdk diff` と `cdk deploy` に渡す context |
| `NagiyuNiconicoMylistAssistant*` のスタックの `cloudformation:DescribeStacks` | スタックの出力の読み取り |
| public ECR のログイン | イメージのビルド (ベースイメージの pull) |

自分の資材の外に及ぶのは、auth の NextAuth のシークレットの読み取りだけである。

ロールができるまで CI は AWS に入れないため、スタックを最初に作るときは、合成したテンプレートを人が CloudFormation の画面から上げる。

## デプロイの流れ

`.github/workflows/deploy.yml` が行う。

| 項目 | 内容 |
|---|---|
| トリガー | develop・`integration/**`・master への push (文書・テスト・検査のワークフローなど、デプロイする資材に関わらないものだけの変更では走らない)。手動実行 (環境と、差分を見るだけ (`diff`) かデプロイまで行う (`deploy`) かを選ぶ) |
| デプロイ先の環境 | 手動実行は選んだ環境。master への push は prod、それ以外の push は dev |
| AWS の認証 | デプロイ先の環境と同じ名前の GitHub Environment の変数 `AWS_ROLE_ARN` のロール |
| 並行実行 | 環境ごとに直列化する。実行中の run は止めず、待機中は最新だけ残す |
| イメージのタグ | コミットの SHA。web と batch で同じ |
| 版 | web と batch の、それぞれの `package.json` の `version`。イメージのビルドの `APP_VERSION` に渡す。CDK に渡す `APP_VERSION` は web の版 |

```mermaid
flowchart TD
    A[diff<br/>全スタックの差分] --> B[infrastructure-base<br/>ロール・DynamoDB・Secrets・ECR 2 つ・S3]
    B --> C[build<br/>web と batch のイメージ]
    C --> D[infrastructure-app<br/>全スタック]
    D --> E[verify<br/>ヘルスチェック]
```

| ジョブ | 内容 |
|---|---|
| `diff` | シークレットを取り出し、全スタックの `cdk diff` をログに残す。手動実行で `diff` を選んだときは、ここで終わる |
| `infrastructure-base` | ロール・DynamoDB・Secrets・Web ECR・Batch ECR・S3 のスタックをデプロイする。ロールに足した権限が、同じ実行の後続のジョブから効くよう、ロールのスタックを先に置く |
| `build` | ECR のスタックの出力からリポジトリを取り出し、web と batch のイメージを並行してビルドして push する |
| `infrastructure-app` | シークレットを取り出し、全スタックをデプロイする (`--all`) |
| `verify` | CloudFront のスタックの出力からディストリビューションのドメイン名を取り出し、そのドメインの `/api/health` が 200 を返すまで確かめる |

シークレットは、NextAuth のシークレットを `--context nextAuthSecret` に、VAPID キーの公開鍵と秘密鍵を `--context vapidPublicKey` と `vapidPrivateKey` に渡す。渡さないと仮の値 `PLACEHOLDER` で合成される。

CloudFront のキャッシュ削除は行わない。

## 理由

Lambda のスタックには、Batch のジョブキューとジョブ定義の ARN を、Batch のスタックの出力ではなく、命名規則から組み立てて渡す。ジョブ定義はリビジョンが変わるたびに値が変わり、スタック間の Export の値が変わると CloudFormation が更新を拒否するため、Export と Import を使わない。
