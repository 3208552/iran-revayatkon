import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';

describe('AiService', () => {
  it('returns empty text when no transcription provider is configured', async () => {
    const service = new AiService(new ConfigService({}));
    const transcript = await service.transcribeFile('missing.wav');
    expect(transcript).toBe('');
  });

  it('uses the configured local transcription command when OpenAI is unavailable', async () => {
    const workingDir = mkdtempSync(join(tmpdir(), 'revayatbot-ai-'));
    const inputFile = join(workingDir, 'sample.wav');
    writeFileSync(inputFile, 'fixture');

    try {
      const service = new AiService(
        new ConfigService({
          LOCAL_TRANSCRIPTION_COMMAND:
            "node -e \"require('node:fs').writeFileSync(process.argv[1], 'sample local transcript', 'utf8')\" {output}",
          LOCAL_TRANSCRIPTION_TIMEOUT_MS: '30000',
        }),
      );

      const transcript = await service.transcribeFile(inputFile);
      expect(transcript).toBe('sample local transcript');
    } finally {
      rmSync(workingDir, { recursive: true, force: true });
    }
  });

  it('supports output_dir and input_base placeholders for whisper-style commands', async () => {
    const workingDir = mkdtempSync(join(tmpdir(), 'revayatbot-ai-'));
    const inputFile = join(workingDir, 'voice sample.wav');
    writeFileSync(inputFile, 'fixture');

    try {
      const service = new AiService(
        new ConfigService({
          LOCAL_TRANSCRIPTION_COMMAND:
            "node -e \"const fs=require('node:fs'); const path=require('node:path'); fs.writeFileSync(path.join(process.argv[1], `${process.argv[2]}.txt`), 'placeholder transcript', 'utf8')\" {output_dir_q} {input_base_q}",
          LOCAL_TRANSCRIPTION_TIMEOUT_MS: '30000',
        }),
      );

      const transcript = await service.transcribeFile(inputFile);
      expect(transcript).toBe('placeholder transcript');
    } finally {
      rmSync(workingDir, { recursive: true, force: true });
    }
  });
});
