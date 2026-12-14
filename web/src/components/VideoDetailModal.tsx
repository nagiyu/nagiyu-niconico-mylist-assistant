'use client';

import { useState, useEffect } from 'react';
import { COMMON_ERROR_MESSAGES, formatJstDateTime } from '@nagiyu/common';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  IconButton,
  Tooltip,
  CircularProgress,
  Stack,
} from '@mui/material';
import { Button, Chip, ConfirmDialog, ErrorAlert, TextField } from '@nagiyu/ui';
import {
  Close,
  Favorite,
  FavoriteBorder,
  RemoveCircle,
  RemoveCircleOutlineOutlined,
  Delete,
  OpenInNew,
} from '@mui/icons-material';
import type { VideoData } from '@nagiyu/niconico-mylist-assistant-core';

interface VideoDetailModalProps {
  videoId: string | null;
  open: boolean;
  onClose: () => void;
  onUpdate?: () => void;
  onDelete?: () => void;
}

const ERROR_MESSAGES = {
  FETCH_FAILED: '動画情報の取得に失敗しました',
  UPDATE_FAILED: '設定の更新に失敗しました',
  DELETE_FAILED: '動画の削除に失敗しました',
  NETWORK_ERROR: COMMON_ERROR_MESSAGES.NETWORK_ERROR_OCCURRED,
  MEMO_TOO_LONG: 'メモは1000文字以内で入力してください',
} as const;

const DISCARD_CONFIRM = {
  TITLE: '保存していないメモがあります',
  DESCRIPTION: 'メモを保存せずに閉じると、編集した内容は破棄されます。',
  CONFIRM_LABEL: '破棄して閉じる',
  CANCEL_LABEL: 'キャンセル',
} as const;

/**
 * 動画詳細モーダルコンポーネント
 *
 * 動画の詳細情報を表示し、お気に入り/スキップの切り替え、メモの編集、削除を行います。
 */
export default function VideoDetailModal({
  videoId,
  open,
  onClose,
  onUpdate,
  onDelete,
}: VideoDetailModalProps) {
  const [video, setVideo] = useState<VideoData | null>(null);
  const [loading, setLoading] = useState(false);
  // 取得失敗は本体を表示できないので本体の代わりに出す。操作失敗は本体と編集中のメモを残すため別に持つ
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [memo, setMemo] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // 動画情報を取得
  useEffect(() => {
    if (!open || !videoId) {
      setVideo(null);
      setMemo('');
      setFetchError(null);
      setActionError(null);
      setShowDeleteConfirm(false);
      setShowDiscardConfirm(false);
      return;
    }

    const fetchVideo = async () => {
      setLoading(true);
      setFetchError(null);
      setActionError(null);

      try {
        const response = await fetch(`/api/videos/${videoId}`);

        if (!response.ok) {
          throw new Error(ERROR_MESSAGES.FETCH_FAILED);
        }

        const data = await response.json();
        setVideo(data.video);
        setMemo(data.video.userSetting?.memo || '');
      } catch (err) {
        console.error('動画情報取得エラー:', err);
        setFetchError(err instanceof Error ? err.message : ERROR_MESSAGES.NETWORK_ERROR);
      } finally {
        setLoading(false);
      }
    };

    fetchVideo();
  }, [videoId, open]);

  // お気に入り切り替え
  const handleToggleFavorite = async () => {
    if (!video) return;

    const newValue = !video.userSetting?.isFavorite;
    setIsSaving(true);
    setActionError(null);

    try {
      const response = await fetch(`/api/videos/${videoId}/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ isFavorite: newValue }),
      });

      if (!response.ok) {
        throw new Error(ERROR_MESSAGES.UPDATE_FAILED);
      }

      const data = await response.json();
      setVideo(data.video);
      onUpdate?.();
    } catch (err) {
      console.error('お気に入り更新エラー:', err);
      setActionError(err instanceof Error ? err.message : ERROR_MESSAGES.NETWORK_ERROR);
    } finally {
      setIsSaving(false);
    }
  };

  // スキップ切り替え
  const handleToggleSkip = async () => {
    if (!video) return;

    const newValue = !video.userSetting?.isSkip;
    setIsSaving(true);
    setActionError(null);

    try {
      const response = await fetch(`/api/videos/${videoId}/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ isSkip: newValue }),
      });

      if (!response.ok) {
        throw new Error(ERROR_MESSAGES.UPDATE_FAILED);
      }

      const data = await response.json();
      setVideo(data.video);
      onUpdate?.();
    } catch (err) {
      console.error('スキップ更新エラー:', err);
      setActionError(err instanceof Error ? err.message : ERROR_MESSAGES.NETWORK_ERROR);
    } finally {
      setIsSaving(false);
    }
  };

  // メモ保存
  const handleSaveMemo = async () => {
    if (!video) return;

    if (memo.length > 1000) {
      setActionError(ERROR_MESSAGES.MEMO_TOO_LONG);
      return;
    }

    setIsSaving(true);
    setActionError(null);

    try {
      const response = await fetch(`/api/videos/${videoId}/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ memo }),
      });

      if (!response.ok) {
        throw new Error(ERROR_MESSAGES.UPDATE_FAILED);
      }

      const data = await response.json();
      setVideo(data.video);
      onUpdate?.();
    } catch (err) {
      console.error('メモ更新エラー:', err);
      setActionError(err instanceof Error ? err.message : ERROR_MESSAGES.NETWORK_ERROR);
    } finally {
      setIsSaving(false);
    }
  };

  // 削除実行
  const handleDelete = async () => {
    if (!video) return;

    setIsDeleting(true);
    setActionError(null);

    try {
      const response = await fetch(`/api/videos/${videoId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error(ERROR_MESSAGES.DELETE_FAILED);
      }

      onDelete?.();
      onClose();
    } catch (err) {
      console.error('動画削除エラー:', err);
      setActionError(err instanceof Error ? err.message : ERROR_MESSAGES.NETWORK_ERROR);
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  // 動画の読み込み前 (video が null) は編集できないため、未保存の変更はない
  const hasUnsavedMemo = video !== null && memo !== (video.userSetting?.memo || '');

  // ESC・背景・×・閉じるボタンの全経路を通し、未保存のメモを確認なしで捨てないようにする。
  const handleRequestClose = () => {
    if (hasUnsavedMemo) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  const handleConfirmDiscard = () => {
    setShowDiscardConfirm(false);
    onClose();
  };

  const isFavorite = video?.userSetting?.isFavorite ?? false;
  const isSkip = video?.userSetting?.isSkip ?? false;

  return (
    <Dialog open={open} onClose={handleRequestClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6">動画詳細</Typography>
          <IconButton onClick={handleRequestClose} size="small" aria-label="閉じる">
            <Close />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent dividers>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        ) : fetchError ? (
          <ErrorAlert message={fetchError} />
        ) : video ? (
          <Box>
            {actionError && (
              <Box sx={{ mb: 2 }}>
                <ErrorAlert message={actionError} />
              </Box>
            )}

            {/* サムネイル */}
            <Box
              component="img"
              src={video.thumbnailUrl}
              alt={video.title}
              sx={{
                width: '100%',
                maxHeight: 400,
                objectFit: 'contain',
                backgroundColor: 'grey.200',
                borderRadius: 1,
                mb: 2,
              }}
            />

            {/* タイトルとニコニコ動画リンク */}
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 2 }}>
              <Typography variant="h6" component="h2" sx={{ flex: 1 }}>
                {video.title}
              </Typography>
              <Tooltip title="ニコニコ動画で開く">
                <IconButton
                  component="a"
                  href={`https://www.nicovideo.jp/watch/${video.videoId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="small"
                  aria-label="ニコニコ動画で開く"
                >
                  <OpenInNew />
                </IconButton>
              </Tooltip>
            </Box>

            {/* メタデータ */}
            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
              <Chip size="sm" variant="outline">
                {video.length}
              </Chip>
              <Chip size="sm" variant="outline">
                {formatJstDateTime(video.createdAt)}
              </Chip>
            </Stack>

            {/* お気に入り・スキップボタン */}
            <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
              <Button
                variant={isFavorite ? 'solid' : 'outline'}
                color={isFavorite ? 'danger' : 'neutral'}
                startIcon={isFavorite ? <Favorite /> : <FavoriteBorder />}
                onClick={handleToggleFavorite}
                disabled={isSaving}
              >
                {isFavorite ? 'お気に入り解除' : 'お気に入りに追加'}
              </Button>
              <Button
                variant={isSkip ? 'solid' : 'outline'}
                color={isSkip ? 'warning' : 'neutral'}
                startIcon={isSkip ? <RemoveCircle /> : <RemoveCircleOutlineOutlined />}
                onClick={handleToggleSkip}
                disabled={isSaving}
              >
                {isSkip ? 'スキップ解除' : 'スキップに設定'}
              </Button>
            </Box>

            {/* メモ編集 */}
            <Box sx={{ mb: 2 }}>
              <TextField
                label="メモ"
                multiline
                rows={4}
                fullWidth
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="この動画に関するメモを入力してください"
                helperText={`${memo.length}/1000文字`}
                error={memo.length > 1000}
                disabled={isSaving}
              />
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                <Button
                  variant="solid"
                  onClick={handleSaveMemo}
                  loading={isSaving}
                  disabled={memo.length > 1000}
                >
                  メモを保存
                </Button>
              </Box>
            </Box>

            {/* 削除確認 */}
            {showDeleteConfirm ? (
              <Box sx={{ bgcolor: 'error.light', p: 2, borderRadius: 1 }}>
                <Typography variant="body2" sx={{ mb: 1, color: 'error.contrastText' }}>
                  この動画を削除してもよろしいですか？この操作は取り消せません。
                </Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    variant="solid"
                    color="danger"
                    onClick={handleDelete}
                    loading={isDeleting}
                    startIcon={<Delete />}
                  >
                    削除する
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setShowDeleteConfirm(false)}
                    disabled={isDeleting}
                  >
                    キャンセル
                  </Button>
                </Box>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                <Button
                  variant="outline"
                  color="danger"
                  startIcon={<Delete />}
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={isSaving || isDeleting}
                >
                  動画を削除
                </Button>
              </Box>
            )}
          </Box>
        ) : null}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleRequestClose} variant="ghost" disabled={isSaving || isDeleting}>
          閉じる
        </Button>
      </DialogActions>

      <ConfirmDialog
        open={showDiscardConfirm}
        title={DISCARD_CONFIRM.TITLE}
        description={DISCARD_CONFIRM.DESCRIPTION}
        confirmLabel={DISCARD_CONFIRM.CONFIRM_LABEL}
        cancelLabel={DISCARD_CONFIRM.CANCEL_LABEL}
        onConfirm={handleConfirmDiscard}
        onCancel={() => setShowDiscardConfirm(false)}
      />
    </Dialog>
  );
}
