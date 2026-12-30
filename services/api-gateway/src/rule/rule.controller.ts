import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles } from '../auth/auth.guard';
import { RuleService, UpsertRuleDto } from './rule.service';

@Controller('rules')
export class RuleController {
  constructor(private readonly ruleService: RuleService) {}

  @Get()
  list() {
    return this.ruleService.list();
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER')
  @Put(':cameraId')
  upsert(@Param('cameraId') cameraId: string, @Body() dto: UpsertRuleDto) {
    return this.ruleService.upsert(cameraId, dto);
  }
}
