import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AIProviderError } from './errors';
import { checkRateLimit, getClientIdentifier } from '@/lib/security/rate-limiter';
import { MAX_API_BODY_BYTES, redactSecrets } from '@/lib/security/sanitizers';

export async function parseValidatedBody<T>(
  request: Request,
  parseFn: (data: unknown) => T,
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const clientKey = getClientIdentifier(request.headers);
  const rate = checkRateLimit(`ai:${clientKey}`, 40, 60_000);
  if (!rate.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: 'Rate limit exceeded. Please wait before sending another AI request.',
          code: 'RATE_LIMITED',
          retryAfterMs: rate.resetAfterMs,
        },
        { status: 429 },
      ),
    };
  }

  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (contentLength > MAX_API_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Request payload exceeds 512 KB limit.', code: 'PAYLOAD_TOO_LARGE' },
        { status: 413 },
      ),
    };
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unable to read request body.' }, { status: 400 }),
    };
  }

  if (new TextEncoder().encode(rawText).length > MAX_API_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Request payload exceeds 512 KB limit.', code: 'PAYLOAD_TOO_LARGE' },
        { status: 413 },
      ),
    };
  }

  try {
    const json = JSON.parse(rawText) as unknown;
    const data = parseFn(json);
    return { ok: true, data };
  } catch (err) {
    if (err instanceof ZodError) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: 'Invalid request parameters.',
            details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
          },
          { status: 400 },
        ),
      };
    }
    return {
      ok: false,
      response: NextResponse.json({ error: 'Malformed JSON body.' }, { status: 400 }),
    };
  }
}

export function createErrorJsonResponse(err: unknown): NextResponse {
  if (err instanceof AIProviderError) {
    console.error('[AIProviderError]', redactSecrets(`${err.provider}:${err.code}: ${err.message}`));
    return NextResponse.json(err.toJSON(), { status: err.statusCode });
  }
  const msg = err instanceof Error ? redactSecrets(err.message) : 'Internal server error';
  console.error('[AIRouteError]', msg);
  return NextResponse.json({ code: 'PROVIDER_ERROR', message: msg }, { status: 500 });
}

export function createTextStreamHttpResponse(
  stream: AsyncIterable<string>,
  signal: AbortSignal,
): Response {
  const encoder = new TextEncoder();

  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          if (signal.aborted) break;
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      } catch (err) {
        const errorMsg =
          err instanceof AIProviderError
            ? `\n\n[CodeMind AI Error (${err.code})]: ${err.message}`
            : `\n\n[CodeMind AI Error]: ${err instanceof Error ? err.message : 'Stream failed'}`;
        controller.enqueue(encoder.encode(errorMsg));
        controller.close();
      }
    },
  });

  return new Response(readable, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
}
