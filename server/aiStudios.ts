import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Background, ImageTask, ThinkingLevel, type Part } from '@google/genai';
import { extractGeminiError, getGeminiClients } from './geminiClients.ts';
import {
  createSlidingWindowLimiter,
  decodeValidatedDataUrl,
  isSafeHttpUrl,
  isValidInteractionId,
  sanitizeUserPrompt,
} from './security.ts';
import { cosineSimilarity } from '../src/lib/studioUtils.ts';
import type { GroundingCitation } from '../src/types/aethergrid.ts';

const aiLimiter = createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 35 });
const expensiveAiLimiter = createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 8 });

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'text/markdown',
]);

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
  'audio/flac',
]);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_DOC_BYTES = 25 * 1024 * 1024;

function sendError(res: express.Response, err: unknown, fallback: string) {
  const { status, message, isBillingRequired } = extractGeminiError(err, fallback);
  res.status(status).json({ error: message, isBillingRequired });
}

export function createAiStudioRouter(): express.Router {
  const router = express.Router();
  router.use(aiLimiter.middleware);

  // 1. Calibrated Decisions API (gemini-decision-1)
  router.post('/decisions', async (req, res) => {
    try {
      const contextText = sanitizeUserPrompt(req.body?.context, 4000);
      if (!contextText) {
        return res.status(400).json({ error: 'Context text is required (max 4000 chars).' });
      }
      const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];
      if (rawQuestions.length === 0 || rawQuestions.length > 8) {
        return res.status(400).json({ error: 'Provide between 1 and 8 decision questions.' });
      }

      const questionsMap: Record<
        string,
        | { type: 'noul'; instructions: string; criteria?: { true_description?: string; false_description?: string } }
        | { type: 'choice'; instructions: string; criteria: Record<string, string> }
        | { type: 'score'; instructions: string; criteria: string[] }
      > = {};

      rawQuestions.forEach((q: Record<string, unknown>, idx: number) => {
        const key = sanitizeUserPrompt(q.name, 60) || `question_${idx + 1}`;
        const type = typeof q.type === 'string' ? q.type : 'noul';
        const prompt = sanitizeUserPrompt(q.prompt, 500) || `Evaluate environmental factor ${idx + 1}`;

        if (type === 'choice') {
          const choices = Array.isArray(q.choices)
            ? q.choices
                .map((c) => sanitizeUserPrompt(c, 120))
                .filter((c): c is string => Boolean(c))
                .slice(0, 6)
            : ['Low Risk', 'Moderate Risk', 'High Risk'];
          const criteriaRecord: Record<string, string> = {};
          (choices.length >= 2 ? choices : ['Proceed', 'Hold']).forEach((opt) => {
            criteriaRecord[opt] = `Select "${opt}" when station telemetry aligns with this tier.`;
          });
          questionsMap[key] = {
            type: 'choice',
            instructions: prompt,
            criteria: criteriaRecord,
          };
        } else if (type === 'score') {
          const levels = Array.isArray(q.levels)
            ? q.levels
                .map((l) => sanitizeUserPrompt(l, 140))
                .filter((l): l is string => Boolean(l))
                .slice(0, 11)
            : [
                '0: Benign ambient conditions',
                '1: Mild deviation, routine watch',
                '2: Moderate thermal or AQI elevation',
                '3: High hazard requiring mitigation',
                '4: Severe multi-hazard event',
              ];
          questionsMap[key] = {
            type: 'score',
            instructions: prompt,
            criteria: levels.length >= 2 ? levels : ['0: Low', '1: High'],
          };
        } else {
          questionsMap[key] = {
            type: 'noul',
            instructions: prompt,
            criteria: {
              true_description: 'Yes: threshold exceeded or active mitigation warranted.',
              false_description: 'No: conditions remain within acceptable baseline bounds.',
            },
          };
        }
      });

      const { decisionsAi } = getGeminiClients();
      const response = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: contextText,
        questions: questionsMap,
      });

      res.json({
        model: 'gemini-decision-1',
        answers: response.answers ?? {},
        promptFeedback: response.prompt_feedback ?? null,
      });
    } catch (err) {
      sendError(res, err, 'Calibrated Decisions evaluation failed');
    }
  });

  // 2. Editable-Layer SVG & Image Studio (gemini-nano-banana-3)
  router.post('/svg-layers', async (req, res) => {
    try {
      const prompt = sanitizeUserPrompt(req.body?.prompt, 1500);
      if (!prompt) {
        return res.status(400).json({ error: 'Prompt is required (max 1500 chars).' });
      }
      const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'svg_layering';
      const allowedRatios = new Set(['1:1', '16:9', '9:16', '4:3', '3:4']);
      const aspectRatio = allowedRatios.has(req.body?.aspectRatio) ? String(req.body.aspectRatio) : '16:9';
      let referenceImage: { mimeType: string; base64: string } | null = null;
      if (typeof req.body?.referenceImage === 'string' && req.body.referenceImage.trim()) {
        const decoded = decodeValidatedDataUrl(req.body.referenceImage, {
          allowedMimes: ALLOWED_IMAGE_MIMES,
          maxBytes: MAX_IMAGE_BYTES,
        });
        if (!decoded.ok) {
          return res.status(decoded.status).json({ error: decoded.error });
        }
        referenceImage = decoded.value;
      }

      const { imageBetaAi } = getGeminiClients();
      const parts: Part[] = [];
      if (referenceImage) {
        parts.push({ inlineData: { mimeType: referenceImage.mimeType, data: referenceImage.base64 } });
      }
      parts.push({ text: prompt });

      const imageConfig: Record<string, unknown> = { aspectRatio };
      if (mode === 'svg_layering') {
        imageConfig.task = ImageTask.SVG_LAYERING;
      } else if (mode === 'transparent') {
        imageConfig.background = Background.TRANSPARENT;
      }

      const response = await imageBetaAi.models.generateContent({
        model: 'gemini-nano-banana-3',
        contents: [{ role: 'user', parts }],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          imageConfig: imageConfig as Record<string, never>,
        },
      });

      let svgMarkup: string | null = null;
      let previewDataUrl: string | null = null;
      let textNotes = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.text) {
          textNotes += part.text;
        } else if (part.inlineData?.data && part.inlineData?.mimeType) {
          if (part.inlineData.mimeType === 'image/svg+xml') {
            svgMarkup = Buffer.from(part.inlineData.data, 'base64').toString('utf8');
          } else if (part.inlineData.mimeType.startsWith('image/')) {
            previewDataUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          }
        }
      }

      res.json({
        model: 'gemini-nano-banana-3',
        mode,
        svgMarkup,
        previewDataUrl,
        notes: textNotes.trim() || null,
      });
    } catch (err) {
      sendError(res, err, 'SVG Layer & Image generation failed');
    }
  });

  // 3. Document & File Analyzer (.pdf, .docx, .xlsx, .pptx)
  router.post('/docs/analyze', async (req, res) => {
    let tempFilePath: string | null = null;
    try {
      const prompt = sanitizeUserPrompt(req.body?.prompt, 2000) || 'Summarize key environmental findings, risks, and numerical evidence from this document.';
      const decodedDoc = decodeValidatedDataUrl(req.body?.fileDataUrl, {
        allowedMimes: new Set([...ALLOWED_DOC_MIMES, 'application/octet-stream']),
        maxBytes: MAX_DOC_BYTES,
      });
      if (!decodedDoc.ok) {
        return res.status(decodedDoc.status).json({ error: decodedDoc.error });
      }
      const mimeTypeOverride = typeof req.body?.mimeType === 'string' ? req.body.mimeType.toLowerCase() : null;
      const fileName = sanitizeUserPrompt(req.body?.fileName, 120) || 'document';

      const mimeType =
        mimeTypeOverride && ALLOWED_DOC_MIMES.has(mimeTypeOverride)
          ? mimeTypeOverride
          : decodedDoc.value.mimeType;
      if (!ALLOWED_DOC_MIMES.has(mimeType)) {
        return res.status(400).json({
          error: `Unsupported file type (${mimeType}). Allowed: PDF, DOCX, XLSX, PPTX, CSV, TXT, MD.`,
        });
      }

      const buffer = Buffer.from(decodedDoc.value.base64, 'base64');
      if (buffer.byteLength === 0) {
        return res.status(400).json({ error: 'Uploaded document is empty.' });
      }
      if (buffer.byteLength > MAX_DOC_BYTES) {
        return res.status(413).json({ error: 'Document exceeds 25 MB limit.' });
      }

      const { ai } = getGeminiClients();
      let filePart: Part;

      if (buffer.byteLength > 10 * 1024 * 1024) {
        const safeExt = path.extname(fileName).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
        tempFilePath = path.join(os.tmpdir(), `aethergrid_doc_${Date.now()}${safeExt}`);
        await fs.writeFile(tempFilePath, buffer);
        const uploaded = await ai.files.upload({
          file: tempFilePath,
          config: { mimeType },
        });
        filePart = {
          fileData: {
            mimeType: uploaded.mimeType ?? mimeType,
            fileUri: uploaded.uri ?? '',
          },
        };
      } else {
        filePart = {
          inlineData: {
            mimeType,
            data: decodedDoc.value.base64,
          },
        };
      }

      let usedModel = 'gemini-4-hydrogen';
      let response;
      const docContents = [
        {
          role: 'user' as const,
          parts: [
            filePart,
            {
              text: `File name: ${fileName}\n\nInstruction: ${prompt}\n\nCite exact sections, metrics, or tables present in the document and explicitly note any ambiguities.`,
            },
          ],
        },
      ];
      try {
        response = await ai.models.generateContent({
          model: usedModel,
          contents: docContents,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      } catch (primaryErr) {
        const parsed = extractGeminiError(primaryErr, 'Primary document model failed');
        const canFallback =
          parsed.status === 429 ||
          parsed.status === 503 ||
          /429|RESOURCE_EXHAUSTED|UNAVAILABLE/i.test(parsed.message);
        if (!canFallback) throw primaryErr;
        usedModel = 'gemini-3.5-flash-lite';
        response = await ai.models.generateContent({
          model: usedModel,
          contents: docContents,
        });
      }

      res.json({
        model: usedModel,
        fileName,
        mimeType,
        bytes: buffer.byteLength,
        analysis: response.text?.trim() || 'No text returned from model.',
      });
    } catch (err) {
      sendError(res, err, 'Document analysis failed');
    } finally {
      if (tempFilePath) {
        await fs.unlink(tempFilePath).catch(() => {});
      }
    }
  });

  // 4. Deep Research Agent (deep-research-preview-04-2026)
  router.post('/research/start', expensiveAiLimiter.middleware, async (req, res) => {
    try {
      const topic = sanitizeUserPrompt(req.body?.topic, 2000);
      if (!topic) {
        return res.status(400).json({ error: 'Research topic is required.' });
      }
      const { ai } = getGeminiClients();
      const interaction = await ai.interactions.create({
        input: topic,
        agent: 'deep-research-preview-04-2026',
        background: true,
        agent_config: {
          type: 'deep-research',
          thinking_summaries: 'auto',
          visualization: 'auto',
        },
      });

      res.json({
        interactionId: interaction.id,
        status: interaction.status,
      });
    } catch (err) {
      sendError(res, err, 'Failed to launch Deep Research job');
    }
  });

  router.get('/research/:id', async (req, res) => {
    try {
      const id = req.params.id;
      if (!isValidInteractionId(id)) {
        return res.status(400).json({ error: 'Invalid interaction ID format.' });
      }
      const { ai } = getGeminiClients();
      const interaction = await ai.interactions.get(id);

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      const textSteps: string[] = [];
      const thoughts: string[] = [];
      const images: string[] = [];

      for (const step of steps as unknown as Record<string, unknown>[]) {
        if (step.type === 'model_output' && Array.isArray(step.content)) {
          for (const block of step.content as Record<string, unknown>[]) {
            if (block.type === 'text' && typeof block.text === 'string') {
              textSteps.push(block.text);
            } else if (block.type === 'image' && typeof block.data === 'string' && typeof block.mime_type === 'string') {
              images.push(`data:${block.mime_type};base64,${block.data}`);
            }
          }
        } else if (step.type === 'thought' && Array.isArray(step.summary)) {
          for (const s of step.summary as Record<string, unknown>[]) {
            if (typeof s.text === 'string') thoughts.push(s.text);
          }
        }
      }

      res.json({
        interactionId: interaction.id,
        status: interaction.status,
        report: textSteps.join('\n\n'),
        stepCount: textSteps.length,
        thoughts,
        images,
      });
    } catch (err) {
      sendError(res, err, 'Failed to poll Deep Research status');
    }
  });

  // 5. Multimodal Search & Match (gemini-embedding-2 across text, images, audio)
  router.post('/embeddings/rank', expensiveAiLimiter.middleware, async (req, res) => {
    try {
      const queryText = sanitizeUserPrompt(req.body?.queryText, 1200);
      let queryImageDataUrl: { mimeType: string; base64: string } | null = null;
      if (typeof req.body?.queryImageDataUrl === 'string' && req.body.queryImageDataUrl.trim()) {
        const decoded = decodeValidatedDataUrl(req.body.queryImageDataUrl, {
          allowedMimes: ALLOWED_IMAGE_MIMES,
          maxBytes: MAX_IMAGE_BYTES,
        });
        if (!decoded.ok) return res.status(decoded.status).json({ error: decoded.error });
        queryImageDataUrl = decoded.value;
      }
      let queryAudioDataUrl: { mimeType: string; base64: string } | null = null;
      if (typeof req.body?.queryAudioDataUrl === 'string' && req.body.queryAudioDataUrl.trim()) {
        const decoded = decodeValidatedDataUrl(req.body.queryAudioDataUrl, {
          allowedMimes: ALLOWED_AUDIO_MIMES,
          maxBytes: MAX_AUDIO_BYTES,
        });
        if (!decoded.ok) return res.status(decoded.status).json({ error: decoded.error });
        queryAudioDataUrl = decoded.value;
      }
      if (!queryText && !queryImageDataUrl && !queryAudioDataUrl) {
        return res.status(400).json({ error: 'Provide queryText, queryImageDataUrl, and/or queryAudioDataUrl.' });
      }

      const rawCorpus = Array.isArray(req.body?.corpus)
        ? (req.body.corpus as Record<string, unknown>[]).slice(0, 24)
        : [];
      if (rawCorpus.length === 0) {
        return res.status(400).json({ error: 'Provide at least one corpus item to match against.' });
      }

      const { ai } = getGeminiClients();

      const embedOne = async (
        text?: string,
        imageData?: { mimeType: string; base64: string } | null,
        audioData?: { mimeType: string; base64: string } | null
      ): Promise<number[]> => {
        const parts: Part[] = [];
        if (text) parts.push({ text });
        if (imageData) parts.push({ inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } });
        if (audioData) parts.push({ inlineData: { mimeType: audioData.mimeType, data: audioData.base64 } });
        const result = await ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: [{ role: 'user', parts }],
        });
        const vec = result.embeddings?.[0]?.values ?? [];
        return vec;
      };

      const queryVector = await embedOne(queryText || undefined, queryImageDataUrl, queryAudioDataUrl);
      if (queryVector.length === 0) {
        return res.status(502).json({ error: 'Model returned empty query embedding.' });
      }

      const sanitizedCorpus = rawCorpus.map((item, idx) => {
        const itemId = sanitizeUserPrompt(item.id, 80) || `item_${idx}`;
        const itemTitle = sanitizeUserPrompt(item.title, 140) || `Record ${idx + 1}`;
        const itemText = sanitizeUserPrompt(item.text, 1000);
        let itemImage: { mimeType: string; base64: string } | null = null;
        if (typeof item.imageDataUrl === 'string' && item.imageDataUrl.trim()) {
          const d = decodeValidatedDataUrl(item.imageDataUrl, {
            allowedMimes: ALLOWED_IMAGE_MIMES,
            maxBytes: MAX_IMAGE_BYTES,
          });
          if (!d.ok) throw new Error(d.error);
          itemImage = d.value;
        }
        let itemAudio: { mimeType: string; base64: string } | null = null;
        if (typeof item.audioDataUrl === 'string' && item.audioDataUrl.trim()) {
          const d = decodeValidatedDataUrl(item.audioDataUrl, {
            allowedMimes: ALLOWED_AUDIO_MIMES,
            maxBytes: MAX_AUDIO_BYTES,
          });
          if (!d.ok) throw new Error(d.error);
          itemAudio = d.value;
        }
        return { itemId, itemTitle, itemText, itemImage, itemAudio };
      });

      const ranked = await Promise.all(
        sanitizedCorpus.map(async (entry) => {
          const vec = await embedOne(entry.itemText || entry.itemTitle, entry.itemImage, entry.itemAudio);
          const score = cosineSimilarity(queryVector, vec);
          return {
            id: entry.itemId,
            title: entry.itemTitle,
            text: entry.itemText,
            hasImage: Boolean(entry.itemImage),
            hasAudio: Boolean(entry.itemAudio),
            score,
          };
        })
      );

      ranked.sort((a, b) => b.score - a.score);
      res.json({
        model: 'gemini-embedding-2',
        dimensions: queryVector.length,
        results: ranked,
      });
    } catch (err) {
      sendError(res, err, 'Multimodal embedding comparison failed');
    }
  });

  // 6. Music Generation (lyria-3-clip-preview / lyria-3-pro-preview)
  router.post('/music/generate', expensiveAiLimiter.middleware, async (req, res) => {
    try {
      const prompt = sanitizeUserPrompt(req.body?.prompt, 1500);
      if (!prompt) {
        return res.status(400).json({ error: 'Music prompt is required.' });
      }
      const model = req.body?.model === 'lyria-3-pro-preview' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';
      let referenceImage: { mimeType: string; base64: string } | null = null;
      if (typeof req.body?.referenceImage === 'string' && req.body.referenceImage.trim()) {
        const decoded = decodeValidatedDataUrl(req.body.referenceImage, {
          allowedMimes: ALLOWED_IMAGE_MIMES,
          maxBytes: MAX_IMAGE_BYTES,
        });
        if (!decoded.ok) return res.status(decoded.status).json({ error: decoded.error });
        referenceImage = decoded.value;
      }

      const { ai } = getGeminiClients();
      const parts: Part[] = [{ text: prompt }];
      if (referenceImage) {
        parts.push({ inlineData: { mimeType: referenceImage.mimeType, data: referenceImage.base64 } });
      }

      // Note: Do NOT pass responseModalities to Lyria 3
      const stream = await ai.models.generateContentStream({
        model,
        contents: [{ role: 'user', parts }],
      });

      const audioChunks: Buffer[] = [];
      let audioMimeType = 'audio/mpeg';
      let lyrics = '';

      for await (const chunk of stream) {
        for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
          if (part.text) {
            lyrics += part.text;
          } else if (part.inlineData?.data) {
            if (part.inlineData.mimeType) audioMimeType = part.inlineData.mimeType;
            audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
          }
        }
      }

      if (audioChunks.length === 0) {
        return res.status(502).json({ error: 'Lyria returned no audio chunks.' });
      }

      const audioBuffer = Buffer.concat(audioChunks);
      res.json({
        model,
        mimeType: audioMimeType,
        audioDataUrl: `data:${audioMimeType};base64,${audioBuffer.toString('base64')}`,
        lyrics: lyrics.trim() || null,
      });
    } catch (err) {
      sendError(res, err, 'Music generation failed');
    }
  });

  // 7. Text-to-Video & Image-to-Video (gemini-omni-1.2-flash via Interactions API)
  router.post('/video/generate', expensiveAiLimiter.middleware, async (req, res) => {
    try {
      const prompt = sanitizeUserPrompt(req.body?.prompt, 1500);
      if (!prompt) {
        return res.status(400).json({ error: 'Video prompt is required.' });
      }
      const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
      const durationSec = typeof req.body?.duration === 'number' && req.body.duration >= 3 && req.body.duration <= 15 ? Math.round(req.body.duration) : 6;
      const duration = `${durationSec}s`;
      const allowedRes = new Set(['360p', '720p', '1080p', '4k']);
      const resolution = allowedRes.has(req.body?.resolution) ? String(req.body.resolution) : '720p';
      let sourceImage: { mimeType: string; base64: string } | null = null;
      if (typeof req.body?.sourceImage === 'string' && req.body.sourceImage.trim()) {
        const decoded = decodeValidatedDataUrl(req.body.sourceImage, {
          allowedMimes: ALLOWED_IMAGE_MIMES,
          maxBytes: MAX_IMAGE_BYTES,
        });
        if (!decoded.ok) return res.status(decoded.status).json({ error: decoded.error });
        sourceImage = decoded.value;
      }

      const input = sourceImage
        ? [
            { type: 'image' as const, data: sourceImage.base64, mime_type: sourceImage.mimeType },
            { type: 'text' as const, text: prompt },
          ]
        : prompt;

      const { ai } = getGeminiClients();
      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: aspectRatio,
            duration,
            resolution,
          } as unknown as Record<string, unknown>,
        },
        { timeout: 300_000 }
      );

      let videoDataUrl: string | null = null;
      let mimeType = 'video/mp4';

      const directVideo = (interaction as unknown as { output_video?: { data?: string; mime_type?: string } }).output_video;
      if (directVideo?.data) {
        mimeType = directVideo.mime_type || 'video/mp4';
        videoDataUrl = `data:${mimeType};base64,${directVideo.data}`;
      }

      if (!videoDataUrl) {
        for (const step of (interaction.steps ?? []) as unknown as Record<string, unknown>[]) {
          if (step.type === 'model_output' && Array.isArray(step.content)) {
            for (const block of step.content as Record<string, unknown>[]) {
              if (block.type === 'video' && typeof block.data === 'string') {
                mimeType = typeof block.mime_type === 'string' ? block.mime_type : 'video/mp4';
                videoDataUrl = `data:${mimeType};base64,${block.data}`;
                break;
              }
            }
          }
          if (videoDataUrl) break;
        }
      }

      if (!videoDataUrl) {
        return res.status(502).json({ error: 'Video generation returned no video output.' });
      }

      res.json({
        model: 'gemini-omni-1.2-flash',
        mimeType,
        videoDataUrl,
        aspectRatio,
        duration,
        resolution,
      });
    } catch (err) {
      sendError(res, err, 'Video generation failed');
    }
  });

  // 8. Audio File / Clip Transcription (gemini-3.5-transcribe)
  router.post('/transcribe', async (req, res) => {
    try {
      const decodedAudio = decodeValidatedDataUrl(req.body?.audioDataUrl, {
        allowedMimes: ALLOWED_AUDIO_MIMES,
        maxBytes: MAX_AUDIO_BYTES,
      });
      if (!decodedAudio.ok) {
        return res.status(decodedAudio.status).json({ error: decodedAudio.error });
      }
      const audio = decodedAudio.value;
      const prompt = sanitizeUserPrompt(req.body?.prompt, 500) || 'Transcribe the spoken environmental briefing verbatim with punctuation and speaker changes if present.';

      const { ai } = getGeminiClients();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: audio.mimeType, data: audio.base64 } },
              { text: prompt },
            ],
          },
        ],
      });

      res.json({
        model: 'gemini-3.5-transcribe',
        transcript: response.text?.trim() || '',
      });
    } catch (err) {
      sendError(res, err, 'Audio transcription failed');
    }
  });

  // 9. Standalone Search Grounding & Maps Grounding (never combine googleMaps + googleSearch; no responseSchema)
  router.post('/grounding', async (req, res) => {
    try {
      const query = sanitizeUserPrompt(req.body?.query, 1500);
      if (!query) {
        return res.status(400).json({ error: 'Query is required.' });
      }
      const mode = req.body?.mode === 'maps' ? 'maps' : 'search';
      const hasLat = req.body?.lat !== undefined && req.body?.lat !== null;
      const hasLon = req.body?.lon !== undefined && req.body?.lon !== null;
      const latNum = hasLat ? Number(req.body.lat) : null;
      const lonNum = hasLon ? Number(req.body.lon) : null;
      if (
        (hasLat && (!Number.isFinite(latNum) || (latNum as number) < -90 || (latNum as number) > 90)) ||
        (hasLon && (!Number.isFinite(lonNum) || (lonNum as number) < -180 || (lonNum as number) > 180))
      ) {
        return res.status(400).json({ error: 'Coordinates must satisfy lat in [-90, 90] and lon in [-180, 180].' });
      }
      const lat = latNum;
      const lon = lonNum;

      const { ai } = getGeminiClients();
      const tools = mode === 'maps' ? [{ googleMaps: {} }] : [{ googleSearch: {} }];
      const toolConfig =
        mode === 'maps' && lat !== null && lon !== null
          ? { retrievalConfig: { latLng: { latitude: lat, longitude: lon } } }
          : undefined;

      let usedModel = 'gemini-4-hydrogen';
      let response;
      const groundingConfig = {
        tools,
        ...(toolConfig ? { toolConfig } : {}),
      };
      try {
        response = await ai.models.generateContent({
          model: usedModel,
          contents: query,
          config: groundingConfig,
        });
      } catch (primaryErr) {
        const parsed = extractGeminiError(primaryErr, 'Primary grounding model failed');
        const canFallback =
          parsed.status === 429 ||
          parsed.status === 503 ||
          /429|RESOURCE_EXHAUSTED|UNAVAILABLE/i.test(parsed.message);
        if (!canFallback) throw primaryErr;
        usedModel = 'gemini-3.5-flash-lite';
        response = await ai.models.generateContent({
          model: usedModel,
          contents: query,
          config: groundingConfig,
        });
      }

      const groundingMeta = response.candidates?.[0]?.groundingMetadata as
        | {
            groundingChunks?: {
              web?: { uri?: string; title?: string };
              maps?: {
                uri?: string;
                title?: string;
                placeAnswerSources?: { reviewSnippets?: { content?: string; text?: string }[] };
              };
            }[];
            googleMapsWidgetContextToken?: string;
          }
        | undefined;

      const citations: GroundingCitation[] = [];
      for (const chunk of groundingMeta?.groundingChunks ?? []) {
        if (isSafeHttpUrl(chunk.web?.uri)) {
          citations.push({
            type: 'web',
            title: chunk.web.title || chunk.web.uri,
            uri: chunk.web.uri,
          });
        }
        if (isSafeHttpUrl(chunk.maps?.uri)) {
          const snippets = (chunk.maps.placeAnswerSources?.reviewSnippets ?? [])
            .map((r) => r.content || r.text || '')
            .filter(Boolean);
          citations.push({
            type: 'maps',
            title: chunk.maps.title || 'Google Maps Place',
            uri: chunk.maps.uri,
            ...(snippets.length > 0 ? { reviewSnippets: snippets } : {}),
          });
        }
      }

      res.json({
        model: usedModel,
        mode,
        answer: response.text?.trim() || '',
        citations,
        googleMapsWidgetContextToken: groundingMeta?.googleMapsWidgetContextToken ?? null,
      });
    } catch (err) {
      sendError(res, err, 'Grounded query failed');
    }
  });

  // 10. Genie 4 Ephemeral Auth Token Provisioner (models/genie-4)
  router.post('/genie/session', expensiveAiLimiter.middleware, async (_req, res) => {
    try {
      const { liveAi } = getGeminiClients();
      const interaction = await liveAi.interactions.create({
        model: 'models/genie-4',
        api_version: 'v1beta',
      });
      const tokenResp = await liveAi.interactions.authTokens.create(interaction.id, {
        api_version: 'v1beta',
      });

      res.json({
        interactionId: interaction.id,
        authToken: tokenResp.auth_token,
        expiresAt: tokenResp.expires_at ?? null,
      });
    } catch (err) {
      sendError(res, err, 'Failed to initialize Genie 4 interactive world session');
    }
  });

  return router;
}
