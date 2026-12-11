import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { CURRENT_LEGAL, isLegalDocument, type LegalDocumentContent } from './legal-documents';

/** 11 digits as 000.000.000-00, 14 as a CNPJ; anything else as it was typed. */
function formatDocument(value: string): string {
  const d = value.replace(/\D/g, '');
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return value.trim();
}

/** The current Termos de Uso and Política de Privacidade. Public: the stores also need them without an account. */
@ApiTags('legal')
@Controller('legal')
export class LegalController {
  @Public()
  @Get(':document')
  get(@Param('document') document: string): LegalDocumentContent {
    if (!isLegalDocument(document)) throw new NotFoundException('Document not found');
    // The owner's CPF and address stay out of the repository: they come from the environment
    // (ConfigModule copies apps/api/.env into process.env, validated by env.validation.ts).
    // Read on every request, not through ConfigService, whose validated copy is fixed at startup.
    const ownerDocument = process.env.LEGAL_OWNER_DOCUMENT?.trim();
    const ownerAddress = process.env.LEGAL_OWNER_ADDRESS?.trim();
    const doc = CURRENT_LEGAL[document];
    return {
      ...doc,
      text: doc.text
        .replaceAll('{{OWNER_DOCUMENT}}', ownerDocument ? formatDocument(ownerDocument) : '[CPF]')
        .replaceAll('{{OWNER_ADDRESS}}', ownerAddress || '[ENDEREÇO DE CONTATO]'),
    };
  }
}
