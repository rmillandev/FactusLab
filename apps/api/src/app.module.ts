import { FactusModule } from './factus.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [
    ConfigModule.forRoot({ envFilePath: resolve(__dirname, '../../../.env') }),
    FactusModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
