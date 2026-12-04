import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseValidatedBody } from '@/lib/ai/http-handler';
import { runStaticProjectValidation } from '@/features/execution/static-validator';

const validateSchema = z.object({
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(500),
        content: z.string().max(300_000),
      }),
    )
    .max(300),
});

export async function POST(request: Request) {
  const parsed = await parseValidatedBody(request, (raw) => validateSchema.parse(raw));
  if (!parsed.ok) return parsed.response;

  const result = runStaticProjectValidation(parsed.data.files);
  return NextResponse.json(result);
}
