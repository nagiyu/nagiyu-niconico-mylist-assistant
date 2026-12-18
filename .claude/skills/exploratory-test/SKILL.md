---
name: exploratory-test
description: Niconico Mylist Assistant の探索的テストの、サービスに固有の部分。探索的テストの Issue を進めるとき、Niconico Mylist Assistant をローカルで起動してブラウザで探索するとき、探索担当のサブエージェントに起動の手順と勘所を渡すときに使う。探索担当に渡すパス、起動の手順と勘所を持つ。
---

# 探索的テスト (Niconico Mylist Assistant)

進め方の指針 (準備、探索担当の回し方、後片付け、起票の進め方、探索担当への共通の指示) は、nagiyu-platform の [`exploratory-test`](https://github.com/nagiyu/nagiyu-platform/blob/develop/.claude/skills/exploratory-test/SKILL.md) スキルにある。nagiyu-platform を `add_repo` で足し (読み取りだけでよい)、develop ブランチのそのスキルを読んで進める。このスキルは、指針の言う「サービスのスキル」にあたる。

記号の意味は次のとおり。

- `<ROOT>`: リポジトリルート
- `<W>`: web に割り当てたポート

## 探索担当に渡すパス

| 記号 | 値 |
|---|---|
| `<web ディレクトリ>` | `<ROOT>/web` |
| `<docs ディレクトリ>` | `<ROOT>/docs` |
| `<CI ワークフロー>` | `<ROOT>/.github/workflows/check.yml` |

## 起動の手順

起動の形は、指針の共通の指示の「起動手順」の手順 3 を基本にし、ここでは「事前のビルド」と「`.env.test` に足す環境変数」だけを書く。足した環境変数は `.env.test` の値より優先される。

事前のビルド: `npm run build --workspace=@nagiyu/niconico-mylist-assistant-core`

`.env.test` のまま動く (インメモリの DB を使う)。偽のサーバーは要らない。

## 勘所

- seed: `POST /api/test/videos {count,startId,favoriteCount,skipUserSetting}`、`DELETE /api/test/videos` (全消し)。`POST /api/test/session` はダミーのセッションを入れる。
- ダミーのセッションは復号に失敗して `validity:'invalid'` になり、登録ボタンが無効になる。登録 UI を触るには、`page.route` で次をモックする。
    - `GET /api/niconico/session` を `{hasSession:true,validity:'valid'}` にする
    - `/api/mylist/register` と `/api/batch/status/**`
- `/api/mylist/register` は、`.env.test` のままでも実 AWS の Batch に `SubmitJob` を送る。curl などで直に叩かず、必ず `page.route` でモックする。`GET /api/niconico/session` も、セッションを入れたあとは実 AWS (Secrets Manager) を呼んで復号しようとする。
    - 抜けを防ぐため、`page.route('**/api/mylist/register', …)` で既定は 599 を返しておき、成功などを見たいときだけ `unroute` して張り直す。
- 取得の応答が遅れたときの競合は、`page.route` で GET だけを数秒遅らせると見られる (動画詳細は `**/api/videos/smXXXX`、メモなどの保存は `**/api/videos/*/settings`、ジョブの状態は `**/api/batch/status/**`)。
- seed 動画は同じ時刻に作られるので、一覧の並びのどこに来るかは ID から決まらない。カードは、表示されている題 (h3) の文字で特定する。
- seed 動画のサムネイルは `https://example.com/*.jpg` なので、route で 1x1 の PNG を返す。
- ニコニコの実 API は読み取りなら動く (検索、`sm9` の getthumbinfo)。外部への書き込み (マイリスト登録の実行) はしない。取り込みの失敗の表示は、`sm999999999` を取り込むと見られる。
- 更新中で無効になったボタンへのクリックは、`page.mouse.click` を座標で打って確かめる。`force` のクリックはカードを開いてしまう。
- `/api/push/vapid-public-key` は `.env.test` のままでは必ず 500 になり、ホームの「通知設定」は失敗の alert を出す。探索の環境だけで起きる。
- `/mylist/status/<存在しない ID>` は `console.error` を出すので、dev のオーバーレイに Issue の印が出る。404 の表示自体は正しい。
- 登録画面の「登録する最大動画数」は `type=number` なので、Playwright の `fill('abc')` は例外で止まる。数字でない入力は `keyboard.type` で打つ。

### 勘所の足し方

探索担当が返す「このサービスを探索するときの勘所」のうち、次回の手戻りを減らすものを、この節に足す。コードや既存の E2E を読めば分かることは足さない。足すときは、探索的テストの Issue の対応として、このファイルを変える Draft の PR を出す。
