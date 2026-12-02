#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { EcrStack } from '../lib/ecr-stack';
import { LambdaStack } from '../lib/lambda-stack';
import { CloudFrontStack } from '../lib/cloudfront-stack';
import { GitHubActionsStack } from '../lib/github-actions-stack';
import { service } from '../lib/service';

const app = new cdk.App();

// 環境パラメータを取得
const env = app.node.tryGetContext('env') || 'dev';

// 環境変数からバージョンを取得（デフォルト: '1.0.0'）
const appVersion = process.env.APP_VERSION || '1.0.0';

// 許可された環境値のチェック
const allowedEnvironments = ['dev', 'prod'];
if (!allowedEnvironments.includes(env)) {
  throw new Error(`Invalid environment: ${env}. Allowed values: ${allowedEnvironments.join(', ')}`);
}

const stackEnv = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
};

const { serviceName, stackPrefix, repository } = service;
const envSuffix = env.charAt(0).toUpperCase() + env.slice(1);

// ECR スタックを作成
const ecrStack = new EcrStack(app, `${stackPrefix}Ecr${envSuffix}`, {
  environment: env,
  env: stackEnv,
  description: `${serviceName} ECR Repository - ${env} environment`,
});

// Lambda スタックを作成
const lambdaStack = new LambdaStack(app, `${stackPrefix}Lambda${envSuffix}`, {
  environment: env,
  appVersion: appVersion,
  env: stackEnv,
  description: `${serviceName} Lambda - ${env} environment`,
});

// Lambda は ECR に依存
lambdaStack.addDependency(ecrStack);

// CloudFront スタックを作成
if (!lambdaStack.functionUrl) {
  throw new Error('Lambda function URL is not available');
}

const cloudFrontStack = new CloudFrontStack(app, `${stackPrefix}CloudFront${envSuffix}`, {
  environment: env,
  functionUrl: lambdaStack.functionUrl.url,
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: 'us-east-1', // CloudFront は us-east-1 必須
  },
  crossRegionReferences: true,
  description: `${serviceName} CloudFront - ${env} environment`,
});

// CloudFront は Lambda に依存
cloudFrontStack.addDependency(lambdaStack);

// このリポジトリの GitHub Actions 用のロール。ほかのスタックとは独立していて、最初の 1 回は画面から作る
new GitHubActionsStack(app, `${stackPrefix}GitHubActions${envSuffix}`, {
  environment: env as 'dev' | 'prod',
  env: stackEnv,
  description: `${serviceName} GitHub Actions Roles Stack - ${env} (IAM roles for ${repository})`,
});

app.synth();
