import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  QUEUE_DRIVER: z.enum(['memory', 'sqs']).default('memory'),
  AWS_REGION: z.string().default('ap-south-1'),
  SQS_ENDPOINT: z.string().optional(),
  SQS_QUEUE_NAME: z.string().default('booking-events'),
});

export type Config = z.infer<typeof envSchema>;

function loadConfig(): Config {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n  ${problems.join('\n  ')}`);
  }
  return parsed.data;
}

export const config = loadConfig();
