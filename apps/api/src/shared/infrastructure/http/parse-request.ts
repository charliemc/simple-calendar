import type { z } from 'zod';

export function parseRequest<Schema extends z.ZodType>(
  schema: Schema,
  data: unknown,
): z.infer<Schema> {
  return schema.parse(data);
}
