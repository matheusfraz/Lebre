import { ForbiddenException } from '@nestjs/common';
import { SUPPORT_EMAIL } from '../legal/legal-documents';
import { lastDayLabel } from './account-standing';

/** The answers of a suspended or banned account. The app shows the message, and reads `code`. */

export const suspendedError = (until: Date, message = 'Você ainda pode terminar os serviços já marcados.') =>
  new ForbiddenException({ message: `Sua conta está suspensa até ${lastDayLabel(until)}. ${message}`, code: 'account_suspended' });

/** The only thing a banned account gets, on any route: the app shows a screen with it. */
export const bannedError = (reason: string | null) =>
  new ForbiddenException({ message: 'Sua conta foi banida do Lebre.', code: 'account_banned', reason, supportEmail: SUPPORT_EMAIL });
