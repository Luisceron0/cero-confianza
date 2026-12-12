import { App } from 'aws-cdk-lib';
import { fileURLToPath } from 'node:url';
import { GameStack } from '../lib/game-stack.ts';

const app = new App();
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

new GameStack(app, 'CeroConfianza', {
  // Región fija (CLAUDE.md). La cuenta se toma del perfil con el que se ejecute cdk.
  env: {
    region: 'us-east-1',
    ...(process.env['CDK_DEFAULT_ACCOUNT'] ? { account: process.env['CDK_DEFAULT_ACCOUNT'] } : {}),
  },
  siteAssetPath: here('../../apps/game/dist'),
  apiEntry: here('../../apps/api/src/lambda.ts'),
  ...(app.node.tryGetContext('apiHost')
    ? { apiHost: String(app.node.tryGetContext('apiHost')) }
    : {}),
});
