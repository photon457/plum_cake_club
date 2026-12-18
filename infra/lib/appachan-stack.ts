// The backend: one HTTP API, two Lambdas and a private bucket. See ARCHITECTURE.md §4.
import { App, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { CorsHttpMethod, HttpApi, HttpMethod, type CfnStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import { BlockPublicAccess, Bucket } from 'aws-cdk-lib/aws-s3';
import { fileURLToPath } from 'node:url';
import { MODEL } from '../lambda/common';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

class AppachanStack extends Stack {
  constructor(scope: App, id: string, props: StackProps) {
    super(scope, id, props);

    const media = new Bucket(this, 'Media', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      lifecycleRules: [{ expiration: Duration.days(7) }],
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // The browser allows any origin because no cookies or keys are involved.
    const api = new HttpApi(this, 'Api', {
      corsPreflight: { allowOrigins: ['*'], allowMethods: [CorsHttpMethod.POST], allowHeaders: ['content-type'] },
    });
    // Caps the bill if someone hammers the public URL.
    (api.defaultStage!.node.defaultChild as CfnStage).defaultRouteSettings = { throttlingRateLimit: 5, throttlingBurstLimit: 10 };

    const model = MODEL.replace(/^global\./, '');
    const askClaude = new PolicyStatement({
      actions: ['bedrock:InvokeModel'],
      resources: [
        `arn:aws:bedrock:${this.region}:${this.account}:inference-profile/${MODEL}`,
        `arn:aws:bedrock:${this.region}::foundation-model/${model}`,
        `arn:aws:bedrock:::foundation-model/${model}`,
      ],
    });
    const speak = new PolicyStatement({ actions: ['polly:SynthesizeSpeech'], resources: ['*'] });

    const route = (name: string, route: string, environment: Record<string, string> = {}) => {
      const fn = new NodejsFunction(this, name, {
        entry: path(`../lambda/${name}.ts`),
        projectRoot: path('..'),
        depsLockFilePath: path('../package-lock.json'),
        runtime: Runtime.NODEJS_22_X,
        memorySize: 1024, // more memory also means more CPU, so faster starts
        timeout: Duration.seconds(20),
        environment,
        bundling: { format: OutputFormat.CJS, externalModules: [] },
      });
      fn.addToRolePolicy(askClaude);
      fn.addToRolePolicy(speak);
      api.addRoutes({ path: route, methods: [HttpMethod.POST], integration: new HttpLambdaIntegration(`${name}Route`, fn) });
      return fn;
    };

    route('excuseJudge', '/excuse').addToRolePolicy(
      new PolicyStatement({ actions: ['transcribe:StartStreamTranscription'], resources: ['*'] }),
    );
    const gameEnd = route('gameEnd', '/game-end', { MEDIA_BUCKET: media.bucketName });
    media.grantPut(gameEnd);
    media.grantRead(gameEnd); // the presigned link is signed with this role

    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
  }
}

new AppachanStack(new App(), 'Appachan', { env: { region: 'ap-south-1' } });
