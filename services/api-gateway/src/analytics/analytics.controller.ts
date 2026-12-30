import { Controller, Get, Query } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('summary')
  summary() {
    return this.analyticsService.getSummary();
  }

  @Get('trends')
  trends(@Query('hours') hours?: string) {
    return this.analyticsService.getTrends(hours ? Number(hours) : 24);
  }
}
