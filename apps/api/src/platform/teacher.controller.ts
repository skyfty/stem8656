import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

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

  @Post('courses')
  createCourse(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      content?: string;
      description?: string;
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

  @Get('question-bank')
  questions(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.listTeacherQuestions(user);
  }

  @Post('question-bank')
  createQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      answer: unknown;
      content: string;
      difficulty?: string;
      explanation?: string;
      options?: string[];
      subject: string;
      title: string;
      type: string;
    },
  ) {
    return this.platform.createQuestion(user, body);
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
    return this.platform.gradeSubmission(user, id, body);
  }
}
