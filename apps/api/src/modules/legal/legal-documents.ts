import { PRIVACY_TEXT } from './privacy.text';
import { TERMS_TEXT } from './terms.text';

/** Where people write to about their account. The same address is in the texts. */
export const SUPPORT_EMAIL = 'lebre.support@gmail.com';

/** The documents everyone accepts at sign-up. "marketing" (consents table) is an opt-in, not one of these. */
export const LEGAL_DOCUMENTS = ['terms', 'privacy'] as const;
export type LegalDocument = (typeof LEGAL_DOCUMENTS)[number];

export interface LegalDocumentContent {
  document: LegalDocument;
  title: string;
  /** Saved with the acceptance (consents.version). */
  version: string;
  /** Markdown subset the app renders: `## heading`, `- item`, `**bold**` and paragraphs. */
  text: string;
}

/**
 * The current version of each document. Bump the version (the date of the change) whenever the text changes
 * in a way people must agree to: from then on `me.pendingConsents` lists it and the app asks everyone to
 * accept again before going on. A typo fix can keep the version.
 */
export const CURRENT_LEGAL: Record<LegalDocument, LegalDocumentContent> = {
  terms: { document: 'terms', title: 'Termos de Uso', version: '2026-12-26', text: TERMS_TEXT },
  privacy: { document: 'privacy', title: 'Política de Privacidade', version: '2026-12-26-2', text: PRIVACY_TEXT },
};

export const isLegalDocument = (value: string): value is LegalDocument => (LEGAL_DOCUMENTS as readonly string[]).includes(value);
