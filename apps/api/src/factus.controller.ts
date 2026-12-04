import {
  ArgumentsHost,
  Catch,
  Controller,
  ExceptionFilter,
  Get,
  HttpCode,
  Post,
  UseFilters,
} from '@nestjs/common';
import {
  FactusClient,
  FactusConfigError,
  FactusError,
  FactusHttpError,
  FactusTimeoutError,
} from '@noxusbyte/factus-sdk';
import type { Response } from 'express';

@Catch(FactusError)
export class FactusLabFilter implements ExceptionFilter {
  catch(error: FactusError, host: ArgumentsHost) {
    const status =
      error instanceof FactusConfigError
        ? 503
        : error instanceof FactusTimeoutError
          ? 504
          : error instanceof FactusHttpError &&
              [400, 401, 403, 429].includes(error.status ?? 0)
            ? error.status!
            : 502;
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ code: error.code, message: error.message });
  }
}

@Controller('api/factus')
@UseFilters(FactusLabFilter)
export class FactusController {
  constructor(private readonly client: FactusClient) {}

  @Post('auth/test')
  @HttpCode(200)
  authenticate() {
    return this.client.auth.authenticate({ force: true });
  }

  @Get('auth/status')
  status() {
    return this.client.auth.getStatus();
  }

  @Get('company')
  company() {
    return this.client.companies.get();
  }
}
