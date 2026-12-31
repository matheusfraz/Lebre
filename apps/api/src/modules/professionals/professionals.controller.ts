import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { BusinessRules } from '../../config/business-rules';
import type { AuthUser } from '../../common/types/auth-user';
import { CheckCpfDto } from './dto/check-cpf.dto';
import { CreateProfessionalDto } from './dto/create-professional.dto';
import { SearchByNameDto } from './dto/search-by-name.dto';
import { SearchProfessionalsDto } from './dto/search-professionals.dto';
import { SetCategoriesDto } from './dto/set-categories.dto';
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { UpdateProfessionalDto } from './dto/update-professional.dto';
import { AddWorkPhotoDto, SetWorkPhotoCaptionDto } from './dto/work-photo.dto';
import { ProfessionalsService } from './professionals.service';
import { WorkPhotosService } from './work-photos.service';

@ApiTags('professionals')
@ApiBearerAuth()
@Controller('professionals')
export class ProfessionalsController {
  constructor(
    private readonly professionals: ProfessionalsService,
    private readonly workPhotos: WorkPhotosService,
  ) {}

  /** Become a professional (same account). */
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProfessionalDto) {
    return this.professionals.create(user.id, dto);
  }

  @Get()
  @RateLimit(BusinessRules.RATE_LIMITS.SEARCH)
  search(@CurrentUser() user: AuthUser, @Query() query: SearchProfessionalsDto) {
    return this.professionals.search(user.id, query);
  }

  /** Search bar of the home screen: professionals by name, from any city. */
  @Get('search')
  @RateLimit(BusinessRules.RATE_LIMITS.NAME_SEARCH)
  searchByName(@CurrentUser() user: AuthUser, @Query() query: SearchByNameDto) {
    return this.professionals.searchByName(user.id, query);
  }

  @Get('me')
  @Roles('professional')
  getMine(@CurrentUser() user: AuthUser) {
    return this.professionals.getMine(user.id);
  }

  @Patch('me')
  @Roles('professional')
  updateMine(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfessionalDto) {
    return this.professionals.updateMine(user.id, dto);
  }

  @Put('me/categories')
  @Roles('professional')
  setCategories(@CurrentUser() user: AuthUser, @Body() dto: SetCategoriesDto) {
    return this.professionals.setCategories(user.id, dto.categoryIds);
  }

  /** "Trabalhos feitos" on my profile: the app sends the photo and a small copy to two of these links, then adds them. */
  @Post('me/work-photos/upload-url')
  @RateLimit(BusinessRules.RATE_LIMITS.UPLOAD_URL)
  @Roles('professional')
  workPhotoUploadUrl(@CurrentUser() user: AuthUser) {
    return this.workPhotos.createUploadUrl(user.id);
  }

  @Post('me/work-photos')
  @Roles('professional')
  addWorkPhoto(@CurrentUser() user: AuthUser, @Body() dto: AddWorkPhotoDto) {
    return this.workPhotos.add(user.id, dto);
  }

  @Patch('me/work-photos/:id')
  @Roles('professional')
  setWorkPhotoCaption(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetWorkPhotoCaptionDto) {
    return this.workPhotos.setCaption(user.id, id, dto.caption);
  }

  @Delete('me/work-photos/:id')
  @Roles('professional')
  removeWorkPhoto(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workPhotos.remove(user.id, id);
  }

  /** Checks the CPF typed on the verification screen: check digits and not used by another professional. */
  @Post('me/cpf/check')
  @RateLimit(BusinessRules.RATE_LIMITS.CPF_CHECK)
  @Roles('professional')
  checkCpf(@CurrentUser() user: AuthUser, @Body() dto: CheckCpfDto) {
    return this.professionals.checkCpf(user.id, dto.cpf);
  }

  @Post('me/verification/upload-urls')
  @RateLimit(BusinessRules.RATE_LIMITS.VERIFICATION)
  @Roles('professional')
  verificationUploadUrls(@CurrentUser() user: AuthUser) {
    return this.professionals.createVerificationUploadUrls(user.id);
  }

  @Post('me/verification')
  @RateLimit(BusinessRules.RATE_LIMITS.VERIFICATION)
  @Roles('professional')
  submitVerification(@CurrentUser() user: AuthUser, @Body() dto: SubmitVerificationDto) {
    return this.professionals.submitVerification(user.id, dto);
  }

  /** Professionals saved with the heart on their profile. */
  @Get('favorites')
  listFavorites(@CurrentUser() user: AuthUser) {
    return this.professionals.listFavorites(user.id);
  }

  @Put(':id/favorite')
  addFavorite(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.professionals.addFavorite(user.id, id);
  }

  @Delete(':id/favorite')
  removeFavorite(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.professionals.removeFavorite(user.id, id);
  }

  @Get(':id')
  getPublic(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.professionals.getPublic(user.id, id);
  }
}
