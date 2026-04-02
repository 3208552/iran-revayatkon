import { execFile, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import ffmpeg from 'fluent-ffmpeg';
import ffprobeStatic from 'ffprobe-static';

let ffmpegConfigured = false;
const execFileAsync = promisify(execFile);

function resolveExecutable(candidates: Array<string | undefined>, versionArgs: string[]) {
  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }

    try {
      execFileSync(candidate, versionArgs, { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try the next candidate until we find a working binary.
    }
  }

  return null;
}

function configureFfmpeg() {
  if (ffmpegConfigured) {
    return;
  }

  const workingFfmpeg = resolveExecutable(
    [process.env.FFMPEG_PATH, 'ffmpeg', ffmpegPath ?? undefined],
    ['-version'],
  );
  if (workingFfmpeg) {
    ffmpeg.setFfmpegPath(workingFfmpeg);
  }

  const workingFfprobe = resolveExecutable(
    [process.env.FFPROBE_PATH, 'ffprobe', ffprobeStatic.path ?? undefined],
    ['-version'],
  );
  if (workingFfprobe) {
    ffmpeg.setFfprobePath(workingFfprobe);
  }

  ffmpegConfigured = true;
}

async function withTempFile<T>(
  fileName: string,
  buffer: Buffer,
  callback: (inputPath: string, tempDir: string) => Promise<T>,
) {
  const tempDir = await mkdtemp(join(tmpdir(), 'revayatbot-media-'));
  const inputPath = join(tempDir, fileName);

  try {
    await writeFile(inputPath, buffer);
    return await callback(inputPath, tempDir);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function getDurationViaCli(inputPath: string) {
  const candidates = Array.from(
    new Set([ffprobeStatic.path, 'ffprobe'].filter(Boolean) as string[]),
  );

  for (const binaryPath of candidates) {
    try {
      const { stdout } = await execFileAsync(binaryPath, [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        inputPath,
      ]);
      const parsed = Number.parseFloat(String(stdout).trim());
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    } catch {
      // Try the next binary candidate.
    }
  }

  throw new Error('Unable to read media duration with ffprobe.');
}

function parseFfmpegDuration(output: string) {
  const match = output.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i);
  if (!match) {
    return null;
  }

  const hours = Number.parseInt(match[1] ?? '0', 10);
  const minutes = Number.parseInt(match[2] ?? '0', 10);
  const seconds = Number.parseFloat(match[3] ?? '0');

  if (![hours, minutes, seconds].every(Number.isFinite)) {
    return null;
  }

  return hours * 3600 + minutes * 60 + seconds;
}

async function getDurationViaFfmpeg(inputPath: string) {
  const candidates = Array.from(
    new Set([process.env.FFMPEG_PATH, 'ffmpeg', ffmpegPath ?? undefined].filter(Boolean) as string[]),
  );

  for (const binaryPath of candidates) {
    try {
      const { stdout, stderr } = await execFileAsync(binaryPath, ['-i', inputPath]);
      const parsed = parseFfmpegDuration(`${stdout}\n${stderr}`);
      if (parsed && parsed > 0) {
        return parsed;
      }
    } catch (error) {
      const stderr =
        typeof error === 'object' &&
        error &&
        'stderr' in error &&
        typeof error.stderr === 'string'
          ? error.stderr
          : '';
      const stdout =
        typeof error === 'object' &&
        error &&
        'stdout' in error &&
        typeof error.stdout === 'string'
          ? error.stdout
          : '';
      const parsed = parseFfmpegDuration(`${stdout}\n${stderr}`);
      if (parsed && parsed > 0) {
        return parsed;
      }
    }
  }

  throw new Error('Unable to read media duration with ffmpeg.');
}

export async function getMediaDurationSeconds(
  fileName: string,
  buffer: Buffer,
) {
  configureFfmpeg();

  return withTempFile(fileName, buffer, async (inputPath) => {
    try {
      const metadata = await new Promise<ffmpeg.FfprobeData>((resolve, reject) => {
        ffmpeg.ffprobe(inputPath, (error, data) => {
          if (error) {
            reject(error);
            return;
          }
          resolve(data);
        });
      });

      const duration = metadata.format.duration ?? 0;
      if (Number.isFinite(duration) && duration > 0) {
        return duration;
      }
    } catch {
      // Fall through to the CLI fallback below.
    }

    try {
      return await getDurationViaCli(inputPath);
    } catch {
      return getDurationViaFfmpeg(inputPath);
    }
  });
}

export async function compressVideoBuffer(input: {
  fileName: string;
  buffer: Buffer;
}) {
  configureFfmpeg();

  return withTempFile(input.fileName, input.buffer, async (inputPath, tempDir) => {
    const parsed = parse(input.fileName);
    const outputPath = join(tempDir, `${parsed.name || 'video'}.optimized.mp4`);

    await new Promise<void>((resolve, reject) => {
      ffmpeg(inputPath)
        .outputOptions([
          '-movflags +faststart',
          '-preset veryfast',
          '-crf 30',
          '-maxrate 1200k',
          '-bufsize 2400k',
        ])
        .videoCodec('libx264')
        .audioCodec('aac')
        .audioBitrate('96k')
        .format('mp4')
        .save(outputPath)
        .on('end', () => resolve())
        .on('error', (error) => reject(error));
    });

    const buffer = await readFile(outputPath);
    return {
      buffer,
      fileName: `${parsed.name || 'video'}.mp4`,
      mimeType: 'video/mp4',
    };
  });
}
