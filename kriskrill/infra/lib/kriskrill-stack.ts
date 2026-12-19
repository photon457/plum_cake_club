// The backend: an HTTP route that judges answers, a WebSocket relay for playing together, and one table for both.
import { App, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { CorsHttpMethod, HttpApi, HttpMethod, WebSocketApi, WebSocketStage, type CfnStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration, WebSocketLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { fileURLToPath } from 'node:url';
import { MODEL } from '../lambda/answer';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

class KrisKrillStack extends Stack {
  constructor(scope: App, id: string, props: StackProps) {
    super(scope, id, props);

    const table = new Table(this, 'Table', {
      partitionKey: { name: 'pk', type: AttributeType.STRING },
      sortKey: { name: 'sk', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const lambda = (name: string) => new NodejsFunction(this, name, {
      entry: path(`../lambda/${name}.ts`),
      projectRoot: path('..'),
      depsLockFilePath: path('../package-lock.json'),
      runtime: Runtime.NODEJS_22_X,
      memorySize: 1024, // more memory also means more CPU, so faster starts
      timeout: Duration.seconds(10),
      environment: { TABLE: table.tableName },
      bundling: { externalModules: [] },
    });
    const [answer, relay] = [lambda('answer'), lambda('relay')];
    table.grantReadWriteData(answer);
    table.grantReadWriteData(relay);
    const model = MODEL.replace(/^global\./, '');
    answer.addToRolePolicy(new PolicyStatement({
      actions: ['bedrock:InvokeModel'],
      resources: [
        `arn:aws:bedrock:${this.region}:${this.account}:inference-profile/${MODEL}`,
        `arn:aws:bedrock:${this.region}::foundation-model/${model}`,
        `arn:aws:bedrock:::foundation-model/${model}`,
      ],
    }));

    // The browser allows any origin because no cookies or keys are involved.
    const api = new HttpApi(this, 'Api', {
      corsPreflight: { allowOrigins: ['*'], allowMethods: [CorsHttpMethod.POST], allowHeaders: ['content-type'] },
    });
    // Caps the bill if someone hammers the public URL.
    (api.defaultStage!.node.defaultChild as CfnStage).defaultRouteSettings = { throttlingRateLimit: 10, throttlingBurstLimit: 20 };
    api.addRoutes({ path: '/answer', methods: [HttpMethod.POST], integration: new HttpLambdaIntegration('AnswerRoute', answer) });

    const integration = (id: string) => ({ integration: new WebSocketLambdaIntegration(id, relay) });
    const sockets = new WebSocketApi(this, 'Sockets', {
      connectRouteOptions: integration('Connect'),
      disconnectRouteOptions: integration('Disconnect'),
      defaultRouteOptions: integration('Message'),
    });
    sockets.grantManageConnections(relay);
    const stage = new WebSocketStage(this, 'Live', { webSocketApi: sockets, stageName: 'live', autoDeploy: true, throttle: { rateLimit: 50, burstLimit: 100 } });

    new CfnOutput(this, 'WsUrl', { value: stage.url });
    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
  }
}

new KrisKrillStack(new App(), 'KrisKrill', { env: { region: 'ap-southeast-2' } });
