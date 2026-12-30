import { Body, Controller, Get, Post, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { JwtAuthGuard, Roles } from '../auth/auth.guard';
import { ReportService } from './report.service';

@Controller()
export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  @Get('shifts')
  listShifts() {
    return this.reportService.listShifts();
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER')
  @Post('shifts')
  upsertShift(
    @Body()
    body: {
      shift_id: string;
      name: string;
      start_hour: number;
      end_hour: number;
      is_active?: boolean;
    },
  ) {
    return this.reportService.upsertShift(body);
  }

  @Get('reports/summary')
  summary() {
    return this.reportService.getSafetyReport();
  }

  @Get('reports/export/csv')
  async exportCsv(@Res() res: Response) {
    const csv = await this.reportService.exportCsv();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="visionguard_safety_report.csv"');
    res.send(csv);
  }

  @Get('reports/export/pdf')
  async exportPdf(@Res() res: Response) {
    const buf = await this.reportService.exportPdfBuffer();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="visionguard_safety_report.pdf"');
    res.send(buf);
  }
}
