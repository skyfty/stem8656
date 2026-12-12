import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

import { AuthController, SessionController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthGuard } from './common/auth.guard';
import { CoursewareModule } from './courseware/courseware.module';
import { AdminController } from './platform/admin.controller';
import { PlatformService } from './platform/platform.service';
import { SharedController } from './platform/shared.controller';
import { StudentController } from './platform/student.controller';
import { TeacherController } from './platform/teacher.controller';
import { PrismaService } from './prisma.service';
import { AdminQuestionBankController } from './question-bank/admin-question-bank.controller';
import { QuestionBankService } from './question-bank/question-bank.service';
import { StudentQuestionBankController } from './question-bank/student-question-bank.controller';
import { TeacherQuestionBankController } from './question-bank/teacher-question-bank.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: ['.env.local', '.env', '../../.env'],
      isGlobal: true,
    }),
    JwtModule.register({
      global: true,
      secret:
        process.env.JWT_SECRET ?? 'stem86-demo-secret-change-before-production',
      signOptions: { expiresIn: '7d' },
    }),
    CoursewareModule,
  ],
  controllers: [
    AdminController,
    AuthController,
    SessionController,
    SharedController,
    StudentController,
    TeacherController,
    AdminQuestionBankController,
    StudentQuestionBankController,
    TeacherQuestionBankController,
  ],
  providers: [
    AuthService,
    PlatformService,
    PrismaService,
    QuestionBankService,
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}
