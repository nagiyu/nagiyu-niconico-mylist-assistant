import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
import { createEcrImageFunction, getServiceUrl, grantCloudFrontInvoke } from '@nagiyu/infra-common';
import { WebRuntimePolicy } from './policies/web-runtime-policy';

export interface LambdaStackProps extends cdk.StackProps {
  environment: string;
  appVersion: string;
  webEcrRepositoryName: string;
  dynamoTable: dynamodb.ITable;
  nextAuthSecret: string; // NextAuth Secret (Auth サービスから取得)
  batchJobQueueArn: string; // Batch Job Queue ARN
  batchJobDefinitionArn: string; // Batch Job Definition ARN
  encryptionSecretArn: string; // Encryption Secret ARN
  encryptionSecretName: string; // Encryption Secret Name
  vapidSecretArn: string; // VAPID Secret ARN（IAM ポリシー用）
  vapidPublicKey: string; // VAPID 公開鍵（デプロイ時に Secrets Manager から取得）
  vapidPrivateKey: string; // VAPID 秘密鍵（デプロイ時に Secrets Manager から取得）
}

/**
 * Niconico Mylist Assistant Lambda Stack
 *
 * Web Lambda（Next.js）を作成します。
 * また、マネージドポリシー（WebRuntimePolicy）を作成し、
 * Lambda 実行ロールに付与します。
 */
export class LambdaStack extends cdk.Stack {
  public readonly webFunction: lambda.Function;
  public readonly functionUrl: lambda.FunctionUrl;
  public readonly webRuntimePolicy: iam.IManagedPolicy;

  constructor(scope: Construct, id: string, props: LambdaStackProps) {
    super(scope, id, props);

    const {
      environment,
      appVersion,
      webEcrRepositoryName,
      dynamoTable,
      nextAuthSecret,
      batchJobQueueArn,
      batchJobDefinitionArn,
      encryptionSecretArn,
      encryptionSecretName,
      vapidSecretArn,
      vapidPublicKey,
      vapidPrivateKey,
    } = props;

    // Auth URL configuration
    const authUrl = getServiceUrl('auth', environment as 'dev' | 'prod');
    const appUrl = getServiceUrl('niconico-mylist-assistant', environment as 'dev' | 'prod');

    // ECR リポジトリの参照
    const webRepository = ecr.Repository.fromRepositoryName(
      this,
      'WebRepository',
      webEcrRepositoryName
    );

    // マネージドポリシーの作成
    // Web Lambda 実行ロールに付与
    this.webRuntimePolicy = new WebRuntimePolicy(this, 'WebRuntimePolicy', {
      dynamoTable,
      envName: environment,
      batchJobQueueArn,
      batchJobDefinitionArn,
      encryptionSecretArn,
      vapidSecretArn,
    });

    // Web Lambda 用の実行ロール
    const webExecutionRole = new iam.Role(this, 'WebExecutionRole', {
      roleName: `nagiyu-niconico-mylist-assistant-web-execution-role-${environment}`,
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
        this.webRuntimePolicy,
      ],
    });

    // Web Lambda Function の作成
    this.webFunction = createEcrImageFunction(this, 'WebFunction', {
      functionName: `nagiyu-niconico-mylist-assistant-web-${environment}`,
      serviceName: 'niconico-mylist-assistant',
      deployEnvironment: environment as 'dev' | 'prod',
      repository: webRepository,
      role: webExecutionRole,
      // CloudFormation 管理外の同名ロググループが既にあり、LogGroup を作ると名前が衝突するため
      // 既存のものを引き継ぐ。この関数が既存だから付けているもので、新しい関数では付けない。
      adoptExistingLogGroup: true,
      memorySize: 1024,
      timeout: cdk.Duration.seconds(30),
      environment: {
        NODE_ENV: environment,
        // NAGIYU_ENV: 共通ライブラリ (`@nagiyu/nextjs`) が、NextAuth の Cookie のドメインと名前を
        // dev / prod で切り替えるために読む。NODE_ENV は Next.js のビルド時に 'production' へ
        // 静的置換されるため、デプロイ後の dev/prod 判定には使えない。未設定は prod 扱いになる。
        NAGIYU_ENV: environment,
        APP_VERSION: appVersion,
        DYNAMODB_TABLE_NAME: dynamoTable.tableName,
        AUTH_URL: authUrl,
        NEXT_PUBLIC_AUTH_URL: authUrl,
        APP_URL: appUrl,
        AUTH_SECRET: nextAuthSecret,
        BATCH_JOB_QUEUE: batchJobQueueArn,
        BATCH_JOB_DEFINITION: batchJobDefinitionArn,
        ENCRYPTION_SECRET_NAME: encryptionSecretName,
        AWS_REGION_FOR_SDK: this.region,
        VAPID_PUBLIC_KEY: vapidPublicKey,
        VAPID_PRIVATE_KEY: vapidPrivateKey,
      },
    });

    // Function URL の作成（Lambda Web Adapter 用）
    this.functionUrl = this.webFunction.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.AWS_IAM,
      cors: {
        allowedOrigins: ['*'],
        allowedMethods: [lambda.HttpMethod.ALL],
        allowedHeaders: ['*'],
        maxAge: cdk.Duration.seconds(86400),
      },
    });

    // CloudFront (OAC) の署名付きアクセスを許可する。配信は別スタックで後から作られるため、
    // アカウント内の全配信で許可する。
    grantCloudFrontInvoke(this.webFunction);

    // 共通部品が付けるタグ (Application / Service / Environment) に無いもの
    cdk.Tags.of(this.webFunction).add('Temp', 'Temp');

    // CloudFormation Outputs
    // Note: CloudFormation export を使わず柔軟に更新できるようにする
    // CDK handles cross-stack references automatically
    new cdk.CfnOutput(this, 'WebFunctionArn', {
      value: this.webFunction.functionArn,
      description: 'Web Lambda Function ARN',
    });

    new cdk.CfnOutput(this, 'FunctionUrl', {
      value: this.functionUrl.url,
      description: 'Web Lambda Function URL',
    });

    // Runtime Policy (IAM スタックで参照するため)
    new cdk.CfnOutput(this, 'WebRuntimePolicyArn', {
      value: this.webRuntimePolicy.managedPolicyArn,
      description: 'Web Runtime Managed Policy ARN',
    });
  }
}
