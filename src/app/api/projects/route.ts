import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/auth';
import { connectToMongo, isMongoConfigured } from '@/lib/database/mongoose';
import { ProjectModel } from '@/lib/database/models';

export async function GET(request: Request) {
  if (!isMongoConfigured()) {
    return NextResponse.json({ cloudAvailable: false, projects: [] });
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'));
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? '20')));

  await connectToMongo();
  const projects = await ProjectModel.find({ ownerId: session.user.id })
    .sort({ updatedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  return NextResponse.json({ cloudAvailable: true, projects, page, limit });
}
