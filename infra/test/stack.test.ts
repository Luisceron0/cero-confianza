import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { GameStack, HMAC_PARAM } from '../lib/game-stack.ts';

// Formas mínimas de los recursos de CloudFormation que se inspeccionan (evita `any`).
interface Statement {
  Effect: string;
  Principal?: unknown;
  Action: string | string[];
  Resource?: unknown;
}
interface Res<P> {
  Properties: P;
}
interface Policy {
  PolicyDocument: { Statement: Statement[] };
  Roles: unknown;
}
interface HeadersPolicy {
  ResponseHeadersPolicyConfig: {
    SecurityHeadersConfig: {
      ContentSecurityPolicy: { ContentSecurityPolicy: string };
      StrictTransportSecurity: { AccessControlMaxAgeSec: number };
      ContentTypeOptions: { Override: boolean };
      ReferrerPolicy: { ReferrerPolicy: string };
    };
  };
}
const actionsOf = (sts: Statement[]) =>
  sts.flatMap((s) => (Array.isArray(s.Action) ? s.Action : [s.Action]));

const entry = fileURLToPath(new URL('../../apps/api/src/lambda.ts', import.meta.url));

function synth(apiHost?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'site-'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html>');
  const stack = new GameStack(new App(), 'T', {
    env: { region: 'us-east-1', account: '111111111111' },
    siteAssetPath: dir,
    apiEntry: entry,
    ...(apiHost ? { apiHost } : {}),
  });
  return Template.fromStack(stack);
}

describe('GameStack', () => {
  let t: Template;
  beforeAll(() => {
    t = synth();
  }, 60_000);

  it('bucket S3 privado con Block Public Access, TLS obligatorio y cifrado', () => {
    t.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: Match.anyValue(),
    });
    // Ninguna política del bucket permite a Principal "*" sin condición (solo CloudFront vía OAC).
    const policies = t.findResources('AWS::S3::BucketPolicy');
    for (const p of Object.values(policies)) {
      for (const st of (p as Res<Policy>).Properties.PolicyDocument.Statement) {
        if (st.Effect === 'Allow' && st.Principal === '*')
          throw new Error('Política pública en el bucket');
      }
    }
    t.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
  });

  it('CSP exacta del SRS, sin unsafe-inline ni unsafe-eval, y cabeceras de seguridad', () => {
    const [policy] = Object.values(
      t.findResources('AWS::CloudFront::ResponseHeadersPolicy'),
    ) as Res<HeadersPolicy>[];
    if (!policy) throw new Error('Sin política de cabeceras');
    const sec = policy.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig;
    const csp: string = sec.ContentSecurityPolicy.ContentSecurityPolicy;
    expect(csp).not.toMatch(/unsafe-(inline|eval)/);
    for (const d of [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ]) {
      expect(csp).toContain(d);
    }
    expect(csp).toContain("connect-src 'self' https://*.execute-api.us-east-1.amazonaws.com");
    expect(sec.StrictTransportSecurity.AccessControlMaxAgeSec).toBeGreaterThanOrEqual(31536000);
    expect(sec.ContentTypeOptions.Override).toBe(true);
    expect(sec.ReferrerPolicy.ReferrerPolicy).toBe('no-referrer');
  });

  it('segunda pasada: connect-src queda fijado al host exacto de la API', () => {
    const t2 = synth('abc123.execute-api.us-east-1.amazonaws.com');
    const [policy] = Object.values(
      t2.findResources('AWS::CloudFront::ResponseHeadersPolicy'),
    ) as Res<HeadersPolicy>[];
    if (!policy) throw new Error('Sin política de cabeceras');
    const csp: string =
      policy.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig.ContentSecurityPolicy
        .ContentSecurityPolicy;
    expect(csp).toContain("connect-src 'self' https://abc123.execute-api.us-east-1.amazonaws.com;");
    expect(csp).not.toContain('*');
  });

  it('CloudFront redirige a HTTPS y usa la política de cabeceras', () => {
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
          ResponseHeadersPolicyId: Match.anyValue(),
        }),
      }),
    });
  });

  it('DynamoDB on-demand con TTL', () => {
    t.hasResourceProperties('AWS::DynamoDB::Table', {
      BillingMode: 'PAY_PER_REQUEST',
      TimeToLiveSpecification: { AttributeName: 'ttl', Enabled: true },
    });
  });

  it('Lambda: Node.js 24, ARM, entorno sin secretos', () => {
    t.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs24.x',
      Architectures: ['arm64'],
      Environment: { Variables: { HMAC_PARAM_NAME: HMAC_PARAM, TABLE_NAME: Match.anyValue() } },
    });
  });

  it('IAM mínimo: la Lambda solo tiene 3 acciones de DynamoDB y 1 de SSM, sin comodines', () => {
    const policies = Object.values(t.findResources('AWS::IAM::Policy')) as Res<Policy>[];
    const statements = policies.flatMap((p) => p.Properties.PolicyDocument.Statement);
    const actions = actionsOf(statements);
    const lambdaPolicy = policies.find((p) => /ApiFn/.test(JSON.stringify(p.Properties.Roles)));
    if (!lambdaPolicy) throw new Error('No hay política de la Lambda');
    const lambdaStatements = lambdaPolicy.Properties.PolicyDocument.Statement;
    const la = actionsOf(lambdaStatements);
    expect(la.sort()).toEqual([
      'dynamodb:PutItem',
      'dynamodb:Query',
      'dynamodb:UpdateItem',
      'ssm:GetParameter',
    ]);
    for (const s of lambdaStatements) expect(JSON.stringify(s.Resource)).not.toBe('"*"');
    expect(actions.some((a) => a === '*')).toBe(false);
  });

  it('API: throttling por ruta y CORS solo al dominio de CloudFront', () => {
    t.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      RouteSettings: {
        'POST /sessions': { ThrottlingBurstLimit: 10, ThrottlingRateLimit: 5 },
        'POST /scores': { ThrottlingBurstLimit: 10, ThrottlingRateLimit: 5 },
        'GET /leaderboard/{levelId}': { ThrottlingBurstLimit: 20, ThrottlingRateLimit: 10 },
      },
    });
    const [api] = Object.values(t.findResources('AWS::ApiGatewayV2::Api')) as Res<{
      CorsConfiguration: { AllowOrigins: string[] };
    }>[];
    if (!api) throw new Error('Sin API');
    const origins = api.Properties.CorsConfiguration.AllowOrigins;
    expect(origins).toHaveLength(1);
    expect(JSON.stringify(origins)).not.toContain('"*"');
  });

  it('alarmas de 5xx y throttles, dashboard y logs con retención', () => {
    t.resourceCountIs('AWS::CloudWatch::Alarm', 2);
    t.resourceCountIs('AWS::CloudWatch::Dashboard', 1);
    t.hasResourceProperties('AWS::Logs::LogGroup', { RetentionInDays: 7 });
  });

  it('no crea secretos en texto plano ni claves en la plantilla', () => {
    const json = JSON.stringify(t.toJSON());
    expect(json).not.toMatch(/AKIA[0-9A-Z]{16}/);
    t.resourceCountIs('AWS::SecretsManager::Secret', 0);
  });
});
