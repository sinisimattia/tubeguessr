import type { IRandomSource } from '@tubeguessr/core/games/contracts';
import { runIRandomSourceContract } from '@tubeguessr/core/games/testing';
import { jestConformanceExpect } from '../../shared/testing/jestConformanceExpect';

describe('IRandomSource, Math.random-backed', () => {
  runIRandomSourceContract(() => ({ next: () => Math.random() }), {
    describe,
    it: (name, body) =>
      it(name, async () => {
        await body();
      }),
    expect: jestConformanceExpect,
  });
});

describe('runIRandomSourceContract rejects non-conforming sources', () => {
  function drive(factory: () => IRandomSource): Promise<unknown>[] {
    const pending: Promise<unknown>[] = [];
    const bodies: Array<() => void | Promise<void>> = [];
    runIRandomSourceContract(factory, {
      describe: (_n, body) => body(),
      it: (_n, body) => bodies.push(body),
      expect: jestConformanceExpect,
    });
    for (const body of bodies) {
      pending.push(
        Promise.resolve()
          .then(body)
          .then(
            () => 'passed',
            () => 'failed',
          ),
      );
    }
    return pending;
  }

  it('fails a source that returns 1', async () => {
    const results = await Promise.all(drive(() => ({ next: () => 1 })));
    expect(results).toContain('failed');
  });

  it('fails a source that returns a negative number', async () => {
    let n = 0;
    const results = await Promise.all(drive(() => ({ next: () => (n++ % 2 ? 0.5 : -0.1) })));
    expect(results).toContain('failed');
  });

  it('fails a constant source', async () => {
    const results = await Promise.all(drive(() => ({ next: () => 0.5 })));
    expect(results).toContain('failed');
  });
});
