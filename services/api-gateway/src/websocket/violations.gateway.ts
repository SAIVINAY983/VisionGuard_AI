import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { verifyJwt } from '../auth/auth.utils';

@WebSocketGateway({
  cors: {
    origin:
      (process.env.CORS_ORIGIN || '*') === '*'
        ? '*'
        : (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean),
  },
  namespace: '/ws',
})
export class ViolationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ViolationsGateway.name);

  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket): void {
    if ((process.env.WS_AUTH_REQUIRED || 'true').toLowerCase() === 'true') {
      const token =
        (client.handshake.auth?.token as string) ||
        (client.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      const secret = (process.env.JWT_SECRET || 'visionguard-local-dev-secret').trim();
      const payload = token ? verifyJwt(token, secret) : null;
      if (!payload) {
        this.logger.warn(`Rejected unauthenticated WebSocket client: ${client.id}`);
        client.disconnect(true);
        return;
      }
    }
    this.logger.log(`WebSocket client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`WebSocket client disconnected: ${client.id}`);
  }

  emitViolationCreated(violation: Record<string, any>): void {
    if (this.server) {
      this.server.emit('violation.created', violation);
    }
  }

  emitViolationUpdated(violation: Record<string, any>): void {
    if (this.server) {
      this.server.emit('violation.updated', violation);
    }
  }
}
