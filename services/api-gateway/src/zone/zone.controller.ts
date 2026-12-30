import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { UpsertZoneDto, ZoneService } from './zone.service';

@Controller('zones')
export class ZoneController {
  constructor(private readonly zoneService: ZoneService) {}

  @Get()
  list(@Query('camera_id') cameraId?: string) {
    return this.zoneService.list(cameraId);
  }

  @Post()
  upsert(@Body() dto: UpsertZoneDto) {
    return this.zoneService.upsert(dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.zoneService.remove(id);
  }
}
