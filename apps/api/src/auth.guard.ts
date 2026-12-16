import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { streamTicketStore } from './security';

function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
  }
  return configured || 'algo-dev-secret-change-in-production-32chars';
}

export const JWT_SECRET = resolveJwtSecret();

export interface JwtPayload {
  sub: string;
  email: string;
}

export function signAccessToken(userId: string, email: string): string {
  return jwt.sign({ sub: userId, email } satisfies JwtPayload, JWT_SECRET, {
    expiresIn: '7d',
  });
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header = req.headers?.authorization as string | undefined;
    const rawToken = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;

    if (!rawToken) {
      throw new UnauthorizedException('Missing bearer token');
    }

    try {
      const payload = verifyAccessToken(rawToken);
      req.userId = payload.sub;
      req.userEmail = payload.email;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}

@Injectable()
export class SseStreamGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header = req.headers?.authorization as string | undefined;
    const rawToken = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;

    if (rawToken) {
      try {
        const payload = verifyAccessToken(rawToken);
        req.userId = payload.sub;
        req.userEmail = payload.email;
        return true;
      } catch {
        throw new UnauthorizedException('Invalid or expired token');
      }
    }

    const ticket = typeof req.query?.ticket === 'string' ? req.query.ticket.trim() : '';
    if (!ticket) {
      throw new UnauthorizedException('Missing stream ticket or bearer token');
    }

    const consumed = streamTicketStore.consume(ticket);
    if (!consumed) {
      throw new UnauthorizedException('Invalid or expired stream ticket');
    }
    req.userId = consumed.userId;
    req.userEmail = consumed.email;
    return true;
  }
}

export const CurrentUserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest();
    return req.userId as string;
  },
);

export const CurrentUserEmail = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest();
    return req.userEmail as string;
  },
);
