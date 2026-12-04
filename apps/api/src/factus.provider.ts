import { ConfigService } from '@nestjs/config';
import { FactusClient } from '@noxusbyte/factus-sdk';

export const factusProvider = {
  provide: FactusClient,
  inject: [ConfigService],
  useFactory(config: ConfigService): FactusClient {
    const timeout = config.get<string>('FACTUS_TIMEOUT_MS');
    const credentials = {
      clientId: config.get<string>('FACTUS_CLIENT_ID'),
      clientSecret: config.get<string>('FACTUS_CLIENT_SECRET'),
      username: config.get<string>('FACTUS_USERNAME'),
      password: config.get<string>('FACTUS_PASSWORD'),
    };
    const sandbox = 'https://api-sandbox.factus.com.co';
    if ((config.get<string>('FACTUS_BASE_URL') ?? sandbox) !== sandbox)
      throw new Error('El laboratorio requiere el sandbox oficial.');
    return new FactusClient({
      baseUrl: config.get<string>('FACTUS_BASE_URL'),
      timeoutMs: timeout === undefined ? undefined : Number(timeout),
      ...(Object.values(credentials).every((value) => value?.trim())
        ? credentials
        : {}),
    });
  },
};
