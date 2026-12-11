import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { CURRENT_LEGAL, isLegalDocument } from './legal-documents';

/** The current Termos de Uso and Política de Privacidade. Public: the stores also need them without an account. */
@ApiTags('legal')
@Controller('legal')
export class LegalController {
  @Public()
  @Get(':document')
  get(@Param('document') document: string) {
    if (!isLegalDocument(document)) throw new NotFoundException('Document not found');
    return CURRENT_LEGAL[document];
  }
}
