import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermissions } from '../auth/require-permissions.decorator.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { ApiEnvelopeInterceptor } from '../common/api-envelope.interceptor.js';
import { NoStoreInterceptor } from '../common/no-store.interceptor.js';
import { MuseumService } from './museum.service.js';

@Controller()
@UseGuards(SessionGuard,PermissionsGuard)
@UseInterceptors(ApiEnvelopeInterceptor,NoStoreInterceptor)
export class MuseumController {
  constructor(private readonly museum: MuseumService) {}
  @Get('settings') @RequirePermissions('system:configure') settings(){return this.museum.settings()}
  @Patch('settings') @RequirePermissions('system:configure') saveSettings(@Body() body:unknown,@CurrentUser() actor:AuthPrincipal){return this.museum.saveSettings(body,actor)}
  @Get('resources') @RequirePermissions('artifact:read') resources(@Query() query: unknown) { return this.museum.resources(query); }
  @Post('resources/external-video') @RequirePermissions('media:write') externalVideo(@Body() body:unknown,@CurrentUser() actor:AuthPrincipal){return this.museum.externalVideo(body,actor)}
  @Patch('resources/:id') @RequirePermissions('media:write') updateResource(@Param('id') id: string,@Body() body: unknown,@CurrentUser() actor: AuthPrincipal) { return this.museum.updateResource(id,body,actor); }
  @Delete('resources/:id') @RequirePermissions('media:write') removeResource(@Param('id') id:string,@Body() body:unknown,@CurrentUser() actor:AuthPrincipal){return this.museum.removeResource(id,body,actor)}
  @Get('collections') @RequirePermissions('artifact:read') collections() { return this.museum.collections(); }
  @Post('collections') @RequirePermissions('artifact:write') createCollection(@Body() body: unknown,@CurrentUser() actor: AuthPrincipal) { return this.museum.saveCollection(null,body,actor); }
  @Patch('collections/:id') @RequirePermissions('artifact:write') updateCollection(@Param('id') id: string,@Body() body: unknown,@CurrentUser() actor: AuthPrincipal) { return this.museum.saveCollection(id,body,actor); }
  @Post('collections/:id/:action') collectionAction(@Param('id') id: string,@Param('action') action: string,@Body() body: unknown,@CurrentUser() actor: AuthPrincipal) { return this.museum.collectionAction(id,action,body,actor); }
  @Post('imports/artifacts/preview') @RequirePermissions('artifact:write') previewCsv(@Body() body: unknown,@CurrentUser() actor: AuthPrincipal) { return this.museum.importCsv(body,actor,false); }
  @Post('imports/artifacts/commit') @RequirePermissions('artifact:write') commitCsv(@Body() body: unknown,@CurrentUser() actor: AuthPrincipal) { return this.museum.importCsv(body,actor,true); }
  @Get('reports') reports(@Query('days') days: string | undefined,@CurrentUser() actor: AuthPrincipal) { return this.museum.reports(days,actor); }
}

@Controller('public/collections')
@UseInterceptors(ApiEnvelopeInterceptor)
export class PublicCollectionsController {
  constructor(private readonly museum: MuseumService) {}
  @Get() collections(@Query('locale') locale: unknown) { return this.museum.collections(true,locale); }
}

@Controller('public/settings')
@UseInterceptors(ApiEnvelopeInterceptor)
export class PublicSettingsController{
  constructor(private readonly museum:MuseumService){}
  @Get() settings(){return this.museum.settings()}
}
