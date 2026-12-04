import { runIRandomSourceContract } from '@tubeguessr/core/games/testing';
import { MathRandomSource } from '../MathRandomSource';

/** `MathRandomSource` against core's shared `IRandomSource` suite. */
runIRandomSourceContract(() => new MathRandomSource(), {
  describe,
  it: (name, body) => it(name, async () => {
    await body();
  }),
  expect: {
    equal: (actual, expected, message) => {
      if (actual !== expected) {
        throw new Error(message ?? `expected ${String(expected)}, received ${String(actual)}`);
      }
    },
    ok: (value, message) => {
      if (!value) {
        throw new Error(message ?? 'expected a truthy value');
      }
    },
    rejects: async (operation, errorType, message) => {
      await expect(operation()).rejects.toBeInstanceOf(errorType).catch((error: unknown) => {
        throw new Error(message ?? String(error));
      });
    },
  },
});
