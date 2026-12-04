import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'CodeMind AI',
    timestamp: new Date().toISOString(),
    features: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
      mongoConfigured: Boolean(process.env.MONGODB_URI?.trim()),
      authConfigured: Boolean(process.env.AUTH_SECRET?.trim()),
    },
  });
}
