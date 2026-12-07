import { Prisma } from '../generated/prisma/client.js';

/** A unique index refused the write (two requests at the same moment, or a duplicate value). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
