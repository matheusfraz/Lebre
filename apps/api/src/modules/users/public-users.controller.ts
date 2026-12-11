import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { UsersService } from './users.service';

/** Other people's public profiles. `users/me` (UsersController) is the account itself. */
@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class PublicUsersController {
  constructor(private readonly users: UsersService) {}

  /** Opened by tapping the author of a review. */
  @Get(':id/profile')
  publicProfile(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.publicProfile(user.id, id);
  }
}
