import { z } from 'zod';

/** Well above anything the app sends (the curriculum has 42 units). */
export const MAX_ITEMS = 100;

/** A list refused on its length alone, before zod checks each entry. */
export const limitedList = <T extends z.ZodType>(item: T) =>
  z.array(item).max(MAX_ITEMS);

/** zod can't cap a record, so count its keys before checking each entry. */
export const limitedRecord = <T extends z.ZodType>(value: T) =>
  z
    .custom<Record<string, unknown>>(
      (input) =>
        typeof input === 'object' &&
        input !== null &&
        Object.keys(input).length <= MAX_ITEMS,
    )
    .pipe(z.record(z.string(), value));

const answers = z.object({
  beyondDrafting: z.boolean(),
  context: z.enum(['feedback', 'requests', 'communication', 'prototyping']),
  builtWorkflow: z.boolean(),
});
const path = z.object({
  entryLevel: z.enum(['basic', 'advanced']),
  guidanceLevel: z.enum(['full', 'reduced']),
  assignedModuleIds: limitedList(z.number().int().min(1).max(5)),
});
const quizResult = z.object({
  answers: limitedList(z.number().int()),
  score: z.number().int().min(0).max(3),
  attempts: z.number().int().positive(),
  completedAt: z.string(),
});
const build = z.object({
  tool: z.enum(['chatgpt', 'claude']),
  checkedSteps: limitedList(z.number().int()),
  checkedCriteria: limitedList(z.number().int()),
  ranWorkflow: z.boolean(),
});
const practice = z.object({
  checkedRules: limitedList(z.number().int()),
  reflections: limitedRecord(z.string()),
  revealedHints: z.number().int().nonnegative(),
});
export const learningStateSchema = z.object({
  version: z.literal(1),
  assessment: answers.nullable(),
  path: path.nullable(),
  completedUnitIds: limitedList(z.string()),
  quizResults: limitedRecord(quizResult),
  builds: limitedRecord(build),
  practices: limitedRecord(practice),
  profile: z
    .object({
      firstName: z.string(),
      email: z.string(),
      // Optional/defaulted: older localStorage snapshots (pre-avatar /
      // pre-PostHog-identify features) never had these fields.
      avatarSeed: z.string().optional().default(''),
      id: z.string().optional().default(''),
    })
    .nullable()
    .default(null),
  completionDates: limitedRecord(z.string()).default({}),
});
