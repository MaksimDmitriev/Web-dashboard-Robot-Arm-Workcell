import 'reflect-metadata';
import { BadRequestException, Body, Controller, Get, Inject, Injectable, Module, OnModuleDestroy, Post, Query } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaPg } from '@prisma/adapter-pg';
import { parseCrashBatch } from './crash-validation';
import { parseEventBatch } from './event-validation';
import { PrismaClient } from './generated/prisma/client';
import { isUuid } from './report-validation';

const pageSize = 10;

function parseCursor(value: unknown) {
  if (value === '') return undefined;
  const [timestamp, id, extra] = typeof value === 'string' ? value.split(',') : [];
  const occurredAt = new Date(timestamp ?? '');
  if (extra !== undefined || !isUuid(id) || Number.isNaN(occurredAt.getTime()) || occurredAt.toISOString() !== timestamp) {
    throw new BadRequestException('Invalid pagination cursor.');
  }
  return { occurredAt, id };
}

function reportPage<Row extends { occurredAt: Date }>(rows: Row[], getId: (row: Row) => string) {
  const items = rows.slice(0, pageSize);
  const last = items.at(-1);
  const nextCursor = last && rows.length > pageSize ? `${last.occurredAt.toISOString()},${getId(last)}` : null;
  return { items, nextCursor };
}

// One shared database connection pool. Nest closes it when the server stops.
@Injectable()
class DatabaseService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('Set DATABASE_URL, for example by copying .env.example to .env.');
    super({ adapter: new PrismaPg({ connectionString }) });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

// A controller connects HTTP requests to ordinary TypeScript methods.
@Controller('api')
class ReportsController {
  // @Inject names the class explicitly: tsx, which runs the dev server, does not emit the type metadata Nest would need.
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get('crashes')
  async getCrashes(@Query('cursor') cursor: unknown) {
    if (cursor === undefined) return this.db.crash.findMany({ orderBy: { occurredAt: 'desc' } });
    const after = parseCursor(cursor);
    const rows = await this.db.crash.findMany({
      where: after && { OR: [
        { occurredAt: { lt: after.occurredAt } },
        { occurredAt: after.occurredAt, clientReportId: { lt: after.id } },
      ] },
      orderBy: [{ occurredAt: 'desc' }, { clientReportId: 'desc' }],
      take: pageSize + 1,
    });
    return reportPage(rows, (row) => row.clientReportId);
  }

  @Get('events')
  async getEvents(@Query('cursor') cursor: unknown) {
    if (cursor === undefined) return this.db.event.findMany({ orderBy: { occurredAt: 'desc' } });
    const after = parseCursor(cursor);
    const rows = await this.db.event.findMany({
      where: after && { OR: [
        { occurredAt: { lt: after.occurredAt } },
        { occurredAt: after.occurredAt, clientEventId: { lt: after.id } },
      ] },
      orderBy: [{ occurredAt: 'desc' }, { clientEventId: 'desc' }],
      take: pageSize + 1,
    });
    return reportPage(rows, (row) => row.clientEventId);
  }

  @Post('events')
  async addEvents(@Body() body: unknown) {
    const events = parseEventBatch(body);
    const { count } = await this.db.event.createMany({ data: events, skipDuplicates: true });
    return { saved: count, skipped: events.length - count };
  }

  @Post('crashes')
  async addCrashes(@Body() body: unknown) {
    // Browser checks help users; server checks also protect the API itself.
    const crashes = parseCrashBatch(body);
    // A crash whose clientReportId is already stored is skipped, so the app can safely send a batch again.
    const { count } = await this.db.crash.createMany({ data: crashes, skipDuplicates: true });
    return { saved: count, skipped: crashes.length - count };
  }
}

// The module tells Nest which controller and services belong to this small application.
@Module({ controllers: [ReportsController], providers: [DatabaseService] })
class AppModule {}

async function start() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const port = process.env.PORT ?? 3001;
  // 0.0.0.0 accepts connections from every device on the home network, such as the phone sending crashes.
  // The router keeps the internet out; see "Who can reach it" in the README.
  await app.listen(port, '0.0.0.0');
  console.log(`API listening on port ${port} for this computer and the home network, for example http://127.0.0.1:${port}`);
}

start().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
