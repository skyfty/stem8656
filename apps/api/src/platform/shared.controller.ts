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
  StreamableFile,
} from '@nestjs/common';

import { CurrentUser } from '../common/auth.decorators';
import { Public } from '../common/auth.decorators';
import { PlatformService } from './platform.service';
import type { AuthenticatedUser } from './platform.types';

@Controller()
export class SharedController {
  constructor(private readonly platform: PlatformService) {}

  @Post('editor-sessions')
  editorSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      action?: 'edit' | 'run';
      attemptId?: string;
      kind: string;
      practiceAttemptId?: string;
      practiceQuestionId?: string;
      projectId?: string;
    },
  ) {
    return this.platform.createEditorSession(user, body);
  }

  @Public()
  @Post('editor-sessions/exchange')
  exchangeEditorSession(@Body() body: { ticket: string }) {
    return this.platform.exchangeEditorSession(body.ticket ?? '');
  }

  @Get('projects')
  projects(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: { kind?: string; scope?: string },
  ) {
    return this.platform.listProjects(user, query);
  }

  @Get('projects/:id')
  project(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.platform.getProject(user, id);
  }

  @Post('projects')
  createProject(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      attemptId?: string;
      content: Record<string, unknown>;
      kind: string;
      name: string;
      practiceAttemptId?: string;
      practiceQuestionId?: string;
    },
  ) {
    return this.platform.createProject(user, body);
  }

  @Put('projects/:id')
  updateProject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      content: Record<string, unknown>;
      name: string;
      revision: number;
    },
  ) {
    return this.platform.updateProject(user, id, body);
  }

  @Delete('projects/:id')
  deleteProject(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.platform.deleteProject(user, id);
  }

  @Post('judge/run')
  runCode(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      code: string;
      compilerArgs?: string;
      executionArgs?: string;
      language: string;
      stdin?: string;
    },
  ) {
    return this.platform.runCode(user, body);
  }

  @Post('files')
  saveFile(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: { contentBase64: string; fileName: string; mimeType?: string },
  ) {
    return this.platform.saveUpload(user, body);
  }

  @Get('files/:id')
  async file(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const asset = await this.platform.readStoredFile(user, id);
    return new StreamableFile(asset.buffer, {
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(asset.name)}`,
      length: asset.buffer.length,
      type: asset.mimeType,
    });
  }
}
