/**
 * サービスごとに違う値。テンプレートから作った直後に、ここを書き換える
 *
 * 書いてある値は、テンプレートのリポジトリ (nagiyu-service-template) 自身のもの。
 * 書き換え忘れても、ロールの信頼がテンプレートのリポジトリを指すので、デプロイは入れずに落ちる。
 *
 * スタック名・ECR のリポジトリ名・ロールの名前と信頼の条件は、すべてここから組み立てる。
 * `.github/workflows/deploy.yml` の `STACK_PREFIX` は、`stackPrefix` と同じ値にそろえる
 */
export const service = {
  /** サービス名。`nagiyu-{serviceName}-ecr-dev` などの資材の名前に入る */
  serviceName: 'service-template',
  /** スタック名の接頭辞。`{stackPrefix}Ecr{Dev|Prod}` などになる */
  stackPrefix: 'NagiyuServiceTemplate',
  /** GitHub のリポジトリ */
  repository: 'nagiyu/nagiyu-service-template',
  // GitHub が出す OIDC トークンの sub に、オーナーとリポジトリの ID が入るため
  /** GitHub のオーナー (nagiyu) の ID */
  ownerId: 153594832,
  /** GitHub のリポジトリの ID。`gh api repos/{owner}/{repo} --jq .id` で分かる */
  repositoryId: 1477625022,
} as const;
