// The backend: one WebSocket, one Lambda that runs the game, a table for rooms and a table for tins that must still be here in a year.
import { App, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { WebSocketApi, WebSocketStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { WebSocketLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { AttributeType, BillingMode, Table, type TableProps } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import { fileURLToPath } from 'node:url';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

class RouletteStack extends Stack {
  constructor(scope: App, id: string, props: StackProps) {
    super(scope, id, props);

    const tables = (id: string, options: Partial<TableProps>) => new Table(this, id, {
      partitionKey: { name: 'pk', type: AttributeType.STRING }, billingMode: BillingMode.PAY_PER_REQUEST, ...options,
    });
    const games = tables('RouletteRooms', { timeToLiveAttribute: 'ttl', removalPolicy: RemovalPolicy.DESTROY });
    const capsules = tables('Capsules', { removalPolicy: RemovalPolicy.RETAIN, deletionProtection: true, pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true } });
    const KEY = '/family-games/openrouter-key';
    const roulette = new NodejsFunction(this, 'roulette', {
      entry: path('../lambda/roulette.ts'),
      projectRoot: path('..'),
      depsLockFilePath: path('../package-lock.json'),
      runtime: Runtime.NODEJS_22_X,
      memorySize: 1024, // more memory also means more CPU, so faster starts
      timeout: Duration.seconds(20),
      environment: { ROOMS: games.tableName, CAPSULES: capsules.tableName, KEY_PARAMETER: KEY },
      bundling: { format: OutputFormat.CJS, externalModules: [] },
    });
    games.grantReadWriteData(roulette);
    capsules.grantReadWriteData(roulette);
    roulette.addToRolePolicy(new PolicyStatement({ actions: ['ssm:GetParameter'], resources: [`arn:aws:ssm:${this.region}:${this.account}:parameter${KEY}`] }));

    const play = (id: string) => ({ integration: new WebSocketLambdaIntegration(id, roulette) });
    const sockets = new WebSocketApi(this, 'RouletteSockets', {
      connectRouteOptions: play('RouletteConnect'), disconnectRouteOptions: play('RouletteDisconnect'), defaultRouteOptions: play('RouletteMessage'),
    });
    sockets.grantManageConnections(roulette);
    const stage = new WebSocketStage(this, 'RouletteLive', { webSocketApi: sockets, stageName: 'live', autoDeploy: true, throttle: { rateLimit: 50, burstLimit: 100 } });

    new CfnOutput(this, 'RouletteWsUrl', { value: stage.url });
  }
}

new RouletteStack(new App(), 'Roulette', { env: { region: 'ap-southeast-2' } });
