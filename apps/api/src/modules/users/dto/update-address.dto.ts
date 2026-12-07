import { PartialType, PickType } from '@nestjs/swagger';
import { CreateAddressDto } from './create-address.dto';

/** Only the classification and the complement change: a different place is a new address. */
export class UpdateAddressDto extends PartialType(PickType(CreateAddressDto, ['label', 'complement'] as const)) {}
