export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly errors?: unknown[];
  public readonly code?: string;
  public readonly data?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 500,
    errors?: unknown[],
    isOperational = true,
    code?: string,
    data?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.errors = errors;
    this.code = code;
    this.data = data;

    Error.captureStackTrace(this, this.constructor);
  }
}
