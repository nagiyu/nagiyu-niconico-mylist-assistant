---
sources:
  - infra/lib/dev-sync-stack.ts
  - infra/lib/dev-sync-manifest.ts
  - infra/lib/dev-sync-names.ts
  - dev-sync/Dockerfile
sources_hash: f5125f5b8c581014eb69e990f57b170516afff3a8b654c7510ba8db9622e03ce
---

# 同期の実行環境

prod のテーブルを dev へコピーする Lambda 関数と、その実行ロール、ジョブごとに関数を起動する EventBridge Scheduler のスケジュール。ジョブはマニフェストに並べて宣言する。dev アカウントにだけ作る。

## リソース

| 名前 | 種類 | 用途 |
|---|---|---|
| `nagiyu-niconico-mylist-assistant-dev-sync-dev` | Lambda 関数 (ECR イメージ) | [同期バッチ](../batch/dev-sync.md)。1 回の起動で 1 ジョブを処理する |
| `nagiyu-niconico-mylist-assistant-dev-sync-dev-execution` | IAM ロール | 関数の実行ロール |
| 名前は CDK が決める | IAM ロール | Scheduler が関数を起動するためのロール |
| `nagiyu-niconico-mylist-assistant-dev-sync-{添字}` | EventBridge Scheduler のスケジュール | ジョブ 1 件につき 1 つ。添字はマニフェストでの位置 (0 から) |
| `/aws/lambda/nagiyu-niconico-mylist-assistant-dev-sync-dev` | CloudWatch Logs のロググループ | 関数のログ |

- スタックは `NagiyuNiconicoMylistAssistantDevSyncDev`。関数のイメージの置き場は `NagiyuNiconicoMylistAssistantDevSyncECRDev` の ECR リポジトリ ([デプロイ先](../deploy.md))
- 関数の設定のうち、下で触れないものは [Lambda 関数の共通部品](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/lambda-function.md)のとおり
- スタックの Output は、`SyncFunctionArn`、`SyncFunctionName`、`ManifestEntryCount` (マニフェストのジョブ数)

## 設定値

### Lambda 関数

[Lambda 関数の共通部品](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/lambda-function.md)の既定値との差分は次のとおり。

| 項目 | 値 |
|---|---|
| メモリ | 256 MB |
| タイムアウト | 15 分 |
| イメージ | `dev-sync/Dockerfile` でビルドする。ベースは AWS Lambda の Node.js 26 のイメージ |
| 起動するハンドラー (`cmd`) | `dev-sync/dist/src/sync-handler.handler` |
| 実行ロール | このスタックで作る (下の「権限」) |

- 表にない項目は、共通部品の既定のまま。タグの `Service` は `niconico-mylist-assistant-dev-sync`
- エラーイベントのテーブルへの書き込みは、共通部品の既定のまま有効。失敗は [同期バッチ](../batch/dev-sync.md)の「失敗したとき」のとおり報告される

### スケジュール

| 項目 | 値 |
|---|---|
| 名前 | `nagiyu-niconico-mylist-assistant-dev-sync-{添字}` |
| 式 | マニフェストの `schedule` |
| `flexibleTimeWindow` | OFF |
| 状態 | ENABLED |
| 起動先 | 同期の Lambda 関数 (Scheduler のロールで起動する) |
| input | ジョブ設定の JSON。`sourceTable`、`destTable`、`strategy`、`delete`、と、あれば `scope`、`gsi` |

- スケジュールは、dev アカウントの既定のスケジュールグループに入る。名前はグループの中で一意で、64 文字までなので、サービスの名前と添字だけで作る

### ジョブ

マニフェストに、今は 1 件ある。戦略の意味は[同期戦略](../term/sync-strategy.md)にある。

| コピー元 (prod) | コピー先 (dev) | 戦略 | 対象の PK | 削除 | スケジュール |
|---|---|---|---|---|---|
| `nagiyu-niconico-mylist-assistant-dynamodb-prod` | `nagiyu-niconico-mylist-assistant-dynamodb-dev` | `mirror` | `VIDEO#` で始まる | `on` | `rate(1 day)` |

- 対象は[動画基本情報](../term/video-basic-info.md) (`VIDEO#`) だけ。利用者ごとのデータ (`USER#` 系) は対象外 ([単一テーブル](../data/main-table.md))
- 削除 `on` は、prod で削除された動画を、dev からも消すため。削除の範囲も `VIDEO#` の中に限られる

### 合成時の検査

マニフェストの `destTable` が `-dev` で終わらないジョブがあると、CDK の合成 (synth) を中止する。同じ検査を、関数の実行時にも行う ([同期バッチ](../batch/dev-sync.md))。

- 合成時に止めるのは、prod のテーブルへの書き込み権限が、合成の時点で発行されること自体を防ぐため
- 実行時にも止めるのは、ジョブ設定を手で渡して関数を呼ばれたときに、合成時の検査では防げないため

## 環境変数

| 名前 | 意味 | 値の出どころ |
|---|---|---|
| `NODE_ENV` | 実行環境の名前 | `dev` |
| `SOURCE_READER_ROLE_ARN` | prod のテーブルを読むために引き受けるロールの ARN | [dev-sync の読み取りロール](./dev-sync-source-reader.md)の ARN。prod アカウントの ID とロール名の定数から、スタックが組み立てる |
| `ERROR_EVENTS_TABLE_NAME` | エラーイベントの書き込み先 | `nagiyu-error-events-dev`。共通部品が設定する |

## 権限

### 実行ロール

`nagiyu-niconico-mylist-assistant-dev-sync-dev-execution`。Lambda が引き受ける。

| 対象 | 許可する操作 |
|---|---|
| prod の読み取りロール (`SOURCE_READER_ROLE_ARN`) | `sts:AssumeRole` だけ。prod のテーブルへ直接の権限はない |
| コピー先テーブル (マニフェストの `destTable`) | `dynamodb:PutItem` |
| コピー先テーブルのうち、削除 `on` のジョブのもの | `dynamodb:DeleteItem`、`dynamodb:Scan` |
| エラーイベントのテーブル | `dynamodb:PutItem` (共通部品の既定) |
| ログ | AWS 管理ポリシー `AWSLambdaBasicExecutionRole` |

- 権限はコピー先のテーブル単位 (インデックスは含まない) で、マニフェストの内容から決まる。マニフェストにないテーブルへ手で書き込むジョブは、権限エラーになる
- ロール名は、prod の読み取りロールの信頼ポリシーが条件に使う。名前を変えると、AssumeRole できなくなる

### Scheduler のロール

`scheduler.amazonaws.com` が引き受ける。許可する操作は、同期の Lambda 関数への `lambda:InvokeFunction` だけ。

## 理由

- ジョブをマニフェストで宣言するのは、同期の対象を足す作業を、マニフェストへの追加で終わらせるため。スケジュールと権限 (コピー先の書き込みと、prod 側の読み取り) は、マニフェストから生成される
- 権限を次のように分けて、prod を壊さないことを最優先にしている
    - prod には読むだけにする。実行ロールは、prod のテーブルへの権限を持たず、prod 側の読み取りロールの引き受けだけを持つ。prod への書き込みの権限は、そもそも発行しない
    - コピー先は dev のテーブルに限る。合成時と実行時の両方で `-dev` で終わることを検査する (理由は「合成時の検査」)
    - 削除の権限は、削除するジョブのコピー先にだけ付ける。削除しないジョブのコピー先に、余計な権限を与えない

## 手順

### 同期の対象を足す

1. 写すべきデータかを、nagiyu-platform の [dev 環境のデータ](https://github.com/nagiyu/nagiyu-platform/blob/develop/docs/platform/rules/dev-data.md)の分類で判断する。利用者ごとのデータは写さない
2. `infra/lib/dev-sync-manifest.ts` の `MANIFEST` に、ジョブ (コピー元・コピー先・戦略・削除・スケジュール) を足す。コピー先は `-dev` で終わるテーブルにする。戦略は[同期戦略](../term/sync-strategy.md)の「選び方」で決める
    - `mirror` の `scope.pkPrefix` は、マニフェストの型では省略できるが、実行時の検証では必須である。省略すると検証で失敗する。PK で絞らないときは、空文字を指定する
3. コピー元が新しいテーブルなら、prod へリリースするまで、そのジョブの読み取りは権限エラーで失敗する。読み取りロールの対象は、マニフェストから prod へのデプロイで作られる ([dev-sync の読み取りロール](./dev-sync-source-reader.md))
4. develop・`integration/**` に入れると、dev へデプロイされる ([デプロイ先](../deploy.md))。足した直後は、スケジュールを待たずに[同期バッチ](../batch/dev-sync.md)の「手順」で手で流して確かめられる
