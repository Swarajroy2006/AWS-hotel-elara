import { environment } from './environment.js';

/**
 * Placeholder AWS SDK v3 configuration.
 * Do not hardcode credentials; use IAM roles in production.
 * AWS service clients (S3, Lex V2, SNS, CloudWatch, Cognito) will be configured here later.
 */
export const awsConfig = {
  region: environment.aws.region,
};

export default awsConfig;
