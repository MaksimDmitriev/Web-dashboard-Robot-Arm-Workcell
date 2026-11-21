import { BadRequestException } from '@nestjs/common';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE_TIME.test(value) && !Number.isNaN(Date.parse(value));
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseBatch<T>(
  body: unknown, name: string, limit: number, parseItem: (item: unknown, path: string, problems: string[]) => T | undefined,
): T[] {
  if (!Array.isArray(body) || body.length === 0 || body.length > limit) {
    throw new BadRequestException(`Send a JSON array of 1–${limit} ${name}.`);
  }
  const problems: string[] = [];
  const items = body.map((item: unknown, index) => parseItem(item, `${name}[${index}]`, problems));
  if (problems.length > 0) throw new BadRequestException(problems);
  return items.filter((item) => item !== undefined);
}
