import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  PipeTransform,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { CreateAddressDto } from './dto/create-address.dto';
import { CreateConsentDto } from './dto/create-consent.dto';
import { FindCepDto } from './dto/find-cep.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

/** 8 digits, with or without the dash. */
class ParseCepPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!/^\d{5}-?\d{3}$/.test(value)) throw new BadRequestException('Invalid CEP');
    return value.replace('-', '');
  }
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getMe(@CurrentUser() user: AuthUser) {
    return this.users.getMe(user.id);
  }

  @Patch()
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateUserDto) {
    return this.users.updateMe(user.id, dto);
  }

  /** After the professional typed the SMS code in the app (Supabase Auth phone change). */
  @Post('phone/confirm')
  @HttpCode(200)
  confirmPhone(@CurrentUser() user: AuthUser) {
    return this.users.confirmPhone(user);
  }

  @Delete()
  @HttpCode(204)
  deleteMe(@CurrentUser() user: AuthUser) {
    return this.users.deleteMe(user.id);
  }

  /** "Entendi" on a warning or suspension shown by the app (`notices` of `GET /users/me`). */
  @Post('notices/:id/seen')
  @HttpCode(204)
  closeNotice(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.closeNotice(user.id, id);
  }

  @Get('reviews')
  myReviews(@CurrentUser() user: AuthUser) {
    return this.users.myReviews(user.id);
  }

  @Get('export')
  exportMe(@CurrentUser() user: AuthUser) {
    return this.users.exportMe(user.id);
  }

  @Post('photo/upload-url')
  @RateLimit(BusinessRules.RATE_LIMITS.UPLOAD_URL)
  photoUploadUrl(@CurrentUser() user: AuthUser) {
    return this.users.createPhotoUploadUrl(user.id);
  }

  @Get('addresses')
  listAddresses(@CurrentUser() user: AuthUser) {
    return this.users.listAddresses(user.id);
  }

  /** The CEP of a street, for "Usar minha localização" when the phone gives only the city's general CEP. */
  @Get('addresses/cep')
  @RateLimit(BusinessRules.RATE_LIMITS.SEARCH)
  findCep(@Query() dto: FindCepDto) {
    return this.users.findCep(dto);
  }

  /** Fills street, neighborhood and city from a CEP, for the new address form. */
  @Get('addresses/cep/:cep')
  @RateLimit(BusinessRules.RATE_LIMITS.SEARCH)
  lookupCep(@Param('cep', new ParseCepPipe()) cep: string) {
    return this.users.lookupCep(cep);
  }

  @Post('addresses')
  createAddress(@CurrentUser() user: AuthUser, @Body() dto: CreateAddressDto) {
    return this.users.createAddress(user.id, dto);
  }

  @Patch('addresses/:id')
  updateAddress(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAddressDto) {
    return this.users.updateAddress(user.id, id, dto);
  }

  /** Makes this the default address, whose city shows on the profile. */
  @Patch('addresses/:id/default')
  setDefaultAddress(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.setDefaultAddress(user.id, id);
  }

  @Delete('addresses/:id')
  @HttpCode(204)
  deleteAddress(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.deleteAddress(user.id, id);
  }

  @Post('devices')
  registerDevice(@CurrentUser() user: AuthUser, @Body() dto: RegisterDeviceDto) {
    return this.users.registerDevice(user.id, dto);
  }

  @Delete('devices/:pushToken')
  @HttpCode(204)
  removeDevice(@CurrentUser() user: AuthUser, @Param('pushToken') pushToken: string) {
    return this.users.removeDevice(user.id, pushToken);
  }

  @Post('consents')
  createConsent(@CurrentUser() user: AuthUser, @Body() dto: CreateConsentDto, @Ip() ip: string) {
    return this.users.createConsent(user.id, dto, ip);
  }
}
