import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { RuleService, UpsertRuleDto } from './rule.service';

@Controller('rules')
export class RuleController {
  constructor(private readonly ruleService: RuleService) {}

  @Get()
  list() {
    return this.ruleService.list();
  }

  @Put(':cameraId')
  upsert(@Param('cameraId') cameraId: string, @Body() dto: UpsertRuleDto) {
    return this.ruleService.upsert(cameraId, dto);
  }
}
