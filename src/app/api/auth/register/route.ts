import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { connectToMongo, isMongoConfigured } from '@/lib/database/mongoose';
import { UserModel } from '@/lib/database/models';
import { parseValidatedBody } from '@/lib/ai/http-handler';

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      {
        error:
          'Cloud database (MONGODB_URI) is not configured. Continue using Guest / Local-First mode or configure MONGODB_URI.',
      },
      { status: 503 },
    );
  }

  const parsed = await parseValidatedBody(request, (raw) => registerSchema.parse(raw));
  if (!parsed.ok) return parsed.response;

  await connectToMongo();
  const email = parsed.data.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email });
  if (existing) {
    return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const created = await UserModel.create({
    name: parsed.data.name.trim(),
    email,
    passwordHash,
    provider: 'credentials',
  });

  return NextResponse.json(
    { id: String(created._id), name: created.name, email: created.email },
    { status: 201 },
  );
}
