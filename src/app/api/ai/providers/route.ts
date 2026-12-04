import { NextResponse } from 'next/server';
import { getAllProviderStatuses } from '@/lib/ai/registry';

export async function GET(request: Request) {
  const providers = await getAllProviderStatuses(request.headers);
  return NextResponse.json({ providers });
}
