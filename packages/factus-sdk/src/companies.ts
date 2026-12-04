import type { TokenManager } from './auth.js';
import { FactusResponseError } from './errors.js';

function validateCompany(
  value: unknown,
  secrets: readonly (string | undefined)[],
) {
  if (!value || typeof value !== 'object')
    throw new FactusResponseError('Respuesta de empresa inválida.');
  JSON.stringify(value, (key, field: unknown) => {
    const echoesSecret = (text: string) =>
      secrets.some((secret) => secret && text.includes(secret));
    if (
      /password|secret|token|authorization/i.test(key) ||
      echoesSecret(key) ||
      (typeof field === 'string' && echoesSecret(field))
    )
      throw new FactusResponseError(
        'La respuesta de empresa contiene información reservada.',
      );
    return field;
  });
}

export function companyService(tokens: TokenManager) {
  return Object.freeze({
    get: () =>
      tokens.protectedRequest(
        'v2/companies',
        {
          responseType: 'json',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
        },
        validateCompany,
      ),
  });
}
