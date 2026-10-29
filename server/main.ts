import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { BadRequestException, Body, Controller, Get, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { commands, crashes } from './sample-data';

// A controller connects HTTP requests to ordinary TypeScript methods.
@Controller('api')
class ReportsController {
  @Get('crashes')
  getCrashes() {
    return crashes;
  }

  @Get('commands')
  getCommands() {
    return commands;
  }

  @Post('crashes')
  addCrash(@Body() body: unknown) {
    // Browser checks help users; server checks also protect the API itself.
    if (typeof body !== 'object' || body === null) {
      throw new BadRequestException('Send a JSON object.');
    }
    const { platform, message, stackTrace } = body as Record<string, unknown>;
    if (platform !== 'Android' && platform !== 'iOS') {
      throw new BadRequestException('Platform must be Android or iOS.');
    }
    if (typeof message !== 'string' || !message.trim() || message.length > 200) {
      throw new BadRequestException('Message must contain 1–200 characters.');
    }
    if (typeof stackTrace !== 'string' || stackTrace.length > 5000) {
      throw new BadRequestException('Stack trace must be text, up to 5,000 characters.');
    }
    const crash = {
      id: randomUUID(), platform, message: message.trim(),
      stackTrace: stackTrace.trim(), createdAt: new Date().toISOString(),
    };
    crashes.unshift(crash);
    return crash;
  }
}

// The module tells Nest which controller belongs to this small application.
@Module({ controllers: [ReportsController] })
class AppModule {}

async function start() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3001, '127.0.0.1');
  console.log('API listening on http://127.0.0.1:' + (process.env.PORT ?? 3001));
}

start().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
