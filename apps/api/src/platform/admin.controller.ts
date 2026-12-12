import type { AuthenticatedUser } from './platform.types';

import { Body, Controller, Get, Param, Patch } from '@nestjs/common';

import { CurrentUser } from '../common/auth.decorators';
import { PlatformService } from './platform.service';

@Controller('admin')
export class AdminController {
  constructor(private readonly platform: PlatformService) {}

  @Get('audit-logs')
  auditLogs(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.auditLogs(user);
  }

  @Get('exams')
  exams(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.adminExams(user);
  }

  @Get('system/health')
  health(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.systemHealth(user);
  }

  @Get('organizations')
  organizations(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.adminOrganizations(user);
  }

  @Patch('organizations/:id/status')
  organizationStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.platform.updateOrganizationStatus(user, id, body.status);
  }

  @Get('stats')
  stats(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.adminStats(user);
  }

  @Get('users')
  users(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.adminUsers(user);
  }

  @Patch('users/:id/status')
  userStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.platform.updateUserStatus(user, id, body.status);
  }
}
