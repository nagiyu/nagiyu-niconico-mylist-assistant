---
sources:
  - core/src/types/index.ts
  - core/src/entities/batch-job.entity.ts
  - core/src/mappers/batch-job.mapper.ts
  - batch/src/lib/job-status.ts
sources_hash: 55ab39d413d8ab596d7f737f0f9ec201bd1d27d3bc4986a7ff83b9bcaecfa276
---

# マイリスト登録ジョブ

マイリストの登録を 1 回依頼したときに作る、進み具合と結果の記録。AWS Batch のジョブ 1 件に対応し、画面はこの記録を読んで状態を見せる。

## 説明

| 項目 | 内容 |
|---|---|
| `jobId` | AWS Batch のジョブ ID |
| `userId` | 依頼した利用者。記録は利用者ごとに分かれ、自分の分だけ読める |
| `status` | 下の表 |
| `result` | 結果。`registeredCount` (成功)、`failedCount` (失敗)、`totalCount`、`errorMessage` (あれば) |
| `createdAt` / `updatedAt` / `completedAt` | 作成・更新・完了の日時 |
| `pushSubscription` | 完了を知らせる Web Push の宛先。依頼のときに添えられたときだけある |

| `status` | 意味 |
|---|---|
| `SUBMITTED` | 依頼を受けて Batch に投入した。画面での表示は「投入済み」 |
| `RUNNING` | バッチが動いている。「実行中」 |
| `SUCCEEDED` | 完了。「完了」 |
| `FAILED` | 失敗。「失敗」 |

- 完了の判定は、バッチが決める。全件の登録に失敗した (成功が 0 件で失敗が 1 件以上) ときだけ `FAILED`、それ以外 (全件成功、一部失敗) は `SUCCEEDED`。一部失敗かどうかは `result.failedCount` で見分ける
- 記録は、作成の 7 日後以降に自動で消える (DynamoDB の TTL。消えるまでに遅れることがある)
