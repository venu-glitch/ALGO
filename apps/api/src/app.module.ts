import { Module } from '@nestjs/common';
import { AlgoController } from './algo.controller';
import { AlgoService } from './algo.service';
import { StorageService } from './storage.service';
import { YouTubeDiscoveryService } from './youtube-discovery.service';
import { AiClassifierService } from './ai-classifier.service';

@Module({
  controllers: [AlgoController],
  providers: [StorageService, YouTubeDiscoveryService, AiClassifierService, AlgoService],
})
export class AppModule {}
