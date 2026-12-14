'use client';

import { Card, CardMedia, CardContent, Typography, Box, IconButton, Tooltip } from '@mui/material';
import { Chip } from '@nagiyu/ui';
import { formatJstDate } from '@nagiyu/common';
import {
  Favorite,
  FavoriteBorder,
  RemoveCircle,
  RemoveCircleOutlineOutlined,
} from '@mui/icons-material';
import type { VideoData } from '@nagiyu/niconico-mylist-assistant-core';

interface VideoCardProps {
  video: VideoData;
  onToggleFavorite?: (videoId: string, isFavorite: boolean) => void;
  onToggleSkip?: (videoId: string, isSkip: boolean) => void;
  onClick?: (videoId: string) => void;
  /** お気に入り・スキップの更新中は切り替えボタンを押せなくする */
  disabled?: boolean;
}

const ERROR_MESSAGES = {
  IMAGE_LOAD_ERROR: '画像の読み込みに失敗しました',
} as const;

/**
 * 動画カードコンポーネント
 *
 * サムネイル、タイトル、投稿日時、お気に入り・スキップ状態を表示します。
 * カードをクリックすると動画詳細モーダルを開きます。
 */
export default function VideoCard({
  video,
  onToggleFavorite,
  onToggleSkip,
  onClick,
  disabled = false,
}: VideoCardProps) {
  const isFavorite = video.userSetting?.isFavorite ?? false;
  const isSkip = video.userSetting?.isSkip ?? false;

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onToggleFavorite) {
      onToggleFavorite(video.videoId, !isFavorite);
    }
  };

  const handleSkipClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onToggleSkip) {
      onToggleSkip(video.videoId, !isSkip);
    }
  };

  const handleCardClick = () => {
    if (onClick) {
      onClick(video.videoId);
    }
  };

  return (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        opacity: isSkip ? 0.6 : 1,
        transition: 'opacity 0.2s, transform 0.2s',
        cursor: onClick ? 'pointer' : 'default',
        ...(onClick && {
          '&:hover': {
            transform: 'translateY(-4px)',
            boxShadow: 3,
          },
        }),
      }}
      onClick={handleCardClick}
    >
      <CardMedia
        component="img"
        height="180"
        image={video.thumbnailUrl}
        alt={video.title}
        loading="lazy"
        sx={{
          objectFit: 'cover',
          backgroundColor: 'grey.200',
        }}
        onError={(e) => {
          const target = e.target as HTMLImageElement;
          target.alt = ERROR_MESSAGES.IMAGE_LOAD_ERROR;
        }}
      />
      <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography
          variant="subtitle1"
          component="h3"
          sx={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            lineHeight: 1.4,
            minHeight: '2.8em',
          }}
        >
          {video.title}
        </Typography>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          <Chip size="sm" variant="outline">
            {video.length}
          </Chip>
          <Typography variant="caption" color="text.secondary">
            {formatJstDate(video.createdAt)}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: 0.5, mt: 'auto' }}>
          {/* 無効なボタンは Tooltip が直接の子にできないため span で包む */}
          <Tooltip title={isFavorite ? 'お気に入り解除' : 'お気に入りに追加'}>
            <span>
              <IconButton
                size="small"
                onClick={handleFavoriteClick}
                disabled={disabled}
                color={isFavorite ? 'error' : 'default'}
                aria-label={isFavorite ? 'お気に入り解除' : 'お気に入りに追加'}
              >
                {isFavorite ? <Favorite /> : <FavoriteBorder />}
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={isSkip ? 'スキップ解除' : 'スキップに設定'}>
            <span>
              <IconButton
                size="small"
                onClick={handleSkipClick}
                disabled={disabled}
                color={isSkip ? 'warning' : 'default'}
                aria-label={isSkip ? 'スキップ解除' : 'スキップに設定'}
              >
                {isSkip ? <RemoveCircle /> : <RemoveCircleOutlineOutlined />}
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      </CardContent>
    </Card>
  );
}
