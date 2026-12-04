import { ConfigService } from '@nestjs/config';
import { FactusClient } from '@noxusbyte/factus-sdk';

export const factusProvider = {
  provide: FactusClient,
  inject: [ConfigService],
  useFactory(config: ConfigService): FactusClient {
    const timeout = config.get<string>('FACTUS_TIMEOUT_MS');
    return new FactusClient({
      baseUrl: config.get<string>('FACTUS_BASE_URL'),
      timeoutMs: timeout === undefined ? undefined : Number(timeout),
      clientId: config.get<string>('FACTUS_CLIENT_ID'),
      clientSecret: config.get<string>('FACTUS_CLIENT_SECRET'),
      username: config.get<string>('FACTUS_USERNAME'),
      password: config.get<string>('FACTUS_PASSWORD'),
    });
  },
};
