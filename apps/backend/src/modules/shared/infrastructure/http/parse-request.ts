import type { z } from 'zod';

import { ValidationError } from '#modules/shared/domain/errors/validation-error.js';

export function parseRequest<Schema extends z.ZodType>(
  schema: Schema,
  data: unknown,
): z.infer<Schema> {
  const result = schema.safeParse(data ?? {});

  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({
        field: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    );
  }

  return result.data;
}
