import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { CloudFrontStackBase, CloudFrontStackBaseProps } from '@nagiyu/infra-common';
import { service } from './service';

export interface CloudFrontStackProps extends cdk.StackProps {
  environment: string;
  functionUrl: string;
}

/**
 * サービスの web を Lambda の Function URL から配信する CloudFront スタック
 */
export class CloudFrontStack extends CloudFrontStackBase {
  constructor(scope: Construct, id: string, props: CloudFrontStackProps) {
    const { environment, functionUrl, ...stackProps } = props;

    const baseProps: CloudFrontStackBaseProps = {
      ...stackProps,
      serviceName: service.serviceName,
      environment: environment as 'dev' | 'prod',
      functionUrl,
      cloudfrontConfig: {
        enableSecurityHeaders: true,
        // 検索エンジンにインデックスさせない (Portal 以外は常に noindex)
        noindex: true,
      },
    };

    super(scope, id, baseProps);
  }
}
