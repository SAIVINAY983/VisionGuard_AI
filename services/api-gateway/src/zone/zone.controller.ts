import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles } from '../auth/auth.guard';
import { UpsertZoneDto, ZoneService } from './zone.service';

@Controller('zones')
export class ZoneController {
  constructor(private readonly zoneService: ZoneService) {}

  @Get()
  list(@Query('camera_id') cameraId?: string) {
    return this.zoneService.list(cameraId);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER')
  @Post()
  upsert(@Body() dto: UpsertZoneDto) {
    return this.zoneService.upsert(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.zoneService.remove(id);
  }
}
