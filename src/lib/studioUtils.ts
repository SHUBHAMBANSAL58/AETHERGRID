export function cosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    if (!Number.isFinite(va) || !Number.isFinite(vb)) continue;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA <= 0 || normB <= 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface RankedSimilarityItem<T> {
  id: string;
  score: number;
  item: T;
}

export function rankBySimilarity<T>(
  queryVector: number[],
  candidates: { id: string; vector: number[]; item: T }[],
  limit = 10
): RankedSimilarityItem<T>[] {
  return candidates
    .map((c) => ({
      id: c.id,
      score: cosineSimilarity(queryVector, c.vector),
      item: c.item,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit));
}

export interface SvgLayerDescriptor {
  key: string;
  id: string;
  label: string;
  visible: boolean;
  index: number;
}

export interface SvgTextDescriptor {
  index: number;
  text: string;
}

export const OFFLINE_SCHEMATIC_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480" width="800" height="480">
  <g id="layer-backdrop" data-layer-name="Atmospheric Horizon">
    <rect x="0" y="0" width="800" height="480" fill="#07111f" rx="18"/>
    <circle cx="640" cy="110" r="56" fill="#0e7490" opacity="0.28"/>
    <path d="M0 360 Q220 300 420 345 T800 320 L800 480 L0 480 Z" fill="#0f2942"/>
  </g>
  <g id="layer-radar-sweep" data-layer-name="Doppler Rings">
    <circle cx="400" cy="240" r="180" fill="none" stroke="#22d3ee" data-accent="true" stroke-width="1.5" stroke-dasharray="6 6" opacity="0.45"/>
    <circle cx="400" cy="240" r="115" fill="none" stroke="#2dd4bf" data-accent="true" stroke-width="1.5" opacity="0.55"/>
    <line x1="400" y1="60" x2="400" y2="420" stroke="#38bdf8" stroke-width="1" opacity="0.25"/>
    <line x1="220" y1="240" x2="580" y2="240" stroke="#38bdf8" stroke-width="1" opacity="0.25"/>
  </g>
  <g id="layer-sensor-node" data-layer-name="Station Beacon">
    <polygon points="400,196 436,262 364,262" fill="#06b6d4" stroke="#cffafe" data-accent="true" stroke-width="2"/>
    <circle cx="400" cy="240" r="12" fill="#fbbf24"/>
  </g>
  <g id="layer-telemetry-labels" data-layer-name="Annotation Callouts">
    <text x="44" y="64" fill="#e2e8f0" font-family="monospace" font-size="22" font-weight="bold">AETHERGRID LIDAR NODE // 04</text>
    <text x="44" y="96" fill="#38bdf8" font-family="monospace" font-size="14">TROPOSPHERIC BACKSCATTER &amp; PM2.5 COLUMN</text>
    <text x="438" y="245" fill="#fef08a" font-family="monospace" font-size="14">CORE TRANSDUCER</text>
  </g>
</svg>`;

export function stripDangerousSvgMarkup(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .trim();
}

export function decodeUtf8Base64(b64: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf-8');
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function parseSvgLayersFromString(svgMarkup: string): {
  layers: SvgLayerDescriptor[];
  texts: SvgTextDescriptor[];
} {
  const layers: SvgLayerDescriptor[] = [];
  const groupRegex = /<g\b([^>]*)>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = groupRegex.exec(svgMarkup)) !== null) {
    const attrs = match[1] ?? '';
    const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
    const nameMatch = attrs.match(/\bdata-layer-name=["']([^"']+)["']/i);
    const hidden = /\bdisplay\s*[:=]\s*["']?none/i.test(attrs) || /\bdata-hidden=["']true["']/i.test(attrs);
    const id = idMatch?.[1] || `layer_${idx + 1}`;
    const label = nameMatch?.[1] || id;
    layers.push({
      key: `${id}_${idx}`,
      id,
      label,
      visible: !hidden,
      index: idx,
    });
    idx++;
  }

  const texts: SvgTextDescriptor[] = [];
  const textRegex = /<text\b[^>]*>([\s\S]*?)<\/text>/gi;
  let tIdx = 0;
  let tMatch: RegExpExecArray | null;
  while ((tMatch = textRegex.exec(svgMarkup)) !== null) {
    const clean = (tMatch[1] ?? '')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
    texts.push({ index: tIdx++, text: clean });
  }

  return { layers, texts };
}

export function updateSvgTextByIndex(svgMarkup: string, targetIndex: number, nextValue: string): string {
  let current = 0;
  const escaped = nextValue
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return svgMarkup.replace(/(<text\b[^>]*>)([\s\S]*?)(<\/text>)/gi, (full, open, _body, close) => {
    if (current++ === targetIndex) {
      return `${open}${escaped}${close}`;
    }
    return full;
  });
}

export function clampFrameDt(rawDtSeconds: number): number {
  if (!Number.isFinite(rawDtSeconds) || rawDtSeconds < 0) return 0;
  return Math.min(rawDtSeconds, 0.05);
}
