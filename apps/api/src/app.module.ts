import { Module } from '@nestjs/common';
import { AlgoController } from './algo.controller';
import { AlgoService } from './algo.service';
import { StorageService } from './storage.service';

@Module({
  controllers: [AlgoController],
  providers: [StorageService, AlgoService],
})
export class AppModule {}
