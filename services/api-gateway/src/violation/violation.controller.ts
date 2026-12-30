import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles } from '../auth/auth.guard';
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

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER', 'OPERATOR')
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateViolationStatusDto,
  ) {
    return this.violationService.updateStatus(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER', 'OPERATOR')
  @Post(':id/notes')
  addNote(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { note: string },
    @Req() req: any,
  ) {
    return this.violationService.addNote(
      id,
      body.note,
      req.user?.email || 'operator',
      req.user?.role || 'OPERATOR',
    );
  }
}
