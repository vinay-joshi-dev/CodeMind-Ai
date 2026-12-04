import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import GitHub from 'next-auth/providers/github';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { connectToMongo, isMongoConfigured } from '@/lib/database/mongoose';
import { UserModel } from '@/lib/database/models';

const providers = [];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  );
}

if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
  providers.push(
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    }),
  );
}

providers.push(
  Credentials({
    name: 'Email & Password',
    credentials: {
      email: { label: 'Email', type: 'email' },
      password: { label: 'Password', type: 'password' },
    },
    async authorize(credentials) {
      if (!isMongoConfigured()) return null;
      const email = typeof credentials?.email === 'string' ? credentials.email.trim().toLowerCase() : '';
      const password = typeof credentials?.password === 'string' ? credentials.password : '';
      if (!email || !password) return null;

      await connectToMongo();
      const user = await UserModel.findOne({ email });
      if (!user || !user.passwordHash) return null;

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) return null;

      return {
        id: String(user._id),
        name: user.name,
        email: user.email,
        image: user.image ?? undefined,
      };
    },
  }),
);

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET || 'codemind-local-dev-secret-change-in-prod',
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/login',
  },
  providers,
  callbacks: {
    async signIn({ user, account }) {
      if (!isMongoConfigured() || !user.email) return true;
      if (account?.provider && account.provider !== 'credentials') {
        await connectToMongo();
        await UserModel.findOneAndUpdate(
          { email: user.email.toLowerCase() },
          {
            $setOnInsert: {
              email: user.email.toLowerCase(),
              name: user.name || 'Developer',
              image: user.image,
              provider: account.provider,
            },
          },
          { upsert: true, new: true },
        );
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user?.email && isMongoConfigured()) {
        await connectToMongo();
        const dbUser = await UserModel.findOne({ email: user.email.toLowerCase() });
        if (dbUser) {
          token.dbUserId = String(dbUser._id);
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.dbUserId) {
        session.user.id = String(token.dbUserId);
      }
      return session;
    },
  },
});
