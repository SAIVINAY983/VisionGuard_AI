import { Body, Controller, Get, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import { ListViolationsQueryDto, UpdateViolationStatusDto } from './violation.dto';
import { ViolationService } from './violation.service';

@Controller('violations')
export class ViolationController {
  constructor(private readonly violationService: ViolationService) {}

  @Get()
  list(@Query() query: ListViolationsQueryDto) {
    return this.violationService.listViolations(query);
  }

  @Get(':id')
  getOne(@Param('id', ParseIntPipe) id: number) {
    return this.violationService.getViolationById(id);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateViolationStatusDto,
  ) {
    return this.violationService.updateStatus(id, dto);
  }
}
