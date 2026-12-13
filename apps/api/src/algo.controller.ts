import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  MessageEvent,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { Observable, filter, map } from 'rxjs';
import { AlgoService } from './algo.service';
import { CurrentUserId, JwtAuthGuard } from './auth.guard';

@Controller('v1')
export class AlgoController {
  constructor(@Inject(AlgoService) private readonly algo: AlgoService) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'algo-api', timestamp: new Date().toISOString() };
  }

  @Post('auth/register')
  register(@Body() body: unknown) {
    return this.algo.register(body);
  }

  @Post('auth/login')
  login(@Body() body: unknown) {
    return this.algo.login(body);
  }

  @Post('auth/demo')
  demoLogin() {
    return this.algo.demoLogin();
  }

  @Get('taxonomy')
  getTaxonomy() {
    return this.algo.getTaxonomy();
  }

  @Get('platforms')
  getPlatforms() {
    return this.algo.getPlatformAdapters();
  }

  @UseGuards(JwtAuthGuard)
  @Get('platforms/status')
  getPlatformStatus(@CurrentUserId() userId: string) {
    return this.algo.getPlatformStatus(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('platforms/extension/heartbeat')
  extensionHeartbeat(@CurrentUserId() userId: string) {
    return this.algo.recordExtensionHeartbeat(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profiles')
  listProfiles(@CurrentUserId() userId: string) {
    return this.algo.listProfiles(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('profiles')
  createProfile(@CurrentUserId() userId: string, @Body() body: unknown) {
    return this.algo.createProfile(userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profiles/:id')
  getProfile(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.algo.getProfile(userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('profiles/:id')
  updateProfile(@CurrentUserId() userId: string, @Param('id') id: string, @Body() body: unknown) {
    return this.algo.updateProfile(userId, id, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('profiles/:id/duplicate')
  duplicateProfile(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.algo.duplicateProfile(userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('profiles/:id')
  deleteProfile(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.algo.deleteProfile(userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('preferences/active')
  getActive(@CurrentUserId() userId: string) {
    return this.algo.getActivePreference(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('preferences/activate')
  activate(@CurrentUserId() userId: string, @Body() body: unknown) {
    return this.algo.activatePreference(userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('preferences/reset')
  reset(@CurrentUserId() userId: string) {
    return this.algo.resetPreference(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('preferences/clear-learned')
  clearLearned(
    @CurrentUserId() userId: string,
    @Body() body?: { profile_id?: string; scope?: 'active' | 'all' },
  ) {
    return this.algo.clearLearnedRules(userId, body || {});
  }

  @UseGuards(JwtAuthGuard)
  @Post('preferences/factory-reset')
  factoryReset(@CurrentUserId() userId: string) {
    return this.algo.factoryResetAlgorithm(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Sse('preferences/stream')
  stream(@CurrentUserId() userId: string): Observable<MessageEvent> {
    return this.algo.stream$.pipe(
      filter((evt) => evt.user_id === userId),
      map((evt) => ({ data: evt })),
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('discovery/feed')
  getDiscovery(
    @CurrentUserId() userId: string,
    @Query('limit') limit?: string,
    @Query('explore') explore?: string,
  ) {
    return this.algo.getDiscoveryFeed(
      userId,
      limit ? Number(limit) : 12,
      explore !== undefined ? Number(explore) : 0.2,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('content/classify')
  classify(@CurrentUserId() userId: string, @Body() body: unknown) {
    return this.algo.classifyContent(userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('content/feedback')
  feedback(@CurrentUserId() userId: string, @Body() body: unknown) {
    return this.algo.submitFeedback(userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('account/export')
  exportAccount(@CurrentUserId() userId: string) {
    return this.algo.exportAccount(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('account')
  deleteAccount(@CurrentUserId() userId: string) {
    return this.algo.deleteAccount(userId);
  }
}
