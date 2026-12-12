import type { AuthenticatedUser } from './platform.types';

import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';

import { CurrentUser } from '../common/auth.decorators';
import { PlatformService } from './platform.service';

@Controller('student')
export class StudentController {
  constructor(private readonly platform: PlatformService) {}

  @Get('attempts/:id')
  attempt(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.platform.getAttempt(user, id);
  }

  @Get('attempts/:id/result')
  attemptResult(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.attemptResult(user, id);
  }

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.studentDashboard(user);
  }

  @Get('exams')
  exams(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: { mode?: string },
  ) {
    return this.platform.studentExams(user, query.mode);
  }

  @Post('classes/join')
  joinClass(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { inviteCode: string },
  ) {
    return this.platform.joinClass(user, body.inviteCode ?? '');
  }

  @Get('profile')
  profile(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.studentProfile(user);
  }

  @Put('attempts/:id/answers')
  saveAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { answers: Record<string, unknown> },
  ) {
    return this.platform.saveAttempt(user, id, body.answers ?? {});
  }

  @Post('exams/:id/start')
  startExam(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.platform.startExam(user, id);
  }

  @Post('attempts/:id/submit')
  submitAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.submitAttempt(user, id);
  }
}
