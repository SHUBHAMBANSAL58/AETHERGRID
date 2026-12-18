import type { IrysLongContextConfigStatus } from '../src/types/aethergrid.ts';
import { isSafeExternalEndpointUrl, redactSensitiveText } from './security.ts';

export const IRYS_OFFICIAL_WAITLIST_URL = 'https://www.irys.ai/irys-api';
export const IRYS_DATACHAIN_PRICING_URL = 'https://docs.irys.xyz';

export interface IrysQueryResult {
  executionStatus: 'executed' | 'blocked_unconfigured' | 'error';
  answer: string;
  latencyMs: number;
  requestMetadata: {
    endpointHost: string | null;
    authHeaderMode: 'Bearer' | 'None';
    timeoutMs: number;
    maxAttempts: number;
    attemptCount: number;
  };
  responseMetadata: {
    httpStatus: number | null;
    payloadBytes: number | null;
    errorMessage?: string;
  };
}

export function getIrysLongContextStatus(
  env: NodeJS.ProcessEnv = process.env
): IrysLongContextConfigStatus {
  const rawEndpoint = env.IRYS_API_ENDPOINT?.trim() || '';
  const rawKey = env.IRYS_API_KEY?.trim() || '';
  const endpointConfigured = Boolean(rawEndpoint);
  const apiKeyConfigured = Boolean(rawKey);

  if (!endpointConfigured || !apiKeyConfigured) {
    return {
      configured: false,
      status: 'blocked_no_credentials',
      endpointConfigured,
      apiKeyConfigured,
      endpointHost: null,
      waitlistUrl: IRYS_OFFICIAL_WAITLIST_URL,
      pricingReference:
        'Irys Long-Context API pricing & endpoints are organization-scoped behind waitlist approval (irys.ai/irys-api); separate Irys datachain storage (docs.irys.xyz) is free under 100 KiB with a $0.001 minimum fee above threshold.',
      reason:
        'IRYS_API_ENDPOINT and IRYS_API_KEY are unset in server environment. Access to Irys Long-Context swarm API is waitlist-gated; no Gemini fallback will ever be disguised as an Irys response.',
    };
  }

  const endpointCheck = isSafeExternalEndpointUrl(rawEndpoint);
  if (!endpointCheck.ok) {
    return {
      configured: false,
      status: 'blocked_no_credentials',
      endpointConfigured: false,
      apiKeyConfigured,
      endpointHost: null,
      waitlistUrl: IRYS_OFFICIAL_WAITLIST_URL,
      pricingReference: 'Verify official HTTPS endpoint issued after Irys API waitlist approval.',
      reason: `Configured IRYS_API_ENDPOINT rejected by SSRF policy: ${endpointCheck.reason}`,
    };
  }

  return {
    configured: true,
    status: 'configured',
    endpointConfigured: true,
    apiKeyConfigured: true,
    endpointHost: endpointCheck.url.host,
    waitlistUrl: IRYS_OFFICIAL_WAITLIST_URL,
    pricingReference: 'Organization-scoped Irys API endpoint configured server-side.',
    reason: `Server connector ready for HTTPS host ${endpointCheck.url.host}.`,
  };
}

export async function queryIrysLongContext(params: {
  documentText: string;
  question: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<IrysQueryResult> {
  const { documentText, question, env = process.env, fetchImpl = fetch } = params;
  const status = getIrysLongContextStatus(env);

  if (!status.configured) {
    return {
      executionStatus: 'blocked_unconfigured',
      answer: '',
      latencyMs: 0,
      requestMetadata: {
        endpointHost: null,
        authHeaderMode: 'None',
        timeoutMs: 20_000,
        maxAttempts: 0,
        attemptCount: 0,
      },
      responseMetadata: {
        httpStatus: null,
        payloadBytes: null,
        errorMessage: status.reason,
      },
    };
  }

  const rawEndpoint = env.IRYS_API_ENDPOINT!.trim();
  const rawKey = env.IRYS_API_KEY!.trim();
  const endpointCheck = isSafeExternalEndpointUrl(rawEndpoint);
  if (!endpointCheck.ok) {
    return {
      executionStatus: 'error',
      answer: '',
      latencyMs: 0,
      requestMetadata: {
        endpointHost: null,
        authHeaderMode: 'None',
        timeoutMs: 20_000,
        maxAttempts: 0,
        attemptCount: 0,
      },
      responseMetadata: {
        httpStatus: null,
        payloadBytes: null,
        errorMessage: endpointCheck.reason,
      },
    };
  }

  const timeoutMs = 20_000;
  const maxAttempts = 2;
  const startedAt = Date.now();
  let lastHttpStatus: number | null = null;
  let lastError = 'Irys Long-Context request failed';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(endpointCheck.url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rawKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          document: documentText,
          question,
          groundingPolicy: 'cite_sources_preserve_nulls_abstain_when_insufficient',
        }),
      });
      clearTimeout(timer);
      lastHttpStatus = response.status;
      const textBody = await response.text();

      if (!response.ok) {
        lastError = redactSensitiveText(`HTTP ${response.status}: ${textBody.slice(0, 240)}`);
        if (response.status >= 500 || response.status === 429) {
          continue;
        }
        return {
          executionStatus: 'error',
          answer: '',
          latencyMs: Date.now() - startedAt,
          requestMetadata: {
            endpointHost: endpointCheck.url.host,
            authHeaderMode: 'Bearer',
            timeoutMs,
            maxAttempts,
            attemptCount: attempt,
          },
          responseMetadata: {
            httpStatus: lastHttpStatus,
            payloadBytes: Buffer.byteLength(textBody, 'utf8'),
            errorMessage: lastError,
          },
        };
      }

      let extractedAnswer = textBody.trim();
      try {
        const parsed = JSON.parse(textBody) as { answer?: unknown; output?: unknown; text?: unknown };
        if (typeof parsed.answer === 'string') extractedAnswer = parsed.answer.trim();
        else if (typeof parsed.output === 'string') extractedAnswer = parsed.output.trim();
        else if (typeof parsed.text === 'string') extractedAnswer = parsed.text.trim();
      } catch {
        // treat response as plain text
      }

      return {
        executionStatus: 'executed',
        answer: extractedAnswer,
        latencyMs: Date.now() - startedAt,
        requestMetadata: {
          endpointHost: endpointCheck.url.host,
          authHeaderMode: 'Bearer',
          timeoutMs,
          maxAttempts,
          attemptCount: attempt,
        },
        responseMetadata: {
          httpStatus: lastHttpStatus,
          payloadBytes: Buffer.byteLength(textBody, 'utf8'),
        },
      };
    } catch (err) {
      clearTimeout(timer);
      lastError = redactSensitiveText(err instanceof Error ? err.message : 'Network error');
    }
  }

  return {
    executionStatus: 'error',
    answer: '',
    latencyMs: Date.now() - startedAt,
    requestMetadata: {
      endpointHost: endpointCheck.url.host,
      authHeaderMode: 'Bearer',
      timeoutMs,
      maxAttempts,
      attemptCount: maxAttempts,
    },
    responseMetadata: {
      httpStatus: lastHttpStatus,
      payloadBytes: null,
      errorMessage: lastError,
    },
  };
}
