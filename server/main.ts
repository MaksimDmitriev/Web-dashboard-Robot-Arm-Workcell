import 'reflect-metadata';
import { Body, Controller, Get, Inject, Injectable, Module, OnModuleDestroy, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaPg } from '@prisma/adapter-pg';
import { parseCrashBatch } from './crash-validation';
import { parseEventBatch } from './event-validation';
import { PrismaClient } from './generated/prisma/client';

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
  getCrashes() {
    return this.db.crash.findMany({ orderBy: { occurredAt: 'desc' } });
  }

  @Get('events')
  getEvents() {
    return this.db.event.findMany({ orderBy: { occurredAt: 'desc' } });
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
