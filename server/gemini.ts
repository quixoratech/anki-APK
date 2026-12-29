import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import type { AIAnalysisRecord, AISuggestionFile, ProjectRecord } from '../src/shared/types.js';
import { validateAISuggestedFile } from '../src/shared/validators.js';

const rateLimitBuckets = new Map<string, number[]>();

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function checkRateLimit(clientKey: string, maxPerHour: number): boolean {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const recent = (rateLimitBuckets.get(clientKey) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxPerHour) {
    rateLimitBuckets.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  rateLimitBuckets.set(clientKey, recent);
  return true;
}

export interface AIRequestInput {
  project: ProjectRecord;
  task: AIAnalysisRecord['task'];
  model: 'gemini-helium' | 'gemini-3.5-flash-lite';
  extraContext?: string;
  clientKey: string;
  rateLimitPerHour: number;
}

const RESPONSE_SCHEMA = {
  type: 'object' as const,
  properties: {
    summary: { type: 'string' as const, description: 'Clear plain-language analysis summary.' },
    recommendations: {
      type: 'array' as const,
      items: { type: 'string' as const },
      description: 'Ordered actionable steps to improve Android build readiness.',
    },
    suggestedFiles: {
      type: 'array' as const,
      items: {
        type: 'object' as const,
        properties: {
          path: { type: 'string' as const, description: 'Relative path inside android/, .github/workflows/, or config root.' },
          reason: { type: 'string' as const, description: 'Why this file helps compatibility.' },
          content: { type: 'string' as const, description: 'Complete safe file contents with no hardcoded secrets.' },
        },
        required: ['path', 'reason', 'content'],
      },
    },
    limitations: {
      type: 'array' as const,
      items: { type: 'string' as const },
      description: 'Honest technical blockers or external requirements.',
    },
  },
  required: ['summary', 'recommendations', 'suggestedFiles', 'limitations'],
};

export async function runGeminiAnalysis(req: AIRequestInput): Promise<AIAnalysisRecord> {
  const id = `ai_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();

  if (!checkRateLimit(req.clientKey, req.rateLimitPerHour)) {
    return {
      id,
      projectId: req.project.id,
      task: req.task,
      model: req.model,
      status: 'rate-limited',
      createdAt,
      summary: `AI request limit reached (${req.rateLimitPerHour} requests/hour).`,
      recommendations: ['Continue using deterministic project analysis and conversion adapters while waiting for the window to reset.'],
      suggestedFiles: [],
      limitations: ['Server-side rate limiting protects API quotas.'],
      errorMessage: 'Rate limit exceeded. Try again later.',
    };
  }

  const ai = getAiClient();
  if (!ai) {
    return {
      id,
      projectId: req.project.id,
      task: req.task,
      model: req.model,
      status: 'unavailable',
      createdAt,
      summary: 'Gemini API is not configured on this server. Deterministic project analysis remains available.',
      recommendations: [
        'Configure GEMINI_API_KEY in your server environment (or AI Studio Settings > Secrets) to enable AI explanations and repair proposals.',
        'All core framework detection, wrapper generation, and ZIP packaging work without Gemini.',
      ],
      suggestedFiles: [],
      limitations: ['AI-assisted analysis and config repair require a server-side GEMINI_API_KEY.'],
      errorMessage: 'GEMINI_API_KEY is missing on the server.',
    };
  }

  const started = Date.now();
  const safeContext = JSON.stringify({
    projectName: req.project.name,
    projectType: req.project.analysis.projectType,
    framework: req.project.analysis.framework,
    frameworkVersion: req.project.analysis.frameworkVersion,
    recommendedAdapter: req.project.analysis.recommendedAdapter,
    supportLevel: req.project.analysis.supportLevel,
    entryPoint: req.project.analysis.mainEntryPoint,
    missingConfigs: req.project.analysis.missingConfigs,
    warnings: req.project.analysis.warnings,
    blockers: req.project.analysis.blockers,
    backendRequirements: req.project.analysis.backendRequirements,
    envVarNamesOnly: req.project.analysis.envVarsDetected,
    androidConfig: {
      packageId: req.project.androidConfig.packageId,
      minSdk: req.project.androidConfig.minSdk,
      targetSdk: req.project.androidConfig.targetSdk,
      permissions: req.project.androidConfig.permissions,
    },
    extraContext: req.extraContext ? req.extraContext.slice(0, 6000) : undefined,
  });

  const taskInstruction: Record<AIAnalysisRecord['task'], string> = {
    'explain-project': 'Explain the project structure, Android compatibility findings, and the safest packaging route.',
    'repair-config': 'Propose minimal, safe Android wrapper or config file repairs (only inside android/, capacitor.config.json, .github/workflows/, manifest.json, or next.config.*).',
    'explain-log': 'Summarize the provided build/preflight log, identify root causes, and list concrete remediation steps.',
    'summarize-qa': 'Summarize QA findings, prioritize blockers and security issues, and outline release-readiness actions.',
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);

    let interaction;
    try {
      interaction = await ai.interactions.create({
        model: req.model,
        system_instruction:
          'You are an Android build engineer assisting ANKI APK. Be strictly honest about limitations: never claim a build succeeded or generate fake signing keys/secrets. Never output shell pipe-to-shell commands or destructive file commands. Return valid JSON matching the requested schema.',
        input: `Task: ${taskInstruction[req.task]}\n\nProject context:\n${safeContext}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
        generation_config: {
          thinking_level: req.model === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty text output.');
    }

    const parsed = JSON.parse(rawText) as {
      summary?: string;
      recommendations?: string[];
      suggestedFiles?: Array<{ path: string; reason: string; content: string }>;
      limitations?: string[];
    };

    // Treat every AI-generated file as untrusted input and validate strictly
    const validatedFiles: AISuggestionFile[] = (Array.isArray(parsed.suggestedFiles) ? parsed.suggestedFiles : []).slice(0, 6).map((f) => {
      const check = validateAISuggestedFile(f.path, f.content);
      return {
        path: String(f.path || '').slice(0, 200),
        reason: String(f.reason || '').slice(0, 400),
        content: String(f.content || ''),
        safetyStatus: check.safe ? 'safe' : 'rejected',
        safetyNotes: check.notes,
      };
    });

    return {
      id,
      projectId: req.project.id,
      task: req.task,
      model: req.model,
      status: 'completed',
      createdAt,
      summary: String(parsed.summary || 'Analysis completed.'),
      recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.map(String).slice(0, 10) : [],
      suggestedFiles: validatedFiles,
      limitations: Array.isArray(parsed.limitations) ? parsed.limitations.map(String).slice(0, 10) : [],
      latencyMs: Date.now() - started,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
    const statusCode = (err && typeof err === 'object' && 'status' in err) ? Number((err as { status: unknown }).status) : undefined;
    let friendly = 'Gemini analysis request failed. Deterministic analysis remains available.';
    let resultStatus: AIAnalysisRecord['status'] = 'error';

    if (statusCode === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
      resultStatus = 'rate-limited';
      friendly = 'Gemini API quota or rate limit was reached. Check your API billing tier or retry later.';
    } else if (statusCode === 403 || statusCode === 400 && /API_KEY_INVALID|key/i.test(message)) {
      friendly = 'Gemini API key was rejected. Verify GEMINI_API_KEY in Settings > Secrets.';
    } else if (statusCode === 404) {
      friendly = `Requested model (${req.model}) returned not found. Try switching to gemini-helium.`;
    } else if (/abort|timeout/i.test(message)) {
      friendly = 'Gemini API request timed out after 30 seconds.';
    }

    return {
      id,
      projectId: req.project.id,
      task: req.task,
      model: req.model,
      status: resultStatus,
      createdAt,
      summary: friendly,
      recommendations: ['Use the deterministic adapter configuration generator while the AI service is unavailable.'],
      suggestedFiles: [],
      limitations: ['AI assistant is optional and not required for deterministic analysis.'],
      errorMessage: message.slice(0, 240),
      latencyMs: Date.now() - started,
    };
  }
}
