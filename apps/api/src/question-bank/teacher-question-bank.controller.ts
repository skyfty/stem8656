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
} from '@nestjs/common';

import { CurrentUser } from '../common/auth.decorators';
import type { AuthenticatedUser } from '../platform/platform.types';
import { QuestionBankService } from './question-bank.service';

@Controller('teacher/question-bank')
export class TeacherQuestionBankController {
  constructor(private readonly bank: QuestionBankService) {}

  @Get('meta')
  meta(@CurrentUser() user: AuthenticatedUser) {
    return this.bank.meta(user, 'TEACHER');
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
    return this.bank.listPackages(user, 'TEACHER', query);
  }

  @Post('packages')
  createPackage(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Parameters<QuestionBankService['createPackage']>[2],
  ) {
    return this.bank.createPackage(user, 'TEACHER', body);
  }

  @Get('packages/:id')
  packageDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.packageDetail(user, 'TEACHER', id, query);
  }

  @Patch('packages/:id')
  updatePackage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['updatePackage']>[3],
  ) {
    return this.bank.updatePackage(user, 'TEACHER', id, body);
  }

  @Delete('packages/:id')
  archivePackage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: { tenantId?: string },
  ) {
    return this.bank.archivePackage(user, 'TEACHER', id, query.tenantId);
  }

  @Post('packages/:id/workbooks')
  createWorkbook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['createWorkbook']>[3],
  ) {
    return this.bank.createWorkbook(user, 'TEACHER', id, body);
  }

  @Put('packages/:id/workbooks/order')
  reorderWorkbooks(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { tenantId?: string; workbookIds?: string[] },
  ) {
    return this.bank.reorderWorkbooks(
      user,
      'TEACHER',
      id,
      body.workbookIds ?? [],
      body.tenantId,
    );
  }

  @Get('workbooks/:id')
  workbookDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.workbookDetail(user, 'TEACHER', id, query);
  }

  @Patch('workbooks/:id')
  updateWorkbook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['updateWorkbook']>[3],
  ) {
    return this.bank.updateWorkbook(user, 'TEACHER', id, body);
  }

  @Delete('workbooks/:id')
  archiveWorkbook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: { tenantId?: string },
  ) {
    return this.bank.archiveWorkbook(user, 'TEACHER', id, query.tenantId);
  }

  @Put('workbooks/:id/questions')
  setWorkbookQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { questionIds?: string[]; tenantId?: string },
  ) {
    return this.bank.setWorkbookItems(
      user,
      'TEACHER',
      id,
      body.questionIds ?? [],
      body.tenantId,
    );
  }

  @Get('questions')
  questions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.listQuestions(user, 'TEACHER', query);
  }

  @Post('questions')
  createQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Parameters<QuestionBankService['createQuestion']>[2],
  ) {
    return this.bank.createQuestion(user, 'TEACHER', body);
  }

  @Patch('questions/:id')
  updateQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['updateQuestion']>[3],
  ) {
    return this.bank.updateQuestion(user, 'TEACHER', id, body);
  }

  @Delete('questions/:id')
  archiveQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: { tenantId?: string },
  ) {
    return this.bank.archiveQuestion(user, 'TEACHER', id, query.tenantId);
  }

  @Get('grants')
  grants(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.listGrants(user, 'TEACHER', query);
  }

  @Post('grants')
  grant(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Parameters<QuestionBankService['grantPackage']>[2],
  ) {
    return this.bank.grantPackage(user, 'TEACHER', body);
  }

  @Delete('grants/:id')
  revokeGrant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: { tenantId?: string },
  ) {
    return this.bank.revokeGrant(user, 'TEACHER', id, query.tenantId);
  }
}
