import type http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  Behavior,
  FunctionResponseScheduling,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { extractGeminiError, getGeminiClients } from './geminiClients.ts';
import { DEFAULT_CITIES, fetchEnvironmentBundle, searchLocations } from './providers.ts';
import {
  createSlidingWindowLimiter,
  isAllowedWebSocketOrigin,
  sanitizeToolCityName,
  sanitizeUserPrompt,
} from './security.ts';

type LiveMode = 'voice' | 'translate' | 'transcribe';

const MAX_ACTIVE_WS_SESSIONS = 25;
const wsUpgradeLimiter = createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 15 });

function safeSend(ws: WebSocket, payload: unknown) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function setupLiveWebSocket(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });

  server.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url ?? '/', 'http://localhost');
      if (reqUrl.pathname !== '/api/live-ws') {
        return;
      }

      if (!isAllowedWebSocketOrigin(request.headers.origin, request.headers.host, process.env.APP_URL)) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const forwarded = typeof request.headers['x-forwarded-for'] === 'string'
        ? request.headers['x-forwarded-for'].split(',')[0].trim()
        : '';
      const clientIp = forwarded || request.socket.remoteAddress || 'unknown';
      const limitCheck = wsUpgradeLimiter.check(clientIp);
      if (!limitCheck.allowed || wss.clients.size >= MAX_ACTIVE_WS_SESSIONS) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, reqUrl);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws: WebSocket, reqUrl: URL) => {
    const modeParam = reqUrl.searchParams.get('mode');
    const mode: LiveMode =
      modeParam === 'translate' || modeParam === 'transcribe' ? modeParam : 'voice';
    const sourceLang = sanitizeUserPrompt(reqUrl.searchParams.get('sourceLang'), 32) || 'English';
    const targetLang = sanitizeUserPrompt(reqUrl.searchParams.get('targetLang'), 32) || 'Spanish';
    const useThinking = reqUrl.searchParams.get('thinking') === '1';
    const voiceName = reqUrl.searchParams.get('voiceName') || '';

    let session: Session | null = null;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        session?.close();
      } catch {
        // ignore close errors
      }
      session = null;
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);

    try {
      const { liveAi } = getGeminiClients();

      const callbacks = {
        onopen: () => {
          safeSend(ws, { type: 'ready', mode });
        },
        onmessage: async (message: LiveServerMessage) => {
          if (message.serverContent?.interrupted) {
            safeSend(ws, { type: 'interrupted' });
          }

          if (message.serverContent?.interimInputTranscription?.text) {
            safeSend(ws, {
              type: 'interim_transcription',
              text: message.serverContent.interimInputTranscription.text,
            });
          }

          if (message.serverContent?.inputTranscription?.text) {
            safeSend(ws, {
              type: 'input_transcription',
              text: message.serverContent.inputTranscription.text,
            });
          }

          if (message.serverContent?.outputTranscription?.text) {
            safeSend(ws, {
              type: 'output_transcription',
              text: message.serverContent.outputTranscription.text,
            });
          }

          if (message.serverContent?.modelTurn?.parts) {
            for (const part of message.serverContent.modelTurn.parts) {
              if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
                safeSend(ws, {
                  type: 'audio',
                  mimeType: part.inlineData.mimeType,
                  data: part.inlineData.data,
                });
              } else if (part.text) {
                safeSend(ws, { type: 'text', text: part.text });
              }
            }
          }

          if (message.serverContent?.turnComplete) {
            safeSend(ws, { type: 'turn_complete' });
          }

          if (mode === 'voice' && message.toolCall?.functionCalls && session) {
            const responses = [];
            for (const call of message.toolCall.functionCalls) {
              if (call.name === 'get_station_telemetry') {
                const cityArg = sanitizeToolCityName(String((call.args as Record<string, unknown>)?.cityName ?? ''));
                const preset = DEFAULT_CITIES.find((c) => c.name.toLowerCase() === cityArg.toLowerCase());
                const loc = preset ?? (cityArg ? (await searchLocations(cityArg)).results[0] : DEFAULT_CITIES[0]) ?? DEFAULT_CITIES[0];
                const bundle = await fetchEnvironmentBundle(loc);
                safeSend(ws, {
                  type: 'tool_event',
                  tool: `get_station_telemetry(${bundle.location.name})`,
                });
                responses.push({
                  id: call.id,
                  name: call.name,
                  ...(!useThinking ? { scheduling: FunctionResponseScheduling.WHEN_IDLE } : {}),
                  response: {
                    location: `${bundle.location.name}, ${bundle.location.country}`,
                    temperatureC: bundle.current.temperatureC,
                    usAqi: bundle.airQuality.usAqi,
                    aqiCategory: bundle.airQuality.aqiCategory,
                    riskScore: bundle.risk.overallScore,
                    weatherLabel: bundle.current.weatherLabel,
                  },
                });
              }
            }
            if (responses.length > 0 && session) {
              session.sendToolResponse({ functionResponses: responses });
            }
          }
        },
        onerror: (err: unknown) => {
          const parsed = extractGeminiError(err, 'Live session error');
          safeSend(ws, { type: 'error', error: parsed.message });
        },
        onclose: () => {
          safeSend(ws, { type: 'closed' });
          cleanup();
        },
      };

      const langCodeMap: Record<string, string> = {
        english: 'en',
        spanish: 'es',
        french: 'fr',
        german: 'de',
        japanese: 'ja',
        hindi: 'hi',
        portuguese: 'pt',
      };
      const targetLanguageCode = langCodeMap[targetLang.toLowerCase()] || targetLang.slice(0, 2).toLowerCase() || 'es';
      const sourceLanguageCode = langCodeMap[sourceLang.toLowerCase()] || '';
      const validVoiceName = /^[A-Za-z][A-Za-z0-9_-]{1,40}$/.test(voiceName) && voiceName !== 'mirror' ? voiceName : '';
      const speechConfig = validVoiceName
        ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: validVoiceName } } } }
        : {};

      if (mode === 'translate') {
        session = await liveAi.live.connect({
          model: 'gemini-4-live-translate',
          callbacks,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode,
              echoTargetLanguage: false,
            },
            ...speechConfig,
          },
        });
      } else if (mode === 'transcribe') {
        session = await liveAi.live.connect({
          model: 'gemini-3.5-transcribe-live',
          callbacks,
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: sourceLanguageCode
              ? { languageCodes: [sourceLanguageCode] }
              : {},
          },
        });
      } else {
        session = await liveAi.live.connect({
          model: 'gemini-4-live',
          callbacks,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            ...speechConfig,
            ...(useThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            systemInstruction:
              'You are AETHERGRID Live Voice Assistant. Provide concise, accurate atmospheric and planetary environmental answers. Call get_station_telemetry when asked about current conditions for any city.',
            tools: [
              {
                functionDeclarations: [
                  {
                    name: 'get_station_telemetry',
                    description: 'Retrieves verified live weather, US EPA AQI, and explainable risk score for a city.',
                    behavior: Behavior.NON_BLOCKING,
                    parameters: {
                      type: Type.OBJECT,
                      properties: {
                        cityName: { type: Type.STRING, description: 'City name, e.g. Tokyo, London, Mumbai' },
                      },
                      required: ['cityName'],
                    },
                  },
                ],
              },
            ],
          },
        });
      }

      ws.on('message', (raw) => {
        if (!session || closed) return;
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string;
            data?: string;
            mimeType?: string;
            text?: string;
            endOfTurn?: boolean;
          };
          if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length <= 1_500_000) {
            const safeMime =
              typeof msg.mimeType === 'string' && /^audio\/(pcm|wav|webm|ogg|mp3|mpeg)(?:;[a-zA-Z0-9=_-]+)?$/i.test(msg.mimeType.trim())
                ? msg.mimeType.trim()
                : 'audio/pcm;rate=16000';
            session.sendRealtimeInput({
              audio: {
                data: msg.data,
                mimeType: safeMime,
              },
            });
          } else if (msg.type === 'audio_end') {
            session.sendRealtimeInput({ audioStreamEnd: true });
          } else if (mode === 'voice' && msg.type === 'text' && typeof msg.text === 'string') {
            const cleanText = sanitizeUserPrompt(msg.text, 2000);
            if (!cleanText) return;
            session.sendClientContent({
              turns: [{ role: 'user', parts: [{ text: cleanText }] }],
              turnComplete: msg.endOfTurn !== false,
            });
          }
        } catch {
          // ignore malformed frames
        }
      });
    } catch (err) {
      const parsed = extractGeminiError(err, 'Failed to establish Gemini Live WebSocket');
      safeSend(ws, { type: 'error', error: parsed.message, isBillingRequired: parsed.isBillingRequired });
      cleanup();
      ws.close();
    }
  });
}
