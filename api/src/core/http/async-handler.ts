import type { NextFunction, Request, RequestHandler, Response } from 'express';

export type AsyncRequestHandler<
  P = Request['params'],
  ResBody = unknown,
  ReqBody = unknown,
  ReqQuery = Request['query'],
> = (
  req: Request<P, ResBody, ReqBody, ReqQuery>,
  res: Response<ResBody>,
  next: NextFunction,
) => Promise<void> | void;

export function asyncHandler<
  P = Request['params'],
  ResBody = unknown,
  ReqBody = unknown,
  ReqQuery = Request['query'],
>(fn: AsyncRequestHandler<P, ResBody, ReqBody, ReqQuery>): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req as unknown as Request<P, ResBody, ReqBody, ReqQuery>, res, next)).catch(
      next,
    );
  };
}
