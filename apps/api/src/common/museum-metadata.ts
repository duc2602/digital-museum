import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { asRequestBody, assertAllowedKeys, optionalString } from './request-validation.js';

const textFields = ['artifactType','period','event','location','material','dimensions','provenance','historicalFigure','unit'] as const;
export function parseMetadata(value: unknown): Prisma.InputJsonObject {
  if (value === undefined) return {};
  const body = asRequestBody(value);
  assertAllowedKeys(body, [...textFields, 'yearFrom', 'yearTo']);
  const result: Record<string,string | number> = {};
  for (const key of textFields) { const text = optionalString(body, key, key === 'provenance' ? 2000 : 300); if (text !== undefined) result[key] = text; }
  for (const key of ['yearFrom','yearTo']) {
    if (body[key] !== undefined && body[key] !== null && body[key] !== '') {
      if (typeof body[key] !== 'number' || !Number.isInteger(body[key]) || body[key] < -10000 || body[key] > 2100) throw new BadRequestException(`${key} must be an integer between -10000 and 2100`);
      result[key] = body[key];
    }
  }
  if (typeof result.yearFrom === 'number' && typeof result.yearTo === 'number' && result.yearFrom > result.yearTo) throw new BadRequestException('yearFrom must not exceed yearTo');
  if(typeof result.yearFrom==='number'&&result.yearTo===undefined)result.yearTo=result.yearFrom;
  if(typeof result.yearTo==='number'&&result.yearFrom===undefined)result.yearFrom=result.yearTo;
  return result;
}

export function localeOf(value: unknown): 'vi' | 'en' {
  if (value === undefined || value === 'vi') return 'vi';
  if (value === 'en') return 'en';
  throw new BadRequestException('locale must be vi or en');
}
