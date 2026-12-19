// The backend: an HTTP route that judges answers, a WebSocket relay for playing together, and one table for both.
import { App, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { CorsHttpMethod, HttpApi, HttpMethod, WebSocketApi, WebSocketStage, type CfnStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration, WebSocketLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { fileURLToPath } from 'node:url';

/** A SecureString that Resolution Roulette uses too. See README.md for how to set it. */
const KEY = '/family-games/openrouter-key';
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

class ChrillionStack extends Stack {
  constructor(scope: App, id: string, props: StackProps) {
    super(scope, id, props);

    const table = new Table(this, 'Table', {
      partitionKey: { name: 'pk', type: AttributeType.STRING },
      sortKey: { name: 'sk', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const lambda = (name: string, environment: Record<string, string> = {}) => new NodejsFunction(this, name, {
      entry: path(`../lambda/${name}.ts`),
      projectRoot: path('..'),
      depsLockFilePath: path('../package-lock.json'),
      runtime: Runtime.NODEJS_22_X,
      memorySize: 1024, // more memory also means more CPU, so faster starts
      timeout: Duration.seconds(10),
      environment: { TABLE: table.tableName, ...environment },
      bundling: { externalModules: [] },
    });
    const [answer, relay] = [lambda('answer', { KEY_PARAMETER: KEY }), lambda('relay')];
    table.grantReadWriteData(answer);
    table.grantReadWriteData(relay);
    answer.addToRolePolicy(new PolicyStatement({ actions: ['ssm:GetParameter'], resources: [`arn:aws:ssm:${this.region}:${this.account}:parameter${KEY}`] }));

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
    const stage = new WebSocketStage(this, 'Live', { webSocketApi: sockets, stageName: 'live', autoDeploy: true, throttle: { rateLimit: 100, burstLimit: 200 } });

    new CfnOutput(this, 'WsUrl', { value: stage.url });
    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
  }
}

// Deployed under the game's first name. Changing it would make a second backend at new addresses, so it stays.
new ChrillionStack(new App(), 'KrisKrill', { env: { region: 'ap-southeast-2' } });
