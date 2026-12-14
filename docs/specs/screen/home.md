---
sources:
  - web/src/app/page.tsx
  - web/src/app/layout.tsx
  - web/src/middleware.ts
  - web/src/components/HomePageClient.tsx
  - web/src/components/NotificationPermissionButton.tsx
sources_hash: 74da5f24e03ef298c2dc19899f3d989f3607dcd409b9cfd85fc80b35fd16e4cb
---

# ホーム画面

各画面への入口と、マイリスト登録の完了通知の設定をまとめた画面。ログインしていなくても開ける唯一の画面。

## 入口

- パスは `/`。ヘッダーの「ホーム」か、サービス名から来る
- ヘッダーのメニューは「ホーム」「インポート」「動画一覧」「マイリスト登録」の 4 つで、全画面に付く。「動画一覧」は[動画管理画面](./videos.md)に行く。狭い画面ではメニューがドロワーにまとまる
- ホーム以外の画面は、ログインしていないと Auth サービスのログイン画面へ移される。ホーム (`/`) だけを認証不要にし、移し方と戻り先は nagiyu/nagiyu-nextjs の `docs/auth-middleware.md` のとおり

## 表示の条件

| 条件 | 表示 |
|---|---|
| ログイン済み | 利用者の名前 (「ようこそ、{名前} さん」) と、各画面へのボタン |
| 未ログイン | 「このサービスを利用するには、ログインが必要です。」と「ログイン」ボタン。ボタンは Auth サービスのログイン画面へ行き、戻り先はこのサービスのトップ |

## 表示するもの

| 部分 | 内容 |
|---|---|
| 見出しと説明 | サービス名と「ニコニコ動画のマイリスト登録を自動化する補助ツールです。」 |
| 各画面へのボタン | 「マイリスト登録」([マイリスト登録画面](./mylist-register.md))、「動画インポート」([動画一括インポート画面](./import.md))、「動画管理」([動画管理画面](./videos.md)) |
| 通知設定ボタン | ログイン済みで、ブラウザが Web Push に対応しているときだけ出る (nagiyu/nagiyu-react の `docs/push-subscription.md` の `supported`) |

## 状態

- 通知設定のダイアログ (「バッチ完了通知」) は、購読済みかどうか (`usePushSubscription` の `subscribed`) で中身が変わる

| 購読 | 説明 | ボタン |
|---|---|---|
| 未購読 | 「通知を有効にするには、ブラウザの許可が必要です。」 | 「キャンセル」「通知を有効にする」 |
| 購読済み | 「✓ 通知は既に有効になっています」 | 「キャンセル」だけ |

## 操作

| 操作 | 結果 |
|---|---|
| 各画面へのボタン | その画面に移る |
| 通知設定 | ダイアログを開く |
| 通知を有効にする | `usePushSubscription` の `subscribe` を呼ぶ。ブラウザの通知の許可を求め、許可されれば Web Push を購読して[Push API](../api/push.md)へ送る (nagiyu/nagiyu-common の `docs/web-push.md` の購読)。結果は画面下の Snackbar で知らせる (成功は「通知が有効になりました!」、失敗は「通知の有効化に失敗しました」に理由を添えたもの)。Snackbar は 6 秒で消え、閉じるボタンでも消せる。どちらもダイアログを閉じる |

- 購読の宛先は、マイリスト登録を依頼するとき画面が添える ([マイリスト登録の経路](../flow/mylist-registration.md))。ここで有効にした購読が、完了の通知の宛先になる

## 画面の見た目

### 通常表示

ログイン済みの表示。

| スマホ | PC |
|---|---|
| ![ホーム画面 通常表示 (スマホ)](../../images/screen/home-default-mobile.png) | ![ホーム画面 通常表示 (PC)](../../images/screen/home-default-desktop.png) |

### 通知設定のダイアログ

購読していない状態。

| スマホ | PC |
|---|---|
| ![ホーム画面 通知設定のダイアログ (スマホ)](../../images/screen/home-notification-dialog-mobile.png) | ![ホーム画面 通知設定のダイアログ (PC)](../../images/screen/home-notification-dialog-desktop.png) |

## つながり

```mermaid
flowchart TD
    H[ヘッダーのメニュー] --> S[ホーム画面]
    S --> A[マイリスト登録画面]
    S --> B[動画一括インポート画面]
    S --> C[動画管理画面]
    S -->|通知を有効にする| P[Push API]
    S -->|未ログイン| L[Auth サービスのログイン画面]
```
