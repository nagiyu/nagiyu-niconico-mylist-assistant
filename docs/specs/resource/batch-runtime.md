---
sources:
  - infra/lib/batch-stack.ts
  - infra/lib/policies/batch-runtime-policy.ts
  - infra/lib/s3-stack.ts
  - batch/Dockerfile
  - batch/package.json
  - batch/src/lib/job-environment.ts
sources_hash: 5ef4637f395c5d07b6606967e38434e10116ee264a4a3f1acb3bfe4dc94efebd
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

- イメージは Playwright の公式イメージ (jammy) を土台にし、Node を公式のバイナリのメジャー 26 の最新 (マイナーとパッチは、ビルドの時点で nodejs.org の `latest-v26.x/` が指す版) に差し替える。メジャーは `batch/Dockerfile` の `ARG NODE_VERSION` で持ち、取る場所、`SHASUMS256.txt` から行を選ぶ条件、ビルドの中の版の確かめが、この値を使う。同梱の Node は消し、`/usr/local` に置いた Node だけが残る。起動のコマンドは `node batch/dist/index.js`
- 差し替えの版は、`latest-v26.x/` の `SHASUMS256.txt` から、ファイル名が `node-v<メジャー>.<マイナー>.<パッチ>-linux-<アーキテクチャ>.tar.gz` (`<メジャー>` は `ARG NODE_VERSION`、`<マイナー>` と `<パッチ>` は任意の数字。`<アーキテクチャ>` は、イメージのビルドの中の `dpkg --print-architecture` が amd64 なら x64、arm64 なら arm64) の行を 1 つ選んで決める。tarball は版の決まった `dist/v<版>/` から取り、選んだ行の sha256 で照合する。差し替えに成功したら、選んだ版をビルドのログに出す
- nodejs.org からの取得 (`SHASUMS256.txt` と tarball のそれぞれ) は、失敗したら、最初の 1 回に加えて 3 回まで再試行し (HTTP の 404 や接続の切断など、取得の失敗の種類によらない。sha256 の不一致は含まない)、尽きたらビルドが失敗する
- 次のときは、ビルドが失敗する
    - ビルドの中の `dpkg --print-architecture` が amd64 でも arm64 でもない
    - `SHASUMS256.txt` の中で、上のファイル名に合う行が 1 つに決まらない (0 行か 2 行以上)
    - sha256 が合わない
    - 差し替えた `node --version` のメジャーが `ARG NODE_VERSION` と違う
    - 差し替えた `node --version` が選んだ版でない
    - 差し替えたあとの `npm --version` の終了コードが 0 以外になる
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
| web が名前から組み立てたジョブキューとジョブ定義に、ジョブを投入できる | dev 結合環境 |
| ジョブが、単一テーブルを読み書きできる | dev 結合環境 |
| ジョブが、単一テーブルの項目を消せない | dev 結合環境 |
| ジョブが、暗号化キーのシークレットを読める | dev 結合環境 |
| ジョブロールが、VAPID キーのシークレットを読める | 担保なし (バッチは VAPID キーを環境変数から読み、この権限を使わない。`infra/` のコードを読んで確かめる) |
| ジョブ定義が、環境変数の表の値をジョブに渡す | dev 結合環境 |
| 暗号化キーのシークレット名を、`ENCRYPTION_SECRET_NAME` が無ければ `SHARED_SECRET_KEY` から読む | ユニットテスト |
| ジョブのログが、バッチのロググループに出る | dev 結合環境 |
| ジョブのログのストリームの接頭辞が、設定値の表のとおりである | dev 結合環境 |
| ジョブが、失敗した画面のスクリーンショットをバケットに置ける | dev 結合環境 |
| ジョブが、エラーイベントのテーブルに書ける | dev 結合環境 |
| ジョブのタスクが、外向きの通信でニコニコ動画に届く | dev 結合環境 |
| バッチのイメージの中で、Playwright のブラウザが起動する | dev 結合環境 |
| バッチのイメージの `node` が `/usr/local` の Node を指し、同梱の Node が残っていない | dev 結合環境 |
| バッチのイメージの `/usr/local` の Node が、ビルドの時点で `latest-v26.x/` が指していた版である | dev 結合環境 |
| ビルドのログに、選んだ Node の版が出る | 担保なし (デプロイの run の build のログで見る) |
| ビルドの中の `dpkg --print-architecture` が amd64 でも arm64 でもないと、ビルドが失敗する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| `SHASUMS256.txt` の中で、選ぶファイル名に合う行が 1 つに決まらないと、ビルドが失敗する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| sha256 が合わないと、ビルドが失敗する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| 差し替えた `node --version` のメジャーが `ARG NODE_VERSION` と違うと、ビルドが失敗する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| 差し替えた `node --version` が選んだ版でないと、ビルドが失敗する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| 差し替えたあとの `npm --version` の終了コードが 0 以外になると、ビルドが失敗する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| `SHASUMS256.txt` の取得が失敗すると、再試行する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| tarball の取得が失敗すると、再試行する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| sha256 が合わないときは、再試行しない | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| `SHASUMS256.txt` の取得が再試行し尽くしても失敗すると、ビルドが失敗する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| tarball の取得が再試行し尽くしても失敗すると、ビルドが失敗する | 担保なし (`batch/Dockerfile` を読んで確かめる) |
| 計算環境の最大 vCPU が、設定値の表のとおりである | dev 結合環境 |
| 計算環境が、設定値の表の置き場所にある | dev 結合環境 |
| ジョブキューの優先度が、設定値の表のとおりである | dev 結合環境 |
| ジョブの vCPU が、設定値の表のとおりである | dev 結合環境 |
| ジョブのメモリが、設定値の表のとおりである | dev 結合環境 |
| ジョブのタスクに、パブリック IP が付く | dev 結合環境 |
| ジョブのタイムアウトが、設定値の表のとおりである | dev 結合環境 |
| ジョブの試行回数が、設定値の表のとおりである | dev 結合環境 |
| ジョブ定義のイメージが、バッチ用の ECR リポジトリの `IMAGE_TAG` のタグである | dev 結合環境 |
| `IMAGE_TAG` が無いと、デプロイが失敗する | 担保なし (`infra/` のコードを読んで確かめる) |
| ロググループの保持期間が、設定値の表のとおりである | dev 結合環境 |
| スタックを消すと、ロググループが一緒に消える | 担保なし (`infra/` のコードの削除の設定を読んで確かめる) |
| スクリーンショットのバケットに、設定値の表の日数で消すライフサイクルの規則がある | dev 結合環境 |
| スクリーンショットのバケットのバージョニングが無効である | dev 結合環境 |
| スクリーンショットのバケットが暗号化されている | dev 結合環境 |
| スクリーンショットのバケットのパブリックアクセスが遮断されている | dev 結合環境 |
| スクリーンショットのバケットが、HTTPS でない要求を拒む | dev 結合環境 |
| スタックを消すと、prod ではバケットが残る | 担保なし (`infra/` のコードの削除の設定を読んで確かめる) |
| スタックを消すと、dev ではバケットがオブジェクトごと消える | 担保なし (`infra/` のコードの削除の設定を読んで確かめる) |
| リソースに、`Application`・`Service`・`Environment` のタグが付く | dev 結合環境 |

## 理由

- 実行基盤に AWS Batch (Fargate) を使う。100 件を登録するには、動画の間に最低 2 秒の待ちを置くだけで最低 200 秒かかる。再試行やネットワークの遅延を含めると、Lambda の 15 分の上限では足りない。Batch は時間の上限が長く、Playwright をコンテナで動かせる
- ジョブの資源は 1 vCPU・2,048 MB にする。ヘッドレスの Chromium を動かし、最大 100 件の登録を完走するために要る量である。下げるときは、ブラウザが起動して登録を完走することを確かめる
- 計算環境の最大が 4 vCPU なのは、ジョブ 1 つが 1 vCPU を使うので、同時に動くジョブを最大 4 つにするため
- Playwright の版は、npm のパッケージ (`playwright` と `@playwright/test`) と、Docker イメージのタグで同じにする。ずれると、イメージの中にその版のブラウザの実行ファイルがなく、コンテナが起動に失敗する
- Node を差し替えるのは、Playwright の公式イメージに同梱の Node の版が、そのイメージが出た時点で決まり、あとから出た Node の修正版が、Playwright の新しいイメージが出るまで入らないため。作り直すたびにメジャーの中の最新 (マイナーとパッチ) を入れる
    - 最新が入るのは、キャッシュを使わずに作り直したときである。デプロイの build は、キャッシュを持たないランナーで、キャッシュを取り込まずに作るので、デプロイのたびにその時点の最新が入る。キャッシュのある手元のビルドでは、差し替えの層が使い回されて、版が変わらない
    - メジャーだけを決めるのは、[web](./web-runtime.md) と [dev-sync](./dev-sync-runtime.md) のイメージが、メジャーだけのタグのベースイメージで、作り直すたびにメジャーの中の最新が入るのにそろえるためである
    - 版は `latest-v26.x/` の `SHASUMS256.txt` で決め、tarball は版の決まった `dist/v<版>/` から取る。`latest-v26.x/` は最新の版のファイルしか置かない (2026-12-20 に、`latest-v26.x/` の 26.15.0 の tarball は x64・arm64 とも 404 だった) ので、`SHASUMS256.txt` を取ってから tarball を取るまでに新しい版が出ると、`latest-v26.x/` からは取れない
    - sha256 はリポジトリに固定せず、版を決めた `SHASUMS256.txt` の行で照合する。固定すると、新しい版が出たときに照合が合わずにビルドが落ちる (版も一緒に固定すれば、作り直しても版が変わらない)。改ざんへの備えは配布元から HTTPS で取ることに任せ、配布元そのものが改ざんされたときの備えは手放す
    - nodejs.org からの取得は、失敗の種類によらず再試行する。一時的な失敗でビルドが落ちるのを避けるためである。版の決め方が誤っていたときの 404 も、再試行してから落ちる。sha256 の照合は取得のあとに行い、再試行の対象に入れない。不一致は、配布物か経路の異常として、取り直さずにビルドを落とす
    - 採らない案は次のとおり

        | 案 | 採らない理由 |
        |---|---|
        | 版と sha256 を固定し、手で上げる | 作り直しても新しい版が入らず、修正版が出るたびに手で上げる必要がある |
        | Playwright のイメージの同梱の Node に頼る | 同梱の Node は、Playwright の新しいイメージが出るまで上がらない |
        | `SHASUMS256.txt` の署名 (`.asc`) を検証する | リリース担当の公開鍵をリポジトリで持ち、鍵の入れ替わりを追い続ける必要がある。配布元から HTTPS で取ることで足りるとする |
        | 取得の再試行を、HTTP の一時的な応答 (408、429、5xx) とタイムアウトだけにする | 転送の途中の切断などで、再試行せずにビルドが落ちる |
        | tarball も `latest-v26.x/` から取る | `SHASUMS256.txt` を取ってから tarball を取るまでに新しい版が出ると、取れずにビルドが落ちる |
- スクリーンショットは、失敗の原因を追うための一時的なデバッグ用なので、7 日で消す
- マネージドポリシーの説明文は変えない。変えるとポリシーが置き換えになり、固定の名前が衝突してデプロイが失敗するため

## 手順

### Playwright の版を上げる

1. `batch/package.json` の `playwright` と `@playwright/test` を、同じ新しい版にする
2. `batch/Dockerfile` の `FROM` のイメージのタグ (`mcr.microsoft.com/playwright:v{版}-jammy`) を、同じ版にする
3. 1 と 2 は同時に行い、1 つの変更に含める。片方だけを更新しない
