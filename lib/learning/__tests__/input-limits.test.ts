import { describe, expect, it, vi } from 'vitest';
import { curriculum } from '@/content/modules';
import { recordDuelResult } from '../duel-actions';
import { importLocalState } from '../import-actions';
import { freshState } from '../persistence';
import { saveBuild, savePractice, submitQuiz } from '../server-actions';
import { MAX_ITEMS } from '../validation';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}));

// Size is checked first, so oversized input is refused without being read.
// These collections note whether zod read an entry.
function oversized<T extends object>(target: T, firstKey: string) {
  const seen = { entries: 0 };
  const value = new Proxy(target, {
    get(object, key, receiver) {
      if (key === firstKey) seen.entries += 1;
      return Reflect.get(object, key, receiver);
    },
  });
  return { value, seen };
}
const list = () => oversized(Array(MAX_ITEMS + 1).fill(null), '0');
const record = () =>
  oversized(
    Object.fromEntries(
      Array.from({ length: MAX_ITEMS + 1 }, (_, i) => [`k${i}`, null]),
    ),
    'k0',
  );

const build = {
  tool: 'claude',
  checkedSteps: [],
  checkedCriteria: [],
  ranWorkflow: true,
};
const practice = { checkedRules: [], reflections: {}, revealedHints: 0 };
const path = {
  entryLevel: 'basic',
  guidanceLevel: 'full',
  assignedModuleIds: [],
};
const duel = {
  moduleId: 1,
  userScore: 1,
  userTimeMs: 1,
  botScore: 1,
  outcome: 'win',
};

describe('oversized input is refused before its entries are checked', () => {
  it.each([
    [
      'quiz answers',
      list,
      (v: unknown) => submitQuiz({ unitId: 'u', answers: v }),
    ],
    [
      'build steps',
      list,
      (v: unknown) =>
        saveBuild({
          unitId: 'u',
          complete: false,
          progress: { ...build, checkedSteps: v },
        }),
    ],
    [
      'build criteria',
      list,
      (v: unknown) =>
        saveBuild({
          unitId: 'u',
          complete: false,
          progress: { ...build, checkedCriteria: v },
        }),
    ],
    [
      'practice rules',
      list,
      (v: unknown) =>
        savePractice({
          unitId: 'u',
          complete: false,
          progress: { ...practice, checkedRules: v },
        }),
    ],
    [
      'practice reflections',
      record,
      (v: unknown) =>
        savePractice({
          unitId: 'u',
          complete: false,
          progress: { ...practice, reflections: v },
        }),
    ],
    [
      'duel questions',
      list,
      (v: unknown) => recordDuelResult({ ...duel, questionIds: v }),
    ],
    [
      'imported modules',
      list,
      (v: unknown) =>
        importLocalState({
          ...freshState(),
          path: { ...path, assignedModuleIds: v },
        }),
    ],
    [
      'imported units',
      list,
      (v: unknown) =>
        importLocalState({ ...freshState(), completedUnitIds: v }),
    ],
    [
      'imported quizzes',
      record,
      (v: unknown) => importLocalState({ ...freshState(), quizResults: v }),
    ],
    [
      'imported builds',
      record,
      (v: unknown) => importLocalState({ ...freshState(), builds: v }),
    ],
    [
      'imported practices',
      record,
      (v: unknown) => importLocalState({ ...freshState(), practices: v }),
    ],
    [
      'imported dates',
      record,
      (v: unknown) => importLocalState({ ...freshState(), completionDates: v }),
    ],
  ])('%s', async (_name, make, send) => {
    const { value, seen } = make();
    expect(await send(value)).toEqual({ ok: false, error: 'invalid_input' });
    expect(seen.entries).toBe(0);
  });
});

it('leaves room for every unit in the curriculum', () => {
  const units = curriculum.flatMap((module) => module.units);
  const longest = units.map((unit) => {
    if (unit.kind === 'lesson') return unit.quiz.length;
    if (unit.kind === 'build')
      return Math.max(unit.steps.length, unit.checks.length);
    return Math.max(unit.rules.length, unit.reflections.length);
  });
  expect(Math.max(units.length, ...longest)).toBeLessThanOrEqual(MAX_ITEMS);
});

it('still accepts a full set of progress', async () => {
  const ids = curriculum
    .flatMap((module) => module.units)
    .map((unit) => unit.id);
  const each = <T>(value: T) =>
    Object.fromEntries(ids.map((id) => [id, value]));
  const result = await importLocalState({
    ...freshState(),
    completedUnitIds: ids,
    quizResults: each({
      answers: [0, 1, 2],
      score: 3,
      attempts: 1,
      completedAt: 'now',
    }),
    builds: each(build),
    practices: each({ ...practice, reflections: { 0: 'a', 1: 'b' } }),
    completionDates: each('2026-01-01'),
  });
  // Past validation: refused only because the test has no signed-in user.
  expect(result).toEqual({ ok: false, error: 'unauthenticated' });
});
