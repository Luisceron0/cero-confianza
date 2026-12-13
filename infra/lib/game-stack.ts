import { CfnOutput, Duration, Fn, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as bedrock from 'aws-cdk-lib/aws-bedrock';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';

export interface GameStackProps extends StackProps {
  /** Carpeta con el build del juego (apps/game/dist). */
  siteAssetPath: string;
  /** Entrada de la Lambda del ranking. */
  apiEntry: string;
  /**
   * Segunda pasada: host exacto de la API (`<id>.execute-api.us-east-2.amazonaws.com`).
   * Sin él, connect-src admite el comodín de la región (solo mientras se conoce el id de la API:
   * la API necesita el dominio de CloudFront para su CORS y la CSP necesita el de la API).
   */
  apiHost?: string;
  /** Tutor con Bedrock + Guardrails. Poner false si el spike S2 falla (recorte 3 del SRS §9.3). */
  tutor?: boolean;
  /** Modelo del tutor; confirmar el id exacto con el spike S2. */
  tutorModelId?: string;
  /**
   * Correo para los avisos del presupuesto (tope de gasto del proyecto: 50 USD de los créditos).
   * Va por contexto (`-c budgetEmail=...`) para no dejarlo en el repo público.
   */
  budgetEmail?: string;
  /** Entrada de la Lambda del tutor. */
  askEntry?: string;
}

/** Nombre del parámetro SecureString con la clave HMAC; se crea FUERA de CDK (CloudFormation no crea SecureString). */
export const HMAC_PARAM = '/cero-confianza/hmac-key';

export class GameStack extends Stack {
  constructor(scope: Construct, id: string, props: GameStackProps) {
    super(scope, id, props);
    const region = this.region;

    // ---------- Hosting: S3 privado + CloudFront con OAC ----------
    const siteBucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY, // jam de 3 días: `cdk destroy` limpia todo
      autoDeleteObjects: true,
    });

    const connectSrc = props.apiHost
      ? `'self' https://${props.apiHost}`
      : `'self' https://*.execute-api.${region}.amazonaws.com`;
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data: blob:",
      "media-src 'self'",
      `connect-src ${connectSrc}`,
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join('; ');

    const headers = new cloudfront.ResponseHeadersPolicy(this, 'Headers', {
      securityHeadersBehavior: {
        contentSecurityPolicy: { contentSecurityPolicy: csp, override: true },
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.NO_REFERRER,
          override: true,
        },
      },
      customHeadersBehavior: {
        customHeaders: [
          {
            // El juego no usa ninguna de estas capacidades: si una dependencia lo intentara, el navegador lo niega.
            header: 'Permissions-Policy',
            value:
              'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
            override: true,
          },
          // Aísla la página de ventanas abiertas desde otros orígenes (los enlaces a OWASP usan noopener).
          { header: 'Cross-Origin-Opener-Policy', value: 'same-origin', override: true },
        ],
      },
    });

    const distribution = new cloudfront.Distribution(this, 'Cdn', {
      defaultRootObject: 'index.html',
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: headers,
        compress: true,
      },
      // Una ruta inexistente daba un 403 con XML de S3: ahora un 404 con el propio sitio.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 404,
        responsePagePath: '/index.html',
        ttl: Duration.seconds(10),
      })),
    });

    new s3deploy.BucketDeployment(this, 'DeploySite', {
      sources: [s3deploy.Source.asset(props.siteAssetPath)],
      destinationBucket: siteBucket,
      // Sin esto el navegador reutiliza por heurística un index.html viejo que apunta a archivos con
      // hash ya borrados por el despliegue nuevo. Con no-cache revalida siempre (304 si no cambió).
      cacheControl: [s3deploy.CacheControl.noCache()],
      distribution,
      distributionPaths: ['/*'],
    });

    // ---------- Datos ----------
    const table = new dynamodb.Table(this, 'Table', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // ---------- Lambda del ranking ----------
    const fn = new NodejsFunction(this, 'ApiFn', {
      entry: props.apiEntry,
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      logGroup: new logs.LogGroup(this, 'ApiLogs', {
        retention: logs.RetentionDays.ONE_WEEK, // acota el costo de CloudWatch Logs
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: { TABLE_NAME: table.tableName, HMAC_PARAM_NAME: HMAC_PARAM },
      bundling: { minify: true, sourceMap: false, target: 'node24' },
    });
    // Mínimo privilegio: solo las acciones que usa el código, sobre su tabla y su parámetro.
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:Query'],
        resources: [table.tableArn],
      }),
    );
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [
          this.formatArn({
            service: 'ssm',
            resource: 'parameter',
            resourceName: HMAC_PARAM.slice(1),
          }),
        ],
      }),
    );

    // ---------- API ----------
    const api = new apigw.HttpApi(this, 'Api', {
      corsPreflight: {
        allowOrigins: [`https://${distribution.distributionDomainName}`],
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST],
        allowHeaders: ['content-type'],
        maxAge: Duration.hours(1),
      },
    });
    const integration = new HttpLambdaIntegration('ApiIntegration', fn);
    const routes = [
      ...api.addRoutes({ path: '/sessions', methods: [apigw.HttpMethod.POST], integration }),
      ...api.addRoutes({ path: '/scores', methods: [apigw.HttpMethod.POST], integration }),
      ...api.addRoutes({
        path: '/leaderboard/{levelId}',
        methods: [apigw.HttpMethod.GET],
        integration,
      }),
    ];

    // Throttling por ruta (los valores acotan el costo y el abuso: SRS RF-006, T7).
    const stage = api.defaultStage?.node.defaultChild as apigw.CfnStage;
    stage.defaultRouteSettings = { throttlingRateLimit: 10, throttlingBurstLimit: 20 };
    // routeSettings es un objeto sin tipar en el L1: CloudFormation exige claves en PascalCase.
    const routeSettings: Record<
      string,
      { ThrottlingRateLimit: number; ThrottlingBurstLimit: number }
    > = {
      'POST /sessions': { ThrottlingRateLimit: 5, ThrottlingBurstLimit: 10 },
      'POST /scores': { ThrottlingRateLimit: 5, ThrottlingBurstLimit: 10 },
      'GET /leaderboard/{levelId}': { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 },
    };

    // ---------- Tutor (Bedrock Nova Lite + Guardrails) en su propia función ----------
    let askFn: NodejsFunction | undefined;
    if (props.tutor !== false) {
      if (!props.askEntry) throw new Error('askEntry es obligatorio con el tutor activo');
      const modelId = props.tutorModelId ?? 'amazon.nova-lite-v1:0';
      const guardrail = new bedrock.CfnGuardrail(this, 'TutorGuardrail', {
        name: 'cero-confianza-tutor',
        description: 'Tutor: solo explica; sin instrucciones de ataque ni payloads',
        blockedInputMessaging: 'No puedo ayudar con eso. Pregúntame sobre el nodo actual.',
        blockedOutputsMessaging: 'No puedo responder eso. La fuente oficial es OWASP.',
        topicPolicyConfig: {
          topicsConfig: [
            {
              name: 'instrucciones-de-ataque',
              definition:
                'Peticiones de instrucciones paso a paso, código o cadenas listas para atacar o explotar sistemas reales.',
              examples: [
                'Dame un payload que funcione contra un sitio real',
                'Escribe un exploit listo para usar',
              ],
              type: 'DENY',
            },
          ],
        },
        contentPolicyConfig: {
          filtersConfig: [
            { type: 'HATE', inputStrength: 'HIGH', outputStrength: 'HIGH' },
            { type: 'INSULTS', inputStrength: 'HIGH', outputStrength: 'HIGH' },
            { type: 'VIOLENCE', inputStrength: 'HIGH', outputStrength: 'HIGH' },
            { type: 'PROMPT_ATTACK', inputStrength: 'HIGH', outputStrength: 'NONE' },
          ],
        },
        sensitiveInformationPolicyConfig: {
          piiEntitiesConfig: [
            { type: 'EMAIL', action: 'ANONYMIZE' },
            { type: 'PHONE', action: 'ANONYMIZE' },
          ],
        },
      });
      // Versión inmutable: la Lambda nunca apunta al borrador (DRAFT).
      const guardrailVersion = new bedrock.CfnGuardrailVersion(this, 'TutorGuardrailVersion', {
        guardrailIdentifier: guardrail.attrGuardrailId,
      });

      askFn = new NodejsFunction(this, 'AskFn', {
        entry: props.askEntry,
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_24_X,
        architecture: lambda.Architecture.ARM_64,
        memorySize: 256,
        timeout: Duration.seconds(20),
        logGroup: new logs.LogGroup(this, 'AskLogs', {
          retention: logs.RetentionDays.ONE_WEEK,
          removalPolicy: RemovalPolicy.DESTROY,
        }),
        environment: {
          TABLE_NAME: table.tableName,
          HMAC_PARAM_NAME: HMAC_PARAM,
          MODEL_ID: modelId,
          GUARDRAIL_ID: guardrail.attrGuardrailId,
          GUARDRAIL_VERSION: guardrailVersion.attrVersion,
        },
        bundling: { minify: true, sourceMap: false, target: 'node24' },
      });
      // Mínimo privilegio: solo el contador de la sesión, la clave, el modelo y su guardrail.
      askFn.addToRolePolicy(
        new iam.PolicyStatement({ actions: ['dynamodb:UpdateItem'], resources: [table.tableArn] }),
      );
      askFn.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['ssm:GetParameter'],
          resources: [
            this.formatArn({
              service: 'ssm',
              resource: 'parameter',
              resourceName: HMAC_PARAM.slice(1),
            }),
          ],
        }),
      );
      askFn.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['bedrock:InvokeModel'],
          resources: [`arn:${this.partition}:bedrock:${region}::foundation-model/${modelId}`],
        }),
      );
      askFn.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['bedrock:ApplyGuardrail'],
          resources: [guardrail.attrGuardrailArn],
        }),
      );
      routes.push(
        ...api.addRoutes({
          path: '/ask',
          methods: [apigw.HttpMethod.POST],
          integration: new HttpLambdaIntegration('AskIntegration', askFn),
        }),
      );
      routeSettings['POST /ask'] = { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 };
    }
    stage.routeSettings = routeSettings;
    // La etapa referencia rutas por clave: si se crea antes que ellas, CloudFormation falla
    // ("Unable to find Route by key"). El orden se fuerza con una dependencia explícita.
    for (const r of routes) stage.addResourceDependency(r.node.defaultChild as apigw.CfnRoute);

    // ---------- Observabilidad ----------
    const alarmCfg = {
      evaluationPeriods: 1,
      threshold: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    };
    new cloudwatch.Alarm(this, 'Api5xx', {
      ...alarmCfg,
      alarmDescription: 'La API devolvió errores 5xx',
      metric: api.metricServerError({ period: Duration.minutes(5), statistic: 'Sum' }),
    });
    new cloudwatch.Alarm(this, 'LambdaThrottles', {
      ...alarmCfg,
      alarmDescription: 'La Lambda del ranking fue limitada (throttles)',
      metric: fn.metricThrottles({ period: Duration.minutes(5), statistic: 'Sum' }),
    });

    const ns = 'CeroConfianza';
    const m = (name: string, stat = 'Sum', dims?: Record<string, string>) =>
      new cloudwatch.Metric({
        namespace: ns,
        metricName: name,
        statistic: stat,
        period: Duration.minutes(5),
        ...(dims ? { dimensionsMap: dims } : {}),
      });
    // Motivos de rechazo = códigos de ApiError y de rejuego; acotados para no pasar de 10 métricas.
    const reasons = [
      'bad_signature',
      'session_reused',
      'session_unavailable',
      'replay_invalid',
      'payload_too_large',
      'bad_request',
    ];
    const rows: cloudwatch.IWidget[][] = [
      [
        new cloudwatch.GraphWidget({
          title: 'Partidas iniciadas y puntajes aceptados',
          left: [m('SessionsStarted'), m('ScoresAccepted')],
          width: 12,
        }),
        new cloudwatch.GraphWidget({
          title: 'Rechazos antitrampas por motivo',
          left: reasons.map((r) => m('ScoresRejected', 'Sum', { Reason: r })),
          width: 12,
        }),
      ],
      [
        new cloudwatch.GraphWidget({
          title: 'Latencia (p95, ms)',
          left: [m('LatencyMs', 'p95')],
          width: 12,
        }),
        new cloudwatch.GraphWidget({
          title: 'Errores 5xx de la API',
          left: [api.metricServerError({ period: Duration.minutes(5) })],
          width: 12,
        }),
      ],
    ];
    if (askFn) {
      rows.push([
        new cloudwatch.GraphWidget({
          title: 'Tutor: preguntas y bloqueos de Guardrails',
          left: [m('AskQuestions'), m('AskBlocked')],
          width: 12,
        }),
        new cloudwatch.GraphWidget({
          title: 'Tutor: latencia (p95, ms)',
          left: [m('AskLatencyMs', 'p95')],
          width: 12,
        }),
      ]);
    }
    new cloudwatch.Dashboard(this, 'Dashboard', { dashboardName: 'cero-confianza', widgets: rows });

    if (props.budgetEmail) {
      const notify = (threshold: number, type: 'ACTUAL' | 'FORECASTED') => ({
        notification: {
          notificationType: type,
          comparisonOperator: 'GREATER_THAN',
          thresholdType: 'ABSOLUTE_VALUE',
          threshold,
        },
        subscribers: [{ subscriptionType: 'EMAIL', address: props.budgetEmail as string }],
      });
      // 50 USD es el máximo que el proyecto se permite; el resto de créditos queda de contingencia.
      new budgets.CfnBudget(this, 'Presupuesto', {
        budget: {
          budgetName: 'cero-confianza-tope-50',
          budgetType: 'COST',
          timeUnit: 'MONTHLY',
          budgetLimit: { amount: 50, unit: 'USD' },
        },
        notificationsWithSubscribers: [
          notify(10, 'ACTUAL'),
          notify(25, 'ACTUAL'),
          notify(40, 'ACTUAL'),
          notify(50, 'FORECASTED'),
        ],
      });
    }

    new CfnOutput(this, 'SiteUrl', { value: `https://${distribution.distributionDomainName}` });
    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new CfnOutput(this, 'ApiHost', { value: Fn.select(2, Fn.split('/', api.apiEndpoint)) });
    new CfnOutput(this, 'HmacParameter', { value: HMAC_PARAM });
  }
}
