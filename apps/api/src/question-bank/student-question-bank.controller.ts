import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';

import { CurrentUser } from '../common/auth.decorators';
import type { AuthenticatedUser } from '../platform/platform.types';
import { QuestionBankService } from './question-bank.service';

@Controller('student/question-bank')
export class StudentQuestionBankController {
  constructor(private readonly bank: QuestionBankService) {}

  @Get('meta')
  meta(@CurrentUser() user: AuthenticatedUser) {
    return this.bank.meta(user, 'STUDENT');
  }

  @Get('categories')
  categories(@CurrentUser() user: AuthenticatedUser) {
    return this.bank.categories(user);
  }

  @Get('packages')
  packages(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.listPackages(user, 'STUDENT', query);
  }

  @Get('packages/:id')
  packageDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.bank.packageDetail(user, 'STUDENT', id);
  }

  @Get('workbooks/:id')
  workbookDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.bank.workbookDetail(user, 'STUDENT', id);
  }

  @Post('workbooks/:id/attempts')
  startAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { fresh?: boolean },
  ) {
    return this.bank.startAttempt(user, id, body);
  }

  @Get('attempts/:id')
  attempt(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.bank.getAttempt(user, id);
  }

  @Get('workbooks/:id/history')
  history(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.bank.attemptHistory(user, id);
  }

  @Post('attempts/:id/answers')
  answer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { answer?: unknown; questionId?: string },
  ) {
    return this.bank.answerAttempt(user, id, body);
  }

  @Post('attempts/:id/programming/:questionId')
  submitProgramming(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('questionId') questionId: string,
  ) {
    return this.bank.submitProgrammingAnswer(user, id, questionId);
  }
}
