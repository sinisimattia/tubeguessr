import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureApp } from '../../../app.setup';
import { parseTrustProxy } from '../trust-proxy';

describe('parseTrustProxy', () => {
  it.each([undefined, '', '   ', '0'])('is off for %j', (raw) => {
    expect(parseTrustProxy(raw)).toBe(false);
  });

  it.each([
    ['1', 1],
    [' 2 ', 2],
    ['10', 10],
  ])('reads %j as a hop count', (raw, hops) => {
    expect(parseTrustProxy(raw)).toBe(hops);
  });

  it('reads a comma-separated list of addresses and subnets', () => {
    expect(parseTrustProxy('10.0.0.0/8, 192.168.1.5 ,::1,fd00::/8')).toEqual([
      '10.0.0.0/8',
      '192.168.1.5',
      '::1',
      'fd00::/8',
    ]);
  });

  it.each(['true', 'false', 'yes', '-1', '1.5', 'loopback', '10.0.0.0/33', '10.0.0.256', 'a,b', '1,2', '10.0.0.1,', '::1/129'])(
    'refuses %j at boot rather than guessing',
    (raw) => {
      expect(() => parseTrustProxy(raw)).toThrow(/TRUST_PROXY/);
    },
  );
});

describe('configureApp trust proxy', () => {
  async function appWith(trustProxy: string | undefined): Promise<NestExpressApplication> {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [() => (trustProxy === undefined ? {} : { TRUST_PROXY: trustProxy })],
        }),
      ],
    }).compile();
    const app = module.createNestApplication<NestExpressApplication>();
    configureApp(app);
    return app;
  }

  it('leaves Express not trusting any proxy when TRUST_PROXY is unset', async () => {
    const app = await appWith(undefined);
    expect(app.getHttpAdapter().getInstance().get('trust proxy')).toBe(false);
    await app.close();
  });

  it('applies a hop count to Express', async () => {
    const app = await appWith('1');
    expect(app.getHttpAdapter().getInstance().get('trust proxy')).toBe(1);
    await app.close();
  });

  it('applies an address list to Express', async () => {
    const app = await appWith('10.0.0.0/8,::1');
    expect(app.getHttpAdapter().getInstance().get('trust proxy')).toEqual(['10.0.0.0/8', '::1']);
    await app.close();
  });

  it('refuses garbage', async () => {
    await expect(appWith('true')).rejects.toThrow(/TRUST_PROXY/);
  });
});
