import { z } from 'zod';

export const signupRequestSchema = z.object({
  name: z.string(),
  email: z.string(),
  password: z.string(),
});

export type SignupRequest = z.infer<typeof signupRequestSchema>;
