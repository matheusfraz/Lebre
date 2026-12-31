import type { ReportReason } from '@lebre/shared';

/** The reasons of a report, in the order the form shows them. */
export const REPORT_REASONS: Record<ReportReason, string> = {
  HARASSMENT: 'Assédio',
  SCAM: 'Golpe',
  FAKE_PROFILE: 'Perfil falso',
  SPAM: 'Spam',
  WORK_PHOTO: 'Foto falsa ou imprópria',
  OTHER: 'Outro',
};
