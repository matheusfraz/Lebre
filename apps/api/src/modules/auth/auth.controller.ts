import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class AuthController {
  /** Called by the app right after login: creates the user on first access and returns roles. */
  @Get('session')
  session(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
