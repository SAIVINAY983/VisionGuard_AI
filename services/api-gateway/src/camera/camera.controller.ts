import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { CameraService, CreateCameraDto } from './camera.service';

@Controller('cameras')
export class CameraController {
  constructor(private readonly cameraService: CameraService) {}

  @Get()
  list() {
    return this.cameraService.list();
  }

  @Post()
  create(@Body() dto: CreateCameraDto) {
    return this.cameraService.create(dto);
  }

  @Post(':id/start')
  start(@Param('id') id: string) {
    return this.cameraService.control(id, 'start');
  }

  @Post(':id/stop')
  stop(@Param('id') id: string) {
    return this.cameraService.control(id, 'stop');
  }

  @Post(':id/restart')
  restart(@Param('id') id: string) {
    return this.cameraService.control(id, 'restart');
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.cameraService.remove(id);
  }
}
