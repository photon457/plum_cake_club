// The backend: an HTTP API for the AI calls, a WebSocket relay for playing together, and a private bucket. See ARCHITECTURE.md §4.
import { App, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { CorsHttpMethod, HttpApi, HttpMethod, WebSocketApi, WebSocketStage, type CfnStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration, WebSocketLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { AttributeType, BillingMode, Table, type TableProps } from 'aws-cdk-lib/aws-dynamodb';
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
    const apiStage = api.defaultStage!.node.defaultChild as CfnStage;
    apiStage.defaultRouteSettings = { throttlingRateLimit: 5, throttlingBurstLimit: 10 };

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

    const lambda = (name: string, environment: Record<string, string>) => new NodejsFunction(this, name, {
      entry: path(`../lambda/${name}.ts`),
      projectRoot: path('..'),
      depsLockFilePath: path('../package-lock.json'),
      runtime: Runtime.NODEJS_22_X,
      memorySize: 1024, // more memory also means more CPU, so faster starts
      timeout: Duration.seconds(20),
      environment,
      bundling: { format: OutputFormat.CJS, externalModules: [] },
    });
    const route = (name: string, route: string, environment: Record<string, string> = {}) => {
      const fn = lambda(name, environment);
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

    // Playing together: who is in which room, and the relay between them.
    const rooms = new Table(this, 'Rooms', {
      partitionKey: { name: 'pk', type: AttributeType.STRING },
      sortKey: { name: 'sk', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const relay = lambda('relay', { TABLE: rooms.tableName });
    rooms.grantReadWriteData(relay);
    const integration = (id: string) => ({ integration: new WebSocketLambdaIntegration(id, relay) });
    const sockets = new WebSocketApi(this, 'Sockets', {
      connectRouteOptions: integration('Connect'),
      disconnectRouteOptions: integration('Disconnect'),
      defaultRouteOptions: integration('Message'),
    });
    sockets.grantManageConnections(relay);
    // A full room sends about 40 messages a second.
    const stage = new WebSocketStage(this, 'Live', { webSocketApi: sockets, stageName: 'live', autoDeploy: true, throttle: { rateLimit: 200, burstLimit: 200 } });

    // Resolution Roulette: its own rooms, its own socket, and tins that must outlive their rooms.
    const tables = (id: string, options: Partial<TableProps>) => new Table(this, id, {
      partitionKey: { name: 'pk', type: AttributeType.STRING }, billingMode: BillingMode.PAY_PER_REQUEST, ...options,
    });
    const games = tables('RouletteRooms', { timeToLiveAttribute: 'ttl', removalPolicy: RemovalPolicy.DESTROY });
    const capsules = tables('Capsules', { removalPolicy: RemovalPolicy.RETAIN, deletionProtection: true, pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true } });
    const KEY = '/family-games/openrouter-key';
    const roulette = lambda('roulette', { ROOMS: games.tableName, CAPSULES: capsules.tableName, KEY_PARAMETER: KEY });
    games.grantReadWriteData(roulette);
    capsules.grantReadWriteData(roulette);
    roulette.addToRolePolicy(new PolicyStatement({ actions: ['ssm:GetParameter'], resources: [`arn:aws:ssm:${this.region}:${this.account}:parameter${KEY}`] }));
    const play = (id: string) => ({ integration: new WebSocketLambdaIntegration(id, roulette) });
    const rouletteSockets = new WebSocketApi(this, 'RouletteSockets', {
      connectRouteOptions: play('RouletteConnect'), disconnectRouteOptions: play('RouletteDisconnect'), defaultRouteOptions: play('RouletteMessage'),
    });
    rouletteSockets.grantManageConnections(roulette);
    const rouletteStage = new WebSocketStage(this, 'RouletteLive', { webSocketApi: rouletteSockets, stageName: 'live', autoDeploy: true, throttle: { rateLimit: 50, burstLimit: 100 } });

    // Christmas Friend: groups that last for weeks, on the HTTP API the page already knows.
    const groups = tables('FriendGroups', { timeToLiveAttribute: 'ttl', removalPolicy: RemovalPolicy.RETAIN, pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true } });
    const friend = lambda('friend', { GROUPS: groups.tableName });
    groups.grantReadWriteData(friend);
    const friendRoutes = api.addRoutes({ path: '/friend', methods: [HttpMethod.POST], integration: new HttpLambdaIntegration('friendRoute', friend) });
    // Open pages look for news every few seconds, so this route may be busier than the ones that call an AI.
    apiStage.routeSettings = { 'POST /friend': { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 } };
    for (const r of friendRoutes) apiStage.node.addDependency(r);

    new CfnOutput(this, 'RouletteWsUrl', { value: rouletteStage.url });
    new CfnOutput(this, 'WsUrl', { value: stage.url });
    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
  }
}

new AppachanStack(new App(), 'Appachan', { env: { region: 'ap-southeast-2' } });
