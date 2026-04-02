import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  BotSessionState,
  MediaKind,
  SubmissionContentType,
  SubmissionStatus,
  UserRole,
} from '../common/enums/app.enums';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', nullable: true, unique: true })
  baleUserId!: string | null;

  @Column({ type: 'varchar', nullable: true, unique: true })
  username!: string | null;

  @Column({ type: 'varchar', nullable: true, unique: true })
  login!: string | null;

  @Column({ type: 'varchar', nullable: true })
  displayName!: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone!: string | null;

  @Column({ type: 'varchar', nullable: true, select: false })
  passwordHash!: string | null;

  @Column({ type: 'varchar', default: UserRole.USER })
  role!: UserRole;

  @Column({ type: 'simple-json', nullable: true })
  permissions!: string[] | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'varchar', nullable: true })
  lastSeenAt!: string | null;

  @Column({ type: 'simple-json', nullable: true })
  metadata!: Record<string, unknown> | null;

  @OneToMany(() => Submission, (submission) => submission.user)
  submissions!: Submission[];

  @OneToMany(() => Submission, (submission) => submission.reviewer)
  reviewedSubmissions!: Submission[];

  @OneToMany(() => AdminLog, (adminLog) => adminLog.actor)
  adminLogs!: AdminLog[];

  @OneToOne(() => BotSession, (botSession) => botSession.user)
  botSession!: BotSession | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

@Entity('categories')
export class Category {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', unique: true })
  title!: string;

  @Column({ type: 'varchar', unique: true })
  slug!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'varchar', nullable: true })
  icon!: string | null;

  @Column({ type: 'varchar', nullable: true })
  color!: string | null;

  @Column({ type: 'int', default: 0 })
  order!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @OneToMany(() => Submission, (submission) => submission.category)
  submissions!: Submission[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

@Entity('submissions')
export class Submission {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, (user) => user.submissions, { eager: true })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', default: SubmissionContentType.TEXT })
  contentType!: SubmissionContentType;

  @Column({ type: 'varchar', default: SubmissionStatus.DRAFT })
  status!: SubmissionStatus;

  @ManyToOne(() => Category, (category) => category.submissions, {
    eager: true,
    nullable: true,
  })
  @JoinColumn({ name: 'categoryId' })
  category!: Category | null;

  @Column({ type: 'uuid', nullable: true })
  categoryId!: string | null;

  @ManyToOne(() => User, (user) => user.reviewedSubmissions, {
    eager: true,
    nullable: true,
  })
  @JoinColumn({ name: 'reviewerId' })
  reviewer!: User | null;

  @Column({ type: 'uuid', nullable: true })
  reviewerId!: string | null;

  @Column({ type: 'varchar', nullable: true })
  city!: string | null;

  @Column({ type: 'varchar', nullable: true })
  narratorName!: string | null;

  @Column({ type: 'varchar', nullable: true })
  province!: string | null;

  @Column({ type: 'varchar', nullable: true })
  narrativeDomain!: string | null;

  @Column({ type: 'varchar', nullable: true })
  narrativeDomainOther!: string | null;

  @Column({ type: 'varchar', nullable: true })
  phoneNumber!: string | null;

  @Column({ type: 'varchar', nullable: true })
  eventDateGregorian!: string | null;

  @Column({ type: 'varchar', nullable: true })
  registrationDate!: string | null;

  @Column({ type: 'varchar', nullable: true })
  sourcePlatform!: string | null;

  @Column({ type: 'varchar', nullable: true })
  subjectPerson!: string | null;

  @Column({ type: 'varchar', nullable: true })
  eventDateText!: string | null;

  @Column({ type: 'varchar', nullable: true })
  interviewTarget!: string | null;

  @Column({ type: 'varchar', nullable: true })
  personRole!: string | null;

  @Column({ type: 'text', nullable: true })
  eventDescription!: string | null;

  @Column({ type: 'text', nullable: true })
  contentText!: string | null;

  @Column({ type: 'text', nullable: true })
  transcriptionText!: string | null;

  @Column({ type: 'text', nullable: true })
  title!: string | null;

  @Column({ type: 'text', nullable: true })
  summary!: string | null;

  @Column({ type: 'simple-json', nullable: true })
  keywords!: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  guidedAnswers!: Record<string, string> | null;

  @Column({ type: 'simple-json', nullable: true })
  aiMetadata!: Record<string, unknown> | null;

  @Column({ type: 'float', nullable: true })
  duplicateScore!: number | null;

  @Column({ type: 'float', nullable: true })
  qualityScore!: number | null;

  @Column({ type: 'text', nullable: true })
  suggestions!: string | null;

  @Column({ type: 'text', nullable: true })
  reviewNotes!: string | null;

  @Column({ type: 'text', nullable: true })
  expertComment!: string | null;

  @Column({ type: 'boolean', default: false })
  isPublished!: boolean;

  @Column({ type: 'varchar', nullable: true })
  submittedAt!: string | null;

  @Column({ type: 'varchar', nullable: true })
  publishedAt!: string | null;

  @OneToMany(() => MediaFile, (mediaFile) => mediaFile.submission, {
    eager: true,
  })
  mediaFiles!: MediaFile[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

@Entity('media_files')
export class MediaFile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Submission, (submission) => submission.mediaFiles, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'submissionId' })
  submission!: Submission;

  @Column({ type: 'uuid' })
  submissionId!: string;

  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', default: MediaKind.ORIGINAL })
  kind!: MediaKind;

  @Column({ type: 'varchar' })
  mimeType!: string;

  @Column({ type: 'varchar', nullable: true })
  originalName!: string | null;

  @Column({ type: 'varchar' })
  storagePath!: string;

  @Column({ type: 'varchar', nullable: true })
  publicUrl!: string | null;

  @Column({ type: 'bigint', default: 0 })
  sizeBytes!: number;

  @Column({ type: 'text', nullable: true })
  caption!: string | null;

  @Column({ type: 'float', nullable: true })
  durationSeconds!: number | null;

  @Column({ type: 'int', default: 0 })
  orderIndex!: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt!: Date;
}

@Entity('configs')
export class ConfigEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', unique: true })
  key!: string;

  @Column({ type: 'varchar' })
  group!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'simple-json' })
  value!: unknown;

  @UpdateDateColumn()
  updatedAt!: Date;
}

@Entity('admin_logs')
export class AdminLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, (user) => user.adminLogs, {
    eager: true,
    nullable: true,
  })
  @JoinColumn({ name: 'actorId' })
  actor!: User | null;

  @Column({ type: 'uuid', nullable: true })
  actorId!: string | null;

  @Column({ type: 'varchar' })
  action!: string;

  @Column({ type: 'varchar' })
  entityType!: string;

  @Column({ type: 'varchar', nullable: true })
  entityId!: string | null;

  @Column({ type: 'simple-json', nullable: true })
  payload!: Record<string, unknown> | null;

  @Column({ type: 'varchar', nullable: true })
  ipAddress!: string | null;

  @Column({ type: 'varchar', nullable: true })
  userAgent!: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}

@Entity('bot_sessions')
export class BotSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @OneToOne(() => User, (user) => user.botSession, {
    eager: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'uuid', unique: true })
  userId!: string;

  @Column({ type: 'varchar', default: BotSessionState.IDLE })
  state!: BotSessionState;

  @Column({ type: 'simple-json', nullable: true })
  draft!: Record<string, unknown> | null;

  @Column({ type: 'varchar', nullable: true })
  lastMessageAt!: string | null;

  @UpdateDateColumn()
  updatedAt!: Date;
}
