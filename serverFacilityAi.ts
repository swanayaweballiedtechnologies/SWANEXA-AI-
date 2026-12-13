/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type } from '@google/genai';

function resolveFacilityAiTarget(): { client: GoogleGenAI; model: string } | null {
  const gatewayBase = (process.env.NEON_AI_GATEWAY_BASE_URL || '').trim().replace(/\/+$/, '');
  const gatewayToken = (process.env.NEON_AI_GATEWAY_TOKEN || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (gatewayBase && gatewayToken) {
    return {
      model: 'gemini-3-flash',
      client: new GoogleGenAI({
        apiKey: gatewayToken,
        httpOptions: {
          baseUrl: `${gatewayBase}/gemini`,
          headers: {
            Authorization: `Bearer ${gatewayToken}`,
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }

  if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }

  return {
    model: 'gemini-4-hydrogen',
    client: new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    }),
  };
}

export interface ParsedFacilitySearchConstraints {
  facilityType?: string;
  minCapacity?: number;
  keywords: string[];
  summary: string;
  usedGemini: boolean;
}

export async function parseNaturalLanguageFacilityQuery(
  query: string
): Promise<ParsedFacilitySearchConstraints> {
  const trimmed = (query || '').trim();
  const target = resolveFacilityAiTarget();

  if (!target || !trimmed) {
    // Deterministic local NL parser when Gemini / Neon AI Gateway is unconfigured
    const lower = trimmed.toLowerCase();
    let facilityType = 'ALL';
    if (lower.includes('auditorium') || lower.includes('hall') || lower.includes('symposium')) facilityType = 'AUDITORIUM';
    else if (lower.includes('lab') || lower.includes('gpu') || lower.includes('compute') || lower.includes('robotics')) facilityType = 'LABORATORY';
    else if (lower.includes('meeting') || lower.includes('boardroom') || lower.includes('conference')) facilityType = 'MEETING_ROOM';
    else if (lower.includes('class') || lower.includes('lecture') || lower.includes('studio')) facilityType = 'CLASSROOM';

    const capMatch = lower.match(/(\d+)\s*(?:people|person|seats|students|attendees|participants|pax)/i);
    const minCapacity = capMatch ? Number(capMatch[1]) : 0;
    const stop = new Set(['find', 'need', 'with', 'for', 'room', 'facility', 'space', 'that', 'can', 'hold', 'people', 'students', 'seats', 'attendees', 'a', 'an', 'the', 'and', 'or']);
    const keywords = lower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stop.has(w) && !/^\d+$/.test(w))
      .slice(0, 6);

    return {
      facilityType,
      minCapacity,
      keywords,
      summary: `Deterministic match: type=${facilityType}, minCapacity=${minCapacity || 'any'}`,
      usedGemini: false,
    };
  }

  try {
    const response = await target.client.models.generateContent({
      model: target.model,
      contents: `Extract structured facility search filters from this campus room request: "${trimmed}"`,
      config: {
        systemInstruction:
          'You convert natural-language campus room booking searches into structured filter fields. Return valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            facilityType: {
              type: Type.STRING,
              description: 'One of ALL, CLASSROOM, LABORATORY, MEETING_ROOM, AUDITORIUM, STUDIO, SEMINAR_HALL',
            },
            minCapacity: {
              type: Type.INTEGER,
              description: 'Minimum participant capacity mentioned, or 0 if not mentioned.',
            },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Key equipment, features, or room attributes extracted.',
            },
            summary: {
              type: Type.STRING,
              description: 'Short 1-sentence summary of what was understood.',
            },
          },
        },
      },
    });
    const parsed = JSON.parse((response.text || '{}').trim());
    return {
      facilityType: typeof parsed.facilityType === 'string' ? parsed.facilityType.toUpperCase() : 'ALL',
      minCapacity: Number(parsed.minCapacity) || 0,
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.slice(0, 8) : [],
      summary: typeof parsed.summary === 'string' ? parsed.summary : trimmed,
      usedGemini: true,
    };
  } catch (err: any) {
    return {
      facilityType: 'ALL',
      minCapacity: 0,
      keywords: trimmed.toLowerCase().split(/\s+/).filter((w) => w.length >= 3).slice(0, 5),
      summary: `Gemini fallback active (${err?.message || 'upstream unavailable'}).`,
      usedGemini: false,
    };
  }
}

export async function generateRecommendationNarrativeWithGemini(payload: {
  requirements: Record<string, any>;
  topRecommendations: Array<{ name: string; code: string; score: number; available: boolean; reasons: string[]; conflicts: Array<{ message: string }> }>;
  alternativeSlots: Array<{ facilityName: string; startTime: string; endTime: string }>;
}): Promise<{ summary: string; resourceTips: string[]; usedGemini: boolean }> {
  const target = resolveFacilityAiTarget();
  const availableTop = payload.topRecommendations.filter((r) => r.available).slice(0, 3);

  const deterministicFallback = {
    summary: availableTop.length
      ? `Top deterministic recommendation: ${availableTop[0].name} (${availableTop[0].code}) scored ${availableTop[0].score}/100 with zero conflicts.`
      : `All primary facilities have conflicts for the requested time window. Review the ${payload.alternativeSlots.length} suggested open slots below.`,
    resourceTips: availableTop.slice(0, 2).map((r) => `${r.name}: ${r.reasons.join(' ')}`),
    usedGemini: false,
  };

  if (!target) {
    return deterministicFallback;
  }

  try {
    const response = await target.client.models.generateContent({
      model: target.model,
      contents: `Analyze these deterministic facility scoring results (do NOT invent availability; cite only verified candidates provided):\n${JSON.stringify(payload).slice(0, 5000)}`,
      config: {
        systemInstruction:
          'You are SWANEXA AI Facility Allocation Advisor. Summarize the top verified room choices, explain scheduling conflicts accurately, and suggest practical resource optimization tips.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            resourceTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    });
    const parsed = JSON.parse((response.text || '{}').trim());
    return {
      summary: typeof parsed.summary === 'string' && parsed.summary ? parsed.summary : deterministicFallback.summary,
      resourceTips: Array.isArray(parsed.resourceTips) && parsed.resourceTips.length ? parsed.resourceTips : deterministicFallback.resourceTips,
      usedGemini: true,
    };
  } catch {
    return deterministicFallback;
  }
}

export async function generateUtilizationNarrativeWithGemini(analytics: Record<string, any>): Promise<{
  insights: string[];
  usedGemini: boolean;
}> {
  const target = resolveFacilityAiTarget();
  const facList: any[] = Array.isArray(analytics?.facilityBreakdown) ? analytics.facilityBreakdown : [];
  const topFac = [...facList].sort((a, b) => b.utilizationPct - a.utilizationPct)[0];
  const lowFac = [...facList].sort((a, b) => a.utilizationPct - b.utilizationPct)[0];

  const fallbackInsights = [
    topFac
      ? `Highest demand facility: ${topFac.name} (${topFac.code}) at ${topFac.utilizationPct}% utilization (${topFac.bookedHours}h booked).`
      : 'No active facility booking hours recorded yet.',
    lowFac
      ? `Under-utilized capacity opportunity: ${lowFac.name} (${lowFac.code}) is currently at ${lowFac.utilizationPct}% utilization.`
      : 'Facility inventory distribution is balanced.',
    `Active maintenance blackouts: ${analytics?.activeMaintenanceBlocks || 0}.`,
  ];

  if (!target) {
    return { insights: fallbackInsights, usedGemini: false };
  }

  try {
    const response = await target.client.models.generateContent({
      model: target.model,
      contents: `Generate 3 concise operational recommendations based on this verified facility utilization snapshot:\n${JSON.stringify(analytics).slice(0, 4500)}`,
      config: {
        systemInstruction:
          'You provide concise, factual campus facility utilization recommendations grounded strictly in the provided analytics JSON.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            insights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    });
    const parsed = JSON.parse((response.text || '{}').trim());
    if (Array.isArray(parsed.insights) && parsed.insights.length > 0) {
      return { insights: parsed.insights.slice(0, 4), usedGemini: true };
    }
    return { insights: fallbackInsights, usedGemini: false };
  } catch {
    return { insights: fallbackInsights, usedGemini: false };
  }
}
