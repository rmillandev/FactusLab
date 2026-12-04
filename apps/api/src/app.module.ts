import { FactusController } from './factus.controller';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import { factusProvider } from './factus.provider';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [
    ConfigModule.forRoot({ envFilePath: resolve(__dirname, '../../../.env') }),
  ],
  controllers: [AppController, FactusController],
  providers: [AppService, factusProvider],
})
export class AppModule {}
