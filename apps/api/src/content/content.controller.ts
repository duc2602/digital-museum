import { Body, Controller, Get, Param, Patch, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import type { Request, Response } from 'express';
import { sendBinary } from '../common/binary-response.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/require-permissions.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { ApiEnvelopeInterceptor } from '../common/api-envelope.interceptor.js';
import { NoStoreInterceptor } from '../common/no-store.interceptor.js';
import { ContentService } from './content.service.js';

@Controller()
@UseGuards(SessionGuard, PermissionsGuard)
@UseInterceptors(ApiEnvelopeInterceptor, NoStoreInterceptor)
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @Get('artifacts/:artifactId/content')
  @RequirePermissions('artifact:read')
  workspace(@Param('artifactId') id: string, @CurrentUser() user: AuthPrincipal) {
    return this.content.workspace(id, user);
  }

  @Patch('artifacts/:artifactId/assignment')
  @RequirePermissions('user:manage')
  assign(@Param('artifactId') id: string, @Body() body: unknown, @CurrentUser() user: AuthPrincipal) {
    return this.content.assign(id, body, user);
  }

  @Get('media/:mediaId/preview')
  @RequirePermissions('artifact:read')
  async preview(@Param('mediaId') id: string, @CurrentUser() user: AuthPrincipal, @Req() request: Request, @Res() response: Response) {
    const image = await this.content.readMedia(id, user);
    if(image.externalUrl){response.setHeader('Cache-Control','no-store');response.redirect(302,image.externalUrl);return;}
    sendBinary(request, response, image.bytes, image.mime);
  }

  @Patch('revisions/:revisionId')
  @RequirePermissions('workflow:submit')
  updateRevision(@Param('revisionId') id: string, @Body() body: unknown, @CurrentUser() user: AuthPrincipal) {
    return this.content.updateRevision(id, body, user);
  }

  @Post('artifacts/:artifactId/media/upload-sessions')
  @RequirePermissions('media:write')
  createUpload(@Param('artifactId') artifactId: string, @Body() body: unknown, @CurrentUser() user: AuthPrincipal) {
    return this.content.createUpload(artifactId, body, user);
  }

  @Post('media/upload-sessions/:sessionId/finalize')
  @RequirePermissions('media:write')
  finalizeUpload(@Param('sessionId') sessionId: string, @CurrentUser() user: AuthPrincipal) {
    return this.content.finalizeUpload(sessionId, user);
  }

  @Post('artifacts/:artifactId/revisions')
  @RequirePermissions('workflow:submit')
  createRevision(@Param('artifactId') artifactId: string, @Body() body: unknown, @CurrentUser() user: AuthPrincipal) {
    return this.content.createRevision(artifactId, body, user);
  }

  @Post('revisions/:revisionId/:action')
  transition(@Param('revisionId') revisionId: string, @Param('action') action: string, @Body() body: unknown, @CurrentUser() user: AuthPrincipal) {
    return this.content.transition(revisionId, action, body, user);
  }

  @Post('artifacts/:artifactId/qr')
  @RequirePermissions('publication:write')
  createQr(@Param('artifactId') artifactId: string, @CurrentUser() user: AuthPrincipal) {
    return this.content.createQr(artifactId, user);
  }
}
