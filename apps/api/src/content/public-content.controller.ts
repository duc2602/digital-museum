import { Controller, Get, Param, Query, Req, Res, UseInterceptors } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiEnvelopeInterceptor } from '../common/api-envelope.interceptor.js';
import { ContentService } from './content.service.js';
import { BadRequestException } from '@nestjs/common';
import { sendBinary } from '../common/binary-response.js';
import { asRequestBody, assertAllowedKeys, optionalString, requiredUuid } from '../common/request-validation.js';
import { localeOf } from '../common/museum-metadata.js';

@Controller('public')
@UseInterceptors(ApiEnvelopeInterceptor)
export class PublicContentController {
  constructor(private readonly content: ContentService) {}
  @Get('artifacts') search(@Query() value: unknown) {
    const body = asRequestBody(value); assertAllowedKeys(body, ['q','locale','type','period','yearFrom','yearTo','collectionId']);
    const q = optionalString(body, 'q', 100) ?? ''; const locale = localeOf(body.locale);
    const type = optionalString(body, 'type', 300); const period = optionalString(body, 'period', 300);
    const collection = optionalString(body, 'collectionId', 36); const collectionId = collection ? requiredUuid(collection, 'collectionId') : undefined;
    const year = (key: string) => { if (body[key] === undefined || body[key] === '') return undefined; const n = Number(body[key]); if (!Number.isInteger(n) || n < -10000 || n > 2100) throw new BadRequestException('Invalid year'); return n; };
    const yearFrom = year('yearFrom'); const yearTo = year('yearTo');
    if (yearFrom !== undefined && yearTo !== undefined && yearFrom > yearTo) throw new BadRequestException('Invalid year range');
    return this.content.publicSearch(q, { locale, type, period, collectionId, yearFrom, yearTo });
  }
  @Get('artifacts/:artifactId') detail(@Param('artifactId') artifactId: string, @Query('locale') locale: unknown, @Query('channel') channel: string) { return this.content.publicArtifact(artifactId, localeOf(locale), channel === 'display' ? 'DISPLAY' : 'VIEW'); }
  @Get('qr/:token') resolveQr(@Param('token') token: string, @Query('locale') locale: unknown) { return this.content.resolveQr(token, localeOf(locale)); }
  @Get('qr/:token/image')
  async image(@Param('token') token: string, @Res() response: Response) {
    response.type('image/svg+xml').setHeader('Content-Disposition', 'attachment; filename="museum-qr.svg"');
    response.send(await this.content.qrImage(token));
  }
  @Get('media/:mediaId')
  async media(@Param('mediaId') id: string, @Req() request: Request, @Res() response: Response) {
    const image = await this.content.readMedia(id);
    if(image.externalUrl){response.setHeader('Cache-Control','no-store');response.redirect(302,image.externalUrl);return;}
    sendBinary(request, response, image.bytes, image.mime);
  }
}
