import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import logger from '../utils/logger';

const originalSend = Response.prototype.send;

export function etagMiddleware(req: Request, res: Response, next: NextFunction) {
  let responseBody: any;
  
  const originalJson = res.json;
  res.json = function(body: any) {
    responseBody = body;
    return originalJson.call(this, body);
  };
  
  const originalEnd = res.end;
  res.end = function(chunk?: any, encoding?: string, callback?: () => void) {
    if (responseBody !== undefined) {
      const etag = generateETag(JSON.stringify(responseBody));
      res.setHeader('ETag', etag);
      
      const ifNoneMatch = req.headers['if-none-match'];
      if (ifNoneMatch === etag) {
        res.statusCode = 304;
        res.removeHeader('Content-Type');
        res.removeHeader('Content-Length');
        return originalEnd.call(res, undefined, encoding, callback);
      }
    }
    return originalEnd.call(res, chunk, encoding, callback);
  };
  
  next();
}

function generateETag(content: string): string {
  const hash = crypto.createHash('md5').update(content).digest('hex');
  return `W/"${hash}"`;
}

export default etagMiddleware;
