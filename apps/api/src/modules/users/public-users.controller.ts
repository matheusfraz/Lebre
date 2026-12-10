import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';

/** Other people's public profiles. `users/me` (UsersController) is the account itself. */
@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class PublicUsersController {
  constructor(private readonly users: UsersService) {}

  /** Opened by tapping the author of a review. */
  @Get(':id/profile')
  publicProfile(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.publicProfile(id);
  }
}
