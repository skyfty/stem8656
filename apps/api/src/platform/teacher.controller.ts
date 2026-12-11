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

  @Get('courses')
  courses(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.listTeacherCourses(user);
  }

  @Get('resources')
  resources(
    @CurrentUser() user: AuthenticatedUser,
    @Query()
    query: {
      competition?: string;
      favorite?: string;
      keyword?: string;
      page?: string;
      pageSize?: string;
      scope?: string;
      subject?: string;
      type?: string;
      visibility?: string;
    },
  ) {
    return this.platform.listTeacherResources(user, query);
  }

  @Get('resources/:id')
  resource(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.teacherResourceDetail(user, id);
  }

  @Patch('resources/:id')
  updateResource(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      courseType?: string;
      description?: string;
      examCategory?: string;
      level?: string;
      subject?: string;
      tags?: string[];
      title?: string;
    },
  ) {
    return this.platform.updateTeacherResource(user, id, body);
  }

  @Delete('resources/:id')
  deleteResource(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.deleteTeacherResource(user, id);
  }

  @Patch('resources/:id/favorite')
  favorite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.toggleCourseFavorite(user, id);
  }

  @Post('courses')
  createCourse(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      content?: string;
      courseType?: string;
      description?: string;
      examCategory?: string;
      level?: string;
      tags?: string[];
      subject: string;
      title: string;
      visibility?: string;
    },
  ) {
    return this.platform.createCourse(user, body);
  }

  @Patch('courses/:id/publish')
  publishCourse(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { published: boolean },
  ) {
    return this.platform.publishCourse(user, id, body.published);
  }

  @Post('courses/:id/lessons')
  addLesson(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      content?: string;
      resourceType?: string;
      resourceUrl?: string;
      title: string;
    },
  ) {
    return this.platform.addLesson(user, id, body);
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

  @Post('classes')
  createClass(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { name: string },
  ) {
    return this.platform.createClass(user, body);
  }

  @Get('grading')
  grading(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.gradingQueue(user);
  }

  @Patch('grading/:id')
  grade(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { comment?: string; score: number },
  ) {
    return this.platform.gradeSubmission(user, id, {
      comment: body.comment,
      rubricIds: (body as { rubricIds?: string[] }).rubricIds,
      score: body.score,
    });
  }

  @Get('authorizations')
  authorizations(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.listAuthorizations(user);
  }

  @Post('authorizations')
  authorize(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      courseIds?: string[];
      studentIds: string[];
    },
  ) {
    return this.platform.grantAuthorizations(user, body);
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
