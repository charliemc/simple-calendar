import { isEmpty } from '#shared/utils/array.js';

import { InvalidValueError } from './errors/invalid-value-error.js';
import { type FieldIssue, ValidationError } from './errors/validation-error.js';

type FieldBuilders = Record<string, () => unknown>;

type BuiltFields<Builders extends FieldBuilders> = {
  [Field in keyof Builders]: ReturnType<Builders[Field]>;
};

export function validateFields<Builders extends FieldBuilders>(
  builders: Builders,
): BuiltFields<Builders> {
  const fields: Record<string, unknown> = {};
  const issues: FieldIssue[] = [];

  for (const [field, build] of Object.entries(builders)) {
    try {
      fields[field] = build();
    } catch (error) {
      if (!(error instanceof InvalidValueError)) {
        throw error;
      }
      issues.push({ field, message: error.message });
    }
  }

  if (!isEmpty(issues)) {
    throw new ValidationError(issues);
  }

  return fields as BuiltFields<Builders>;
}
