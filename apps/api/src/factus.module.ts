import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { factusProvider } from './factus.provider';
import { FactusController } from './factus.controller';
import {
  CatalogController,
  NumberingRangesController,
} from './reference.controller';
@Module({
  imports: [ConfigModule],
  providers: [factusProvider],
  controllers: [FactusController, CatalogController, NumberingRangesController],
})
export class FactusModule {}
