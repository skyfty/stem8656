import type { FastifyReply, FastifyRequest } from 'fastify';

import type { AuthenticatedUser } from '../platform/platform.types';
import type { CoursewareQuery } from './courseware.types';

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';

import { CurrentUser, Public } from '../common/auth.decorators';
import { CoursewareService } from './courseware.service';

@Controller()
export class CoursewareController {
  constructor(private readonly courseware: CoursewareService) {}

  @Post('teacher/courses/:id/resources/link')
  addLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') courseId: string,
    @Body()
    body: { kind?: string; title: string; url: string },
  ) {
    return this.courseware.addLink(user, courseId, body);
  }

  @Get('teacher/courses/:id/authorizations')
  courseAuthorizations(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.courseware.courseAuthorizations(user, id);
  }

  @Put('student/courses/:id/progress')
  courseProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { percent: number },
  ) {
    return this.courseware.updateProgress(user, id, body.percent);
  }

  @Post('teacher/sections/:id/courses')
  createCourse(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') sectionId: string,
    @Body() body: { description?: string; title: string },
  ) {
    return this.courseware.createCourse(user, sectionId, body);
  }

  @Post('teacher/coursewares/:id/sections')
  createSection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { title: string },
  ) {
    return this.courseware.createSection(user, id, body.title);
  }

  @Post('teacher/coursewares')
  createTeacher(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      courseType?: string;
      description?: string;
      details?: string;
      examCategory?: string;
      level?: string;
      subject: string;
      tags?: string[];
      title: string;
      visibility?: string;
    },
  ) {
    return this.courseware.create(user, body);
  }

  @Delete('teacher/courses/:id')
  deleteCourse(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.courseware.deleteCourse(user, id);
  }

  @Delete('teacher/resources/:id')
  deleteResource(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.courseware.deleteResource(user, id);
  }

  @Delete('teacher/sections/:id')
  deleteSection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.courseware.deleteSection(user, id);
  }

  @Delete('teacher/slides/:id')
  deleteSlide(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.courseware.deleteSlide(user, id);
  }

  @Delete('teacher/coursewares/:id')
  deleteTeacher(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.courseware.deleteCourseware(user, id);
  }

  @Put('student/coursewares/:id/favorite')
  favoriteStudent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { favorite: boolean },
  ) {
    return this.courseware.setFavorite(user, id, body.favorite);
  }

  @Put('teacher/coursewares/:id/favorite')
  favoriteTeacher(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { favorite: boolean },
  ) {
    return this.courseware.setFavorite(user, id, body.favorite);
  }

  @Get('student/coursewares/:id')
  getStudent(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.courseware.studentDetail(user, id);
  }

  @Get('teacher/coursewares/:id')
  getTeacher(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.courseware.teacherDetail(user, id);
  }

  @Get('admin/coursewares')
  listAdmin(@CurrentUser() user: AuthenticatedUser) {
    return this.courseware.listAdmin(user);
  }

  @Get('student/coursewares')
  listStudent(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: CoursewareQuery,
  ) {
    return this.courseware.listStudent(user, query);
  }

  @Get('teacher/coursewares')
  listTeacher(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: CoursewareQuery,
  ) {
    return this.courseware.listTeacher(user, query);
  }

  @Put('teacher/sections/:id/courses/order')
  orderCourses(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') sectionId: string,
    @Body() body: { ids: string[] },
  ) {
    return this.courseware.orderCourses(user, sectionId, body.ids);
  }

  @Put('teacher/courses/:id/resources/order')
  orderResources(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') courseId: string,
    @Body() body: { ids: string[] },
  ) {
    return this.courseware.orderResources(user, courseId, body.ids);
  }

  @Put('teacher/coursewares/:id/sections/order')
  orderSections(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { ids: string[] },
  ) {
    return this.courseware.orderSections(user, id, body.ids);
  }

  @Put('teacher/coursewares/:id/slides/order')
  orderSlides(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { ids: string[] },
  ) {
    return this.courseware.orderSlides(user, id, body.ids);
  }

  @Post('teacher/resources/:id/replace')
  replaceResource(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() request: FastifyRequest,
  ) {
    return this.courseware.replaceResource(user, id, request);
  }

  @Post('course-resources/:id/access-url')
  resourceAccessUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.courseware.resourceAccessUrl(user, id);
  }

  @Public()
  @Get('courseware-files/:id')
  serveFile(
    @Param('id') id: string,
    @Query('token') token: string,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    return this.courseware.serveFile(id, token, request, reply);
  }

  @Put('teacher/courses/:id/authorizations')
  setCourseAuthorizations(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { studentIds: string[] },
  ) {
    return this.courseware.setCourseAuthorizations(
      user,
      id,
      body.studentIds ?? [],
    );
  }

  @Patch('admin/coursewares/:id/status')
  updateAdminStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.courseware.updateAdminStatus(user, id, body.status);
  }

  @Patch('teacher/courses/:id')
  updateCourse(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { description?: string; title?: string },
  ) {
    return this.courseware.updateCourse(user, id, body);
  }

  @Patch('teacher/resources/:id')
  updateResource(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      kind?: string;
      title?: string;
      url?: string;
    },
  ) {
    return this.courseware.updateResource(user, id, body);
  }

  @Patch('teacher/sections/:id')
  updateSection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { title: string },
  ) {
    return this.courseware.updateSection(user, id, body.title);
  }

  @Patch('teacher/coursewares/:id')
  updateTeacher(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      courseType?: string;
      description?: string;
      details?: string;
      examCategory?: string;
      level?: string;
      subject?: string;
      tags?: string[];
      title?: string;
    },
  ) {
    return this.courseware.update(user, id, body);
  }

  @Post('teacher/coursewares/:id/cover')
  uploadCover(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() request: FastifyRequest,
  ) {
    return this.courseware.uploadCover(user, id, request);
  }

  @Post('teacher/courseware-detail-images')
  uploadDetailImage(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ) {
    return this.courseware.uploadDetailImage(user, request);
  }

  @Post('teacher/courses/:id/resources/upload')
  uploadResource(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') courseId: string,
    @Req() request: FastifyRequest,
  ) {
    return this.courseware.uploadResource(user, courseId, request);
  }

  @Post('teacher/coursewares/:id/slides')
  uploadSlide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() request: FastifyRequest,
  ) {
    return this.courseware.uploadSlide(user, id, request);
  }

  @Patch('teacher/coursewares/:id/visibility')
  visibilityTeacher(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { published?: boolean; visibility?: string },
  ) {
    return this.courseware.updateVisibility(user, id, body);
  }
}
