import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },
  namespace: '/ws',
})
export class ViolationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ViolationsGateway.name);

  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket): void {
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
