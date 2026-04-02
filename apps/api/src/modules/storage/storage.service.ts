import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, join, parse, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

type StoredAsset = {
  storagePath: string;
  publicUrl: string | null;
  sizeBytes: number;
  originalName: string;
};

@Injectable()
export class StorageService {
  private readonly storageDriver: string;
  private readonly storagePath: string;
  private readonly s3Client?: S3Client;

  constructor(private readonly configService: ConfigService) {
    this.storageDriver = this.configService.get<string>(
      'STORAGE_DRIVER',
      'local',
    );
    this.storagePath = this.configService.get<string>(
      'STORAGE_PATH',
      './uploads',
    );

    if (this.storageDriver === 's3') {
      this.s3Client = new S3Client({
        region: this.configService.get<string>('S3_REGION', 'us-east-1'),
        endpoint: this.configService.get<string>('S3_ENDPOINT'),
        credentials: {
          accessKeyId: this.configService.get<string>('S3_ACCESS_KEY', ''),
          secretAccessKey: this.configService.get<string>('S3_SECRET_KEY', ''),
        },
        forcePathStyle: true,
      });
    }
  }

  private sanitizeFileName(fileName: string) {
    return basename(fileName).replace(/[^\w.-]/g, '_');
  }

  private buildStoredFileName(fileName: string) {
    const sanitized = this.sanitizeFileName(fileName);
    const parsed = parse(sanitized);
    const suffix = randomUUID().slice(0, 8);
    const baseName = parsed.name || 'media';
    return `${baseName}-${suffix}${parsed.ext}`;
  }

  private encodeStorageToken(storagePath: string) {
    return Buffer.from(storagePath, 'utf8').toString('base64url');
  }

  private decodeStorageToken(token: string) {
    return Buffer.from(token, 'base64url').toString('utf8');
  }

  private ensureAllowedLocalPath(storagePath: string) {
    if (this.storageDriver === 's3') {
      return;
    }

    const rootPath = resolve(this.storagePath);
    const candidatePath = resolve(storagePath);
    const allowed =
      candidatePath === rootPath || candidatePath.startsWith(`${rootPath}${sep}`);

    if (!allowed) {
      throw new BadRequestException('Invalid config asset path.');
    }
  }

  async saveBuffer(
    userId: string,
    submissionId: string,
    fileName: string,
    buffer: Buffer,
    mimeType: string,
  ): Promise<StoredAsset> {
    const safeFileName = this.sanitizeFileName(fileName);
    const storedFileName = this.buildStoredFileName(safeFileName);
    const objectKey = join(
      'uploads',
      userId,
      submissionId,
      storedFileName,
    ).replace(/\\/g, '/');

    if (this.storageDriver === 's3' && this.s3Client) {
      const bucket = this.configService.get<string>('S3_BUCKET', '');
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: objectKey,
          Body: buffer,
          ContentType: mimeType,
        }),
      );

      const publicBaseUrl =
        this.configService.get<string>('S3_PUBLIC_BASE_URL');
      return {
        storagePath: objectKey,
        publicUrl: publicBaseUrl ? `${publicBaseUrl}/${objectKey}` : null,
        sizeBytes: buffer.length,
        originalName: safeFileName,
      };
    }

    const targetPath = join(this.storagePath, userId, submissionId);
    await mkdir(targetPath, { recursive: true });
    const absoluteFilePath = join(targetPath, storedFileName);
    await writeFile(absoluteFilePath, buffer);

    return {
      storagePath: absoluteFilePath,
      publicUrl: null,
      sizeBytes: buffer.length,
      originalName: safeFileName,
    };
  }

  async saveText(
    userId: string,
    submissionId: string,
    fileName: string,
    text: string,
  ) {
    return this.saveBuffer(
      userId,
      submissionId,
      fileName,
      Buffer.from(text, 'utf8'),
      'text/plain; charset=utf-8',
    );
  }

  async saveConfigAsset(
    assetKey: string,
    fileName: string,
    buffer: Buffer,
    mimeType: string,
  ) {
    const stored = await this.saveBuffer(
      'config-assets',
      this.sanitizeFileName(assetKey || 'default'),
      fileName,
      buffer,
      mimeType,
    );

    return {
      ...stored,
      assetUrl: `/api/public/assets/config/${this.encodeStorageToken(stored.storagePath)}`,
    };
  }

  async readConfigAssetBuffer(token: string) {
    const storagePath = this.decodeStorageToken(token);
    this.ensureAllowedLocalPath(storagePath);

    return {
      storagePath,
      fileName: basename(storagePath),
      buffer: await this.readBuffer(storagePath),
    };
  }

  async readBuffer(storagePath: string) {
    if (this.storageDriver === 's3' && this.s3Client) {
      const bucket = this.configService.get<string>('S3_BUCKET', '');
      const response = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: storagePath,
        }),
      );

      const chunks: Buffer[] = [];
      for await (const chunk of response.Body as AsyncIterable<Buffer>) {
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    }

    return readFile(storagePath);
  }

  async deleteBuffer(storagePath: string) {
    if (this.storageDriver === 's3' && this.s3Client) {
      const bucket = this.configService.get<string>('S3_BUCKET', '');
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: storagePath,
        }),
      );
      return;
    }

    await rm(storagePath, { force: true });
  }

  async ensureLocalFile(storagePath: string, fileNameHint = 'media.bin') {
    if (this.storageDriver !== 's3') {
      return storagePath;
    }

    const buffer = await this.readBuffer(storagePath);
    const tempDirectory = join(tmpdir(), 'revayatbot');
    await mkdir(tempDirectory, { recursive: true });
    const tempFilePath = join(
      tempDirectory,
      this.sanitizeFileName(fileNameHint),
    );
    await writeFile(tempFilePath, buffer);
    return tempFilePath;
  }
}
