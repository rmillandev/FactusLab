import { Controller, Get } from '@nestjs/common';
import { SDK_VERSION } from '@noxusbyte/factus-sdk';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('api/health')
  getHealth() {
    return { status: 'ok', sdkVersion: SDK_VERSION };
  }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
