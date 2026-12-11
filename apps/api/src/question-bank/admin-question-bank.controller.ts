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

@Controller('admin/question-bank')
export class AdminQuestionBankController {
  constructor(private readonly bank: QuestionBankService) {}

  @Get('meta')
  meta(@CurrentUser() user: AuthenticatedUser) {
    return this.bank.meta(user, 'ADMIN');
  }

  @Get('categories')
  categories(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: { includeArchived?: string },
  ) {
    return this.bank.categories(user, query.includeArchived === '1');
  }

  @Post('categories')
  createCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Parameters<QuestionBankService['createCategory']>[1],
  ) {
    return this.bank.createCategory(user, body);
  }

  @Patch('categories/:id')
  updateCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['updateCategory']>[2],
  ) {
    return this.bank.updateCategory(user, id, body);
  }

  @Delete('categories/:id')
  archiveCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.bank.archiveCategory(user, id);
  }

  @Get('packages')
  packages(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.listPackages(user, 'ADMIN', query);
  }

  @Post('packages')
  createPackage(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Parameters<QuestionBankService['createPackage']>[2],
  ) {
    return this.bank.createPackage(user, 'ADMIN', body);
  }

  @Get('packages/:id')
  packageDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.packageDetail(user, 'ADMIN', id, query);
  }

  @Patch('packages/:id')
  updatePackage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['updatePackage']>[3],
  ) {
    return this.bank.updatePackage(user, 'ADMIN', id, body);
  }

  @Delete('packages/:id')
  archivePackage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.bank.archivePackage(user, 'ADMIN', id);
  }

  @Post('packages/:id/workbooks')
  createWorkbook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['createWorkbook']>[3],
  ) {
    return this.bank.createWorkbook(user, 'ADMIN', id, body);
  }

  @Put('packages/:id/workbooks/order')
  reorderWorkbooks(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { workbookIds?: string[] },
  ) {
    return this.bank.reorderWorkbooks(
      user,
      'ADMIN',
      id,
      body.workbookIds ?? [],
    );
  }

  @Get('workbooks/:id')
  workbookDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.workbookDetail(user, 'ADMIN', id, query);
  }

  @Patch('workbooks/:id')
  updateWorkbook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['updateWorkbook']>[3],
  ) {
    return this.bank.updateWorkbook(user, 'ADMIN', id, body);
  }

  @Delete('workbooks/:id')
  archiveWorkbook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.bank.archiveWorkbook(user, 'ADMIN', id);
  }

  @Put('workbooks/:id/questions')
  setWorkbookQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { questionIds?: string[] },
  ) {
    return this.bank.setWorkbookItems(
      user,
      'ADMIN',
      id,
      body.questionIds ?? [],
    );
  }

  @Get('questions')
  questions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.listQuestions(user, 'ADMIN', query);
  }

  @Post('questions')
  createQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Parameters<QuestionBankService['createQuestion']>[2],
  ) {
    return this.bank.createQuestion(user, 'ADMIN', body);
  }

  @Patch('questions/:id')
  updateQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Parameters<QuestionBankService['updateQuestion']>[3],
  ) {
    return this.bank.updateQuestion(user, 'ADMIN', id, body);
  }

  @Delete('questions/:id')
  archiveQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.bank.archiveQuestion(user, 'ADMIN', id);
  }

  @Get('grants')
  grants(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, string>,
  ) {
    return this.bank.listGrants(user, 'ADMIN', query);
  }

  @Post('grants')
  grant(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Parameters<QuestionBankService['grantPackage']>[2],
  ) {
    return this.bank.grantPackage(user, 'ADMIN', body);
  }

  @Delete('grants/:id')
  revokeGrant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.bank.revokeGrant(user, 'ADMIN', id);
  }
}
