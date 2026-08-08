// server/errors/index.ts — barrel for the error convention (§5.3).
export {
  AppError,
  ValidationError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  UnprocessableError,
  UpstreamError,
  InternalError,
  isAppError,
  type AppErrorCode,
} from './AppError';
export { toErrorResponse } from './toErrorResponse';
