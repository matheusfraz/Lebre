import { randomUUID } from 'node:crypto';

/**
 * Object paths are always created by the API (random UUID names). When the app sends a path back,
 * it must match the exact shape the API created for that user or conversation: no `..`, no other folder.
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export const VERIFICATION_FILES = ['document-front', 'document-back', 'selfie'] as const;
export type VerificationFile = (typeof VERIFICATION_FILES)[number];

export const StoragePaths = {
  profilePhoto: (userId: string) => `profiles/${userId}/${randomUUID()}.jpg`,
  workPhoto: (userId: string) => `work/${userId}/${randomUUID()}.jpg`,
  orderPhoto: (userId: string) => `orders/${userId}/${randomUUID()}.jpg`,
  chatPhoto: (conversationId: string) => `conversations/${conversationId}/${randomUUID()}.jpg`,
  reportPhoto: (userId: string) => `reports/${userId}/${randomUUID()}.jpg`,
  verificationFolder: (userId: string) => `verifications/${userId}/${randomUUID()}`,
  verificationFile: (folder: string, file: VerificationFile) => `${folder}/${file}.jpg`,
};

const matches = (path: string, pattern: string) => new RegExp(`^${pattern}$`).test(path);

export const isProfilePhotoPath = (path: string, userId: string) => matches(path, `profiles/${userId}/${UUID}\\.jpg`);
export const isWorkPhotoPath = (path: string, userId: string) => matches(path, `work/${userId}/${UUID}\\.jpg`);
export const isOrderPhotoPath = (path: string, userId: string) => matches(path, `orders/${userId}/${UUID}\\.jpg`);
export const isReportPhotoPath = (path: string, userId: string) => matches(path, `reports/${userId}/${UUID}\\.jpg`);
export const isChatPhotoPath = (path: string, conversationId: string) => matches(path, `conversations/${conversationId}/${UUID}\\.jpg`);

/** The three verification files must sit in one folder created for this user, each with its own name. */
export function isVerificationSet(userId: string, files: Record<VerificationFile, string>): boolean {
  const folder = files['document-front'].split('/').slice(0, 3).join('/');
  if (!matches(folder, `verifications/${userId}/${UUID}`)) return false;
  return VERIFICATION_FILES.every((file) => files[file] === `${folder}/${file}.jpg`);
}
