import { PickType } from '@nestjs/swagger';
import { CreateProfessionalDto } from './create-professional.dto';

export class SetCategoriesDto extends PickType(CreateProfessionalDto, ['categoryIds'] as const) {}
