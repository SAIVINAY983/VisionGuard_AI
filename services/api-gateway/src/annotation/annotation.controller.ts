import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles } from '../auth/auth.guard';
import { AnnotationService } from './annotation.service';

@Controller('annotations')
export class AnnotationController {
  constructor(private readonly annotationService: AnnotationService) {}

  @Get()
  list(@Query('status') status?: string) {
    return this.annotationService.list(status);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER', 'OPERATOR')
  @Post()
  create(
    @Body()
    body: {
      source_id: string;
      image_path: string;
      model_predictions: any[];
      notes?: string;
    },
  ) {
    return this.annotationService.create(body);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER')
  @Patch(':id')
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      reviewed_boxes: Array<{
        class_id: number;
        x_center: number;
        y_center: number;
        width: number;
        height: number;
      }>;
      review_status: 'APPROVED' | 'REJECTED';
      notes?: string;
    },
    @Req() req: any,
  ) {
    return this.annotationService.review(id, body, {
      id: req.user?.sub || 0,
      email: req.user?.email || 'system',
      role: req.user?.role || 'SAFETY_OFFICER',
    });
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER')
  @Get('export/yolo')
  exportYolo() {
    return this.annotationService.exportYolo();
  }
}
