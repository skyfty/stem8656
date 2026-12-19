import { Body, Controller, Get, Post, Req } from '@nestjs/common';

import { CurrentUser, Public } from '../common/auth.decorators';
import { AuthService } from './auth.service';
import { SessionUser } from './auth.types';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('sms/request')
  requestCode(@Body() body: { phone: string }) {
    return this.auth.requestCode(body.phone);
  }

  @Public()
  @Post('sms/login')
  login(@Body() body: { code?: string; phone: string }) {
    return this.auth.login(body.phone, body.code);
  }

  @Public()
  @Post('admin/login')
  adminLogin(@Body() body: { password: string; username: string }) {
    return this.auth.login(body.username, body.password);
  }

  @Public()
  @Post('register-teacher')
  registerTeacher(
    @Body()
    body: {
      code: string;
      name: string;
      organizationName: string;
      phone: string;
    },
  ) {
    return this.auth.registerTeacher(body);
  }

  @Get('me')
  me(@CurrentUser() user: SessionUser) {
    return user;
  }

  @Get('codes')
  codes(@CurrentUser() user: SessionUser) {
    return this.auth.getCodes(user);
  }

  @Post('logout')
  logout() {
    return { ok: true };
  }
}

@Controller()
export class SessionController {
  constructor(private readonly auth: AuthService) {}

  @Get('user/info')
  userInfo(@CurrentUser() user: SessionUser) {
    return this.auth.getUserInfo(user.id);
  }

  @Get('menu/all')
  menu() {
    return [];
  }

  @Get('health')
  @Public()
  health(@Req() request: { protocol: string }) {
    return {
      protocol: request.protocol,
      service: 'stem86-api',
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
