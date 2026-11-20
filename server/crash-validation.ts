import { BadRequestException } from '@nestjs/common';

// Checks the body of POST /api/crashes. The mobile app sends 1–10 crashes per request.
// If any crash breaks a rule, the whole batch is rejected, so the app can be fixed and send it again.

export const MAX_CRASHES_PER_REQUEST = 10;

// Keep these equal to the column lengths in prisma/schema.prisma and the mobile app's shared CrashReport.
const MAX_LENGTHS = {
  appId: 255,
  appVersion: 50,
  deviceModel: 100,
  osVersion: 50,
  thread: 255,
  stackTrace: 5000,
} as const;
const PLATFORMS = ['Android', 'iOS'] as const;
const BUILD_TYPES = ['debug', 'release'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// ISO 8601 with a time zone, for example 2026-11-19T01:10:14.123Z or 2026-11-19T09:10:14+08:00.
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export type NewCrash = {
  clientReportId: string;
  platform: (typeof PLATFORMS)[number];
  appId: string;
  appVersion: string;
  buildType: (typeof BUILD_TYPES)[number];
  deviceModel: string;
  osVersion: string;
  thread: string;
  stackTrace: string;
  occurredAt: Date;
};

/** Returns the crashes in `body`, or throws 400 with every problem found. */
export function parseCrashBatch(body: unknown): NewCrash[] {
  if (!Array.isArray(body) || body.length === 0 || body.length > MAX_CRASHES_PER_REQUEST) {
    throw new BadRequestException(`Send a JSON array of 1–${MAX_CRASHES_PER_REQUEST} crashes.`);
  }
  const problems: string[] = [];
  const crashes = body.map((item: unknown, index) => parseCrash(item, `crashes[${index}]`, problems));
  if (problems.length > 0) throw new BadRequestException(problems);
  return crashes as NewCrash[];
}

function parseCrash(item: unknown, at: string, problems: string[]): NewCrash | undefined {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    problems.push(`${at} must be a JSON object.`);
    return undefined;
  }
  const crash = item as Record<string, unknown>;
  const problemCount = problems.length;
  const problem = (field: string, rule: string) => problems.push(`${at}.${field} ${rule}`);

  if (typeof crash.clientReportId !== 'string' || !UUID.test(crash.clientReportId)) {
    problem('clientReportId', 'must be a UUID.');
  }
  if (!PLATFORMS.includes(crash.platform as never)) problem('platform', `must be ${PLATFORMS.join(' or ')}.`);
  if (!BUILD_TYPES.includes(crash.buildType as never)) problem('buildType', `must be ${BUILD_TYPES.join(' or ')}.`);
  for (const [field, maxLength] of Object.entries(MAX_LENGTHS)) {
    const value = crash[field];
    if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
      problem(field, `must be text of 1–${maxLength} characters.`);
    }
  }
  const occurredAt = crash.occurredAt;
  if (typeof occurredAt !== 'string' || !ISO_DATE_TIME.test(occurredAt) || Number.isNaN(Date.parse(occurredAt))) {
    problem('occurredAt', 'must be an ISO 8601 date and time with a time zone, for example 2026-11-19T01:10:14.123Z.');
  }
  if (problems.length > problemCount) return undefined;

  // Copy only the known fields, so unknown ones never reach the database.
  return {
    clientReportId: crash.clientReportId as string,
    platform: crash.platform as NewCrash['platform'],
    appId: crash.appId as string,
    appVersion: crash.appVersion as string,
    buildType: crash.buildType as NewCrash['buildType'],
    deviceModel: crash.deviceModel as string,
    osVersion: crash.osVersion as string,
    thread: crash.thread as string,
    stackTrace: crash.stackTrace as string,
    occurredAt: new Date(occurredAt as string),
  };
}
