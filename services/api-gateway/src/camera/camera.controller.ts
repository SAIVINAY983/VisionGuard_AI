import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles } from '../auth/auth.guard';
import { CameraService, CreateCameraDto } from './camera.service';

@Controller('cameras')
export class CameraController {
  constructor(private readonly cameraService: CameraService) {}

  @Get()
  list() {
    return this.cameraService.list();
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Post()
  create(@Body() dto: CreateCameraDto) {
    return this.cameraService.create(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'OPERATOR')
  @Post(':id/start')
  start(@Param('id') id: string) {
    return this.cameraService.control(id, 'start');
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'OPERATOR')
  @Post(':id/stop')
  stop(@Param('id') id: string) {
    return this.cameraService.control(id, 'stop');
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'OPERATOR')
  @Post(':id/restart')
  restart(@Param('id') id: string) {
    return this.cameraService.control(id, 'restart');
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.cameraService.remove(id);
  }
}
