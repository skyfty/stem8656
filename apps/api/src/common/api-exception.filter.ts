import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<{
      code: (status: number) => { send: (body: unknown) => void };
    }>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;
    const message =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : Array.isArray((exceptionResponse as { message?: unknown })?.message)
          ? ((exceptionResponse as { message: string[] }).message).join('；')
          : (exceptionResponse as { message?: string })?.message ??
            (exception instanceof Error ? exception.message : '服务器内部错误');

    if (status >= 500) {
      console.error(exception);
    }

    response.code(status).send({
      code: status,
      data: null,
      error: message,
    });
  }
}
