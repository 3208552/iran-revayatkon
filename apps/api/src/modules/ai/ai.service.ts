import { exec, execFileSync } from 'node:child_process';
import { existsSync, createReadStream, readFileSync } from 'node:fs';
import { join, parse } from 'node:path';
import { promisify } from 'node:util';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ffmpegPath from 'ffmpeg-static';
import ffmpeg from 'fluent-ffmpeg';
import OpenAI from 'openai';
import {
  createHeuristicSummary,
  createTitle,
  extractKeywords,
  guessCategory,
  scoreNarrativeQuality,
} from '../../common/utils/text.utils';

const execAsync = promisify(exec);

function resolveFfmpegBinary() {
  const candidates = Array.from(
    new Set([process.env.FFMPEG_PATH, 'ffmpeg', ffmpegPath ?? undefined].filter(Boolean) as string[]),
  );

  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['-version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try the next candidate until we find one that works on this machine.
    }
  }

  return null;
}

type NarrativeInsightsInput = {
  text: string;
  city?: string | null;
  answersCount: number;
};

type NarrativeInsights = {
  title: string;
  summary: string;
  keywords: string[];
  categoryTitle: string;
  suggestions: string;
  qualityScore: number;
};

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly openAIClient?: OpenAI;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (apiKey) {
      this.openAIClient = new OpenAI({ apiKey });
    }

    const workingFfmpeg = resolveFfmpegBinary();
    if (workingFfmpeg) {
      ffmpeg.setFfmpegPath(workingFfmpeg);
    }
  }

  async extractAudioIfNeeded(filePath: string, mimeType: string) {
    if (!mimeType.startsWith('video/')) {
      return filePath;
    }

    const outputPath = join(parse(filePath).dir, `${parse(filePath).name}.mp3`);
    if (existsSync(outputPath)) {
      return outputPath;
    }

    await new Promise<void>((resolve, reject) => {
      ffmpeg(filePath)
        .noVideo()
        .audioCodec('libmp3lame')
        .format('mp3')
        .save(outputPath)
        .on('end', () => resolve())
        .on('error', (error) => reject(error));
    });

    return outputPath;
  }

  async transcribeFile(filePath: string) {
    if (this.openAIClient) {
      try {
        return await this.transcribeWithOpenAI(filePath);
      } catch (error) {
        this.logger.warn(`OpenAI transcription failed: ${String(error)}`);
      }
    }

    if (this.localTranscriptionCommand) {
      try {
        return await this.transcribeWithCli(filePath);
      } catch (error) {
        this.logger.warn(`Local transcription failed: ${String(error)}`);
      }
    }

    return '';
  }

  private async transcribeWithOpenAI(filePath: string) {
    if (!this.openAIClient) {
      return '';
    }

    const transcriptionModel = this.configService.get<string>(
      'OPENAI_TRANSCRIPTION_MODEL',
      'whisper-1',
    );

    const response = await this.openAIClient.audio.transcriptions.create({
      file: createReadStream(filePath),
      model: transcriptionModel,
      language: 'fa',
      prompt:
        'این فایل شامل روایت‌های عمومی مردم ایران از جنگ و مقاومت است. لطفا با دقت بالا به فارسی پیاده‌سازی کن.',
    });

    return response.text;
  }

  private get localTranscriptionCommand() {
    return this.configService.get<string>('LOCAL_TRANSCRIPTION_COMMAND');
  }

  private get localTranscriptionTimeoutMs() {
    return Number(
      this.configService.get<string>(
        'LOCAL_TRANSCRIPTION_TIMEOUT_MS',
        '600000',
      ),
    );
  }

  private quoteShellValue(value: string) {
    return `"${value.replace(/(["`$])/g, '\\$1')}"`;
  }

  private replaceCommandPlaceholders(
    template: string,
    values: Record<string, string>,
  ) {
    return Object.entries(values).reduce(
      (command, [key, value]) => command.replaceAll(`{${key}}`, value),
      template,
    );
  }

  private readCliTranscriptionCandidate(candidatePath: string) {
    if (!existsSync(candidatePath)) {
      return '';
    }

    const content = readFileSync(candidatePath, 'utf8').trim();
    if (!content) {
      return '';
    }

    if (candidatePath.endsWith('.json')) {
      try {
        const parsed = JSON.parse(content) as { text?: string };
        return String(parsed.text ?? '').trim();
      } catch {
        return '';
      }
    }

    return content;
  }

  private async transcribeWithCli(filePath: string) {
    const commandTemplate = this.localTranscriptionCommand;
    if (!commandTemplate) {
      return '';
    }

    const inputParts = parse(filePath);
    const outputPath = join(
      inputParts.dir,
      `${inputParts.name}.transcription.txt`,
    );
    const outputDir = inputParts.dir;
    const command = this.replaceCommandPlaceholders(commandTemplate, {
      input: this.quoteShellValue(filePath),
      output: this.quoteShellValue(outputPath),
      output_dir: outputDir,
      output_dir_q: this.quoteShellValue(outputDir),
      input_dir: inputParts.dir,
      input_dir_q: this.quoteShellValue(inputParts.dir),
      input_base: inputParts.name,
      input_base_q: this.quoteShellValue(inputParts.name),
      language: 'fa',
      language_q: this.quoteShellValue('fa'),
    });

    const { stdout, stderr } = await execAsync(command, {
      timeout: this.localTranscriptionTimeoutMs,
      windowsHide: true,
    });

    const candidates = Array.from(
      new Set([
        outputPath,
        join(outputDir, `${inputParts.name}.txt`),
        join(outputDir, `${inputParts.name}.json`),
      ]),
    );

    for (const candidate of candidates) {
      const content = this.readCliTranscriptionCandidate(candidate);
      if (content) {
        return content;
      }
    }

    const stdoutText = stdout.trim();
    if (stdoutText) {
      return stdoutText;
    }

    if (stderr.trim()) {
      this.logger.warn(
        `Local transcription command produced stderr: ${stderr}`,
      );
    }

    return '';
  }

  async generateInsights(
    input: NarrativeInsightsInput,
  ): Promise<NarrativeInsights> {
    const fallback: NarrativeInsights = {
      title: createTitle(input.text, input.city),
      summary: createHeuristicSummary(input.text),
      keywords: extractKeywords(input.text),
      categoryTitle: guessCategory(input.text),
      suggestions:
        input.text.length < 120
          ? 'برای غنی‌تر شدن روایت، جزئیات زمان، مکان، نقش افراد و احساسات حاکم بر صحنه را اضافه کنید.'
          : 'روایت ساختار خوبی دارد؛ افزودن نام افراد، تاریخ تقریبی و جزئیات مکان می‌تواند ارزش پژوهشی آن را بالاتر ببرد.',
      qualityScore: scoreNarrativeQuality(input.text, input.answersCount),
    };

    if (!this.openAIClient) {
      return fallback;
    }

    try {
      const response = await this.openAIClient.chat.completions.create({
        model: this.configService.get<string>(
          'OPENAI_SUMMARY_MODEL',
          'gpt-4.1-mini',
        ),
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are an expert Persian archival editor. Return only valid JSON with keys: title, summary, keywords, categoryTitle, suggestions, qualityScore. qualityScore must be a number between 0 and 100. Keep all text in Persian.',
          },
          {
            role: 'user',
            content: `city: ${input.city ?? 'نامشخص'}\ntext:\n${input.text.slice(0, 12000)}`,
          },
        ],
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        return fallback;
      }

      const parsed = JSON.parse(content) as Partial<NarrativeInsights>;
      return {
        title: parsed.title || fallback.title,
        summary: parsed.summary || fallback.summary,
        keywords: Array.isArray(parsed.keywords)
          ? parsed.keywords.slice(0, 8).map(String)
          : fallback.keywords,
        categoryTitle: parsed.categoryTitle || fallback.categoryTitle,
        suggestions: parsed.suggestions || fallback.suggestions,
        qualityScore:
          typeof parsed.qualityScore === 'number'
            ? Math.max(0, Math.min(100, Math.round(parsed.qualityScore)))
            : fallback.qualityScore,
      };
    } catch (error) {
      this.logger.warn(`AI insight generation failed: ${String(error)}`);
      return fallback;
    }
  }
}
