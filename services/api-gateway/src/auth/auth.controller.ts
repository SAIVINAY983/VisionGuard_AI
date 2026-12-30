import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles } from './auth.guard';
import { AuthService } from './auth.service';
import { UserRole } from './auth.utils';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('auth/login')
  login(@Body() body: { email: string; password: string }, @Req() req: any) {
    return this.authService.login(body.email, body.password, req.ip);
  }

  @UseGuards(JwtAuthGuard)
  @Get('auth/me')
  me(@Req() req: any) {
    return { user: req.user };
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Get('users')
  listUsers() {
    return this.authService.listUsers();
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Post('users')
  createUser(
    @Body() body: { email: string; name: string; password: string; role: UserRole },
    @Req() req: any,
  ) {
    return this.authService.createUser(body, {
      id: req.user.sub,
      email: req.user.email,
      role: req.user.role,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'SAFETY_OFFICER')
  @Get('audit-logs')
  listAuditLogs(@Query('limit') limit?: string) {
    return this.authService.listAuditLogs(limit ? Number(limit) : 50);
  }
}
