import * as cdk from 'aws-cdk-lib';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import { Construct } from 'constructs';
import { EcrStackBase, EcrStackBaseProps } from '@nagiyu/infra-common';

/**
 * dev のリポジトリを、イメージが残っていても、スタックの削除で消せるようにする。
 *
 * `EcrStackBase` は dev の削除ポリシーを DESTROY にするが、`EmptyOnDelete` を付けないため、
 * イメージが残っていると削除に失敗し、dev の環境を作り直せない。prod はイメージごと残す。
 */
function emptyOnDeleteInDev(repository: ecr.Repository, environment: string): void {
  if (environment === 'prod') {
    return;
  }
  (repository.node.defaultChild as ecr.CfnRepository).emptyOnDelete = true;
}

export interface WebECRStackProps extends cdk.StackProps {
  environment: string;
}

/**
 * niconico-mylist-assistant サービスの web パッケージ用 ECR スタック
 */
export class WebECRStack extends EcrStackBase {
  constructor(scope: Construct, id: string, props: WebECRStackProps) {
    const { environment, ...stackProps } = props;

    const baseProps: EcrStackBaseProps = {
      ...stackProps,
      serviceName: 'niconico-mylist-assistant-web',
      environment: environment as 'dev' | 'prod',
    };

    super(scope, id, baseProps);
    emptyOnDeleteInDev(this.repository, environment);
  }
}

export interface BatchECRStackProps extends cdk.StackProps {
  environment: string;
}

/**
 * niconico-mylist-assistant サービスの batch パッケージ用 ECR スタック
 * Phase 3 で使用予定
 */
export class BatchECRStack extends EcrStackBase {
  constructor(scope: Construct, id: string, props: BatchECRStackProps) {
    const { environment, ...stackProps } = props;

    const baseProps: EcrStackBaseProps = {
      ...stackProps,
      serviceName: 'niconico-mylist-assistant-batch',
      environment: environment as 'dev' | 'prod',
    };

    super(scope, id, baseProps);
    emptyOnDeleteInDev(this.repository, environment);
  }
}

export interface DevSyncECRStackProps extends cdk.StackProps {
  environment: string;
}

/**
 * niconico-mylist-assistant サービスの dev-sync (prod の DynamoDB を dev へ写す同期) 用 ECR スタック
 */
export class DevSyncECRStack extends EcrStackBase {
  constructor(scope: Construct, id: string, props: DevSyncECRStackProps) {
    const { environment, ...stackProps } = props;

    const baseProps: EcrStackBaseProps = {
      ...stackProps,
      serviceName: 'niconico-mylist-assistant-dev-sync',
      environment: environment as 'dev' | 'prod',
    };

    super(scope, id, baseProps);
    emptyOnDeleteInDev(this.repository, environment);
  }
}
