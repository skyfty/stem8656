import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';

import { CurrentUser } from '../common/auth.decorators';
import { PlatformService } from './platform.service';
import type { AuthenticatedUser } from './platform.types';

@Controller('student')
export class StudentController {
  constructor(private readonly platform: PlatformService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.studentDashboard(user);
  }

  @Post('classes/join')
  joinClass(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { inviteCode: string },
  ) {
    return this.platform.joinClass(user, body.inviteCode ?? '');
  }

  @Get('courses')
  courses(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.studentCourses(user);
  }

  @Get('courses/:id')
  course(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.platform.studentCourse(user, id);
  }

  @Put('progress')
  progress(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { courseId: string; lessonId: string; percent: number },
  ) {
    return this.platform.updateProgress(user, body);
  }

  @Get('question-bank')
  questions(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.studentQuestions(user);
  }

  @Post('question-bank/:id/check')
  checkQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { answer: unknown },
  ) {
    return this.platform.checkQuestion(user, id, body.answer);
  }

  @Get('exams')
  exams(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.studentExams(user);
  }

  @Post('exams/:id/start')
  startExam(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.platform.startExam(user, id);
  }

  @Get('attempts/:id')
  attempt(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.platform.getAttempt(user, id);
  }

  @Put('attempts/:id/answers')
  saveAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { answers: Record<string, unknown> },
  ) {
    return this.platform.saveAttempt(user, id, body.answers ?? {});
  }

  @Post('attempts/:id/submit')
  submitAttempt(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.platform.submitAttempt(user, id);
  }

  @Get('attempts/:id/result')
  attemptResult(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.platform.attemptResult(user, id);
  }
}
