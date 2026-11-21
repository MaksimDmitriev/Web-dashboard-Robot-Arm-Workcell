import type { Prisma } from './generated/prisma/client';
import { isObject, isTimestamp, isUuid, parseBatch } from './report-validation';

export function parseEventBatch(body: unknown) {
  return parseBatch(body, 'events', 10, parseEvent);
}

function parseEvent(item: unknown, path: string, problems: string[]): Prisma.EventCreateManyInput | undefined {
  if (!isObject(item)) {
    problems.push(`${path} must be a JSON object.`);
    return;
  }
  const { clientEventId, occurredAt, event, params } = item;
  const validId = isUuid(clientEventId);
  const validTime = isTimestamp(occurredAt);
  const validName = typeof event === 'string' && event.trim().length > 0 && event.length <= 255;
  // The HTTP JSON parser has already decoded the values. Only the top-level shape is fixed.
  const validParams = isObject(params);
  if (!validId) problems.push(`${path}.clientEventId must be a UUID.`);
  if (!validTime) problems.push(`${path}.occurredAt must be an ISO 8601 date and time with a time zone.`);
  if (!validName) problems.push(`${path}.event must be text of 1–255 characters.`);
  if (!validParams) problems.push(`${path}.params must be a JSON object.`);
  if (validId && validTime && validName && validParams) {
    return { clientEventId, occurredAt: new Date(occurredAt), event, params: params as Prisma.InputJsonObject };
  }
}
