import { Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles } from '../auth/auth.guard';
import { DemoService } from './demo.service';

@Controller('demo')
export class DemoController {
  constructor(private readonly demoService: DemoService) {}

  @Get('status')
  status() {
    return this.demoService.getDemoStatus();
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Post('reset')
  reset(@Req() req: any) {
    return this.demoService.resetDemoEnvironment(
      { id: req.user.sub, email: req.user.email, role: req.user.role },
      req.ip,
    );
  }
}
