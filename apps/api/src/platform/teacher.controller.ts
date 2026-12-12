import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import { CurrentUser } from '../common/auth.decorators';
import { PlatformService } from './platform.service';
import type { AuthenticatedUser } from './platform.types';

@Controller('teacher')
export class TeacherController {
  constructor(private readonly platform: PlatformService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.teacherDashboard(user);
  }

  @Get('exams')
  exams(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.listTeacherExams(user);
  }

  @Post('exams')
  createExam(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      allowAnswerRelease?: boolean;
      attempts?: number;
      durationMinutes?: number;
      instructions?: string;
      kind?: string;
      mode?: string;
      questionIds: string[];
      title: string;
    },
  ) {
    return this.platform.createExam(user, body);
  }

  @Patch('exams/:id/publish')
  publishExam(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.publishExam(user, id);
  }

  @Post('exams/:id/assign')
  assignExam(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { classIds?: string[]; studentIds?: string[] },
  ) {
    return this.platform.assignExam(user, id, body);
  }

  @Get('classes')
  classes(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.listClasses(user);
  }

  @Post('classes')
  createClass(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { name: string },
  ) {
    return this.platform.createClass(user, body);
  }

  @Get('students')
  students(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.listStudents(user);
  }

  @Post('students/register')
  registerStudent(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { classId?: string; name: string; phone: string },
  ) {
    return this.platform.registerStudent(user, body);
  }

  @Get('invitations')
  invitations(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.listInvitations(user);
  }

  @Post('invitations')
  createInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      classId?: string;
      expiresInDays?: number;
      maxUses?: number;
      targetPhone?: string;
    },
  ) {
    return this.platform.createInvitation(user, body);
  }

  @Delete('invitations/:id')
  revokeInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.revokeInvitation(user, id);
  }

  @Get('grading')
  grading(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.gradingQueue(user);
  }

  @Patch('grading/:id')
  grade(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { comment?: string; rubricIds?: string[]; score: number },
  ) {
    return this.platform.gradeSubmission(user, id, body);
  }

  @Get('training')
  training(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: { kind?: string },
  ) {
    return this.platform.listTeacherTraining(user, query.kind);
  }

  @Post('training/:id/enroll')
  enrollTraining(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.enrollTraining(user, id);
  }

  @Delete('training/:id/enroll')
  cancelTraining(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.cancelTraining(user, id);
  }
}
