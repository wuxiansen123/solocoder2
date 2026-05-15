import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

export interface AuthRequest extends Request {
  user?: {
    id: number;
    username: string;
    role: string;
    tenant_id: number;
  };
  tenant_id?: number;
}

export const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, message: 'Unauthorized', data: null });
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.user = {
      id: decoded.id,
      username: decoded.username,
      role: decoded.role,
      tenant_id: decoded.tenant_id
    };
    next();
  } catch (error) {
    return res.status(401).json({ code: 401, message: 'Invalid token', data: null });
  }
};

export const authorize = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ code: 401, message: 'Unauthorized', data: null });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ code: 403, message: 'Forbidden', data: null });
    }

    next();
  };
};

export const extractTenant = (req: AuthRequest, res: Response, next: NextFunction) => {
  const tenantIdHeader = req.headers['x-tenant-id'];
  
  if (req.user?.role === 'super_admin') {
    req.tenant_id = tenantIdHeader ? parseInt(tenantIdHeader as string) : 1;
    return next();
  }

  if (req.user) {
    req.tenant_id = req.user.tenant_id;
    return next();
  }

  req.tenant_id = tenantIdHeader ? parseInt(tenantIdHeader as string) : 1;
  next();
};
