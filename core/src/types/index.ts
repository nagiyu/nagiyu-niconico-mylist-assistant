// ============================================================================
// 動画情報型定義（API レスポンス用）
// ============================================================================

/**
 * Video - 動画基本情報（API レスポンス用）
 *
 * ニコニコ動画から取得した動画のメタデータ。全ユーザーで共有される共通データ。
 */
export interface Video {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  length: string;
  createdAt: number;
  videoUpdatedAt?: number;
}

/**
 * UserSetting - ユーザー設定（API レスポンス用）
 *
 * 各ユーザーが個別に設定する動画のメタデータ（お気に入りフラグ、スキップフラグ、メモ）。
 */
export interface UserSetting {
  videoId: string;
  isFavorite: boolean;
  isSkip: boolean;
  memo?: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * VideoData - 動画データ（API レスポンス用）
 *
 * 動画基本情報とユーザー設定を結合したデータ。API レスポンスで返される主要なデータモデル。
 */
export interface VideoData {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  length: string;
  createdAt: number;
  userSetting?: UserSetting;
}

/**
 * VideoMetadata - 動画メタデータ（Video の別名）
 *
 * @deprecated Video 型を使用してください
 */
export type VideoMetadata = Video;

// ============================================================================
// DynamoDB 内部型定義
// ============================================================================

/**
 * VideoBasicInfo - 動画基本情報（DynamoDB 内部用）
 * @internal
 */
export interface VideoBasicInfo {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  length: string;
  createdAt: number;
  videoUpdatedAt?: number;
}

/**
 * UserVideoSetting - ユーザー設定（DynamoDB 内部用）
 * @internal
 */
export interface UserVideoSetting {
  userId: string;
  videoId: string;
  isFavorite: boolean;
  isSkip: boolean;
  memo?: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * DynamoDB 内部アイテム型（VIDEO エンティティ）
 * @internal
 */
export interface VideoItem extends VideoBasicInfo {
  PK: string; // VIDEO#{videoId}
  SK: string; // VIDEO#{videoId}
  entityType: 'VIDEO';
}

/**
 * DynamoDB 内部アイテム型（USER_SETTING エンティティ）
 * @internal
 */
export interface UserSettingItem extends UserVideoSetting {
  PK: string; // USER#{userId}
  SK: string; // VIDEO#{videoId}
  entityType: 'USER_SETTING';
}

/**
 * 動画設定更新用型
 */
export interface VideoSettingUpdate {
  isFavorite?: boolean;
  isSkip?: boolean;
  memo?: string;
}

/**
 * 動画基本情報作成用型（createdAt を除く）
 */
export type CreateVideoBasicInfoInput = Omit<VideoBasicInfo, 'createdAt'>;

/**
 * ユーザー設定作成用型（createdAt/updatedAt を除く）
 */
export type CreateUserSettingInput = Omit<UserVideoSetting, 'createdAt' | 'updatedAt'>;

/**
 * バッチジョブステータス
 */
export type BatchStatus = 'SUBMITTED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';

/**
 * バッチジョブ結果
 */
export interface BatchResult {
  registeredCount: number;
  failedCount: number;
  totalCount: number;
  errorMessage?: string;
}

// ============================================================================
// API リクエスト・レスポンス型定義
// ============================================================================

/**
 * ErrorResponse - エラーレスポンス
 *
 * 全 API エンドポイントで使用される標準エラーレスポンス。
 */
export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * HealthCheckResponse - ヘルスチェックレスポンス
 */
export interface HealthCheckResponse {
  status: 'ok' | 'error';
  timestamp: string;
  version: string;
  error?: {
    code: string;
    message: string;
  };
}

/**
 * VideosListResponse - 動画一覧取得レスポンス
 */
export interface VideosListResponse {
  videos: VideoData[];
  total: number;
  limit: number;
  offset: number;
}

/**
 * VideoDetailResponse - 動画詳細取得レスポンス
 */
export type VideoDetailResponse = VideoData;

/**
 * BulkImportRequest - 一括インポートリクエスト
 */
export interface BulkImportRequest {
  videoIds: string[];
}

/**
 * BulkImportResponse - 一括インポートレスポンス
 */
export interface BulkImportResponse {
  success: number;
  failed: number;
  skipped: number;
  total: number;
  failedDetails?: Array<{
    videoId: string;
    error: string;
  }>;
}

/**
 * VideoSettingUpdateRequest - 動画設定更新リクエスト
 */
export interface VideoSettingUpdateRequest {
  isFavorite?: boolean;
  isSkip?: boolean;
  memo?: string;
}

/**
 * BatchJobStatusResponse - バッチジョブステータスレスポンス
 */
export interface BatchJobStatusResponse {
  jobId: string;
  status: BatchStatus;
  result?: BatchResult;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

/**
 * BatchSubmitResponse - バッチジョブ投入レスポンス
 */
export interface BatchSubmitResponse {
  jobId: string;
  status: BatchStatus;
  submittedAt: string;
}

// ============================================================================
// 暗号化関連型定義（@nagiyu/aws へ移管）
// ============================================================================

export type { EncryptedData, CryptoConfig } from '@nagiyu/aws';
