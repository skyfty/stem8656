/* eslint-disable @typescript-eslint/no-extraneous-class */
import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma.service';
import { CoursewareController } from './courseware.controller';
import { CoursewareService } from './courseware.service';

@Module({
  controllers: [CoursewareController],
  exports: [CoursewareService],
  providers: [CoursewareService, PrismaService],
})
export class CoursewareModule {}
