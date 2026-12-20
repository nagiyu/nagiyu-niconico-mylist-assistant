# ベースイメージ: Playwright公式イメージ（ブラウザ含む）
FROM mcr.microsoft.com/playwright:v1.65.1-jammy AS base

# Playwright 同梱の Node は最新のパッチに遅れることがある。
# ほかのイメージ (メジャーだけのタグ) と同じく、作り直せば最新のパッチに追従させるため、
# メジャーの最新の公式バイナリに差し替える。キャッシュがあると RUN の層が使い回されて追従しない。
# メジャーは ARG NODE_VERSION の 1 か所で持つ。取る場所とビルドの中の確かめが、これを使う。
# 版は latest-v${NODE_VERSION}.x の SHASUMS256.txt で決め、tarball は版の決まった dist/v<版>/ から取る。
# latest-v${NODE_VERSION}.x/ から取ると、SHASUMS256.txt を取ってから tarball を取るまでに新しいパッチが出たとき、
# 古い版のファイルが消えて 404 になる。
# sha256 はその SHASUMS256.txt で照合し、リポジトリには固定しない (固定すると作り直しで追従しない)。
# 改ざんへの備えは配布元の HTTPS に任せる。
# xz が入っていないため .tar.gz を使う。
# CI は BuildKit を使わずビルドするため TARGETARCH が空になる。アーキテクチャは dpkg で判定する。
ARG NODE_VERSION=26
RUN set -eux; \
    case "$(dpkg --print-architecture)" in \
      amd64) node_arch=x64 ;; \
      arm64) node_arch=arm64 ;; \
      *) echo "未対応のアーキテクチャです: $(dpkg --print-architecture)" >&2; exit 1 ;; \
    esac; \
    curl -fsSL -o /tmp/SHASUMS256.txt "https://nodejs.org/dist/latest-v${NODE_VERSION}.x/SHASUMS256.txt"; \
    grep -E "^[0-9a-f]{64}  node-v${NODE_VERSION}\.[0-9]+\.[0-9]+-linux-${node_arch}\.tar\.gz\$" /tmp/SHASUMS256.txt > /tmp/node-sha256.txt || true; \
    if [ "$(wc -l < /tmp/node-sha256.txt)" != 1 ]; then \
      echo "SHASUMS256.txt から Node のファイルを 1 つに決められません: $(wc -l < /tmp/node-sha256.txt) 行" >&2; exit 1; \
    fi; \
    tarball="$(awk '{print $2}' /tmp/node-sha256.txt)"; \
    node_full="${tarball#node-v}"; \
    node_full="${node_full%-linux-*}"; \
    curl -fsSL -o "/tmp/${tarball}" "https://nodejs.org/dist/v${node_full}/${tarball}"; \
    (cd /tmp && sha256sum -c node-sha256.txt); \
    apt-get purge -y nodejs; \
    tar -xzf "/tmp/${tarball}" -C /usr/local --strip-components=1 --no-same-owner; \
    rm "/tmp/${tarball}" /tmp/SHASUMS256.txt /tmp/node-sha256.txt; \
    echo "差し替えた Node の版: ${node_full}"; \
    node_actual="$(node --version)"; \
    case "${node_actual}" in "v${NODE_VERSION}."*) ;; *) echo "Node のメジャーが違います: ${node_actual}" >&2; exit 1 ;; esac; \
    test "${node_actual}" = "v${node_full}"; \
    npm --version

# ビルドステージ
FROM base AS builder
WORKDIR /app

# ルートの package.json と、使うワークスペースをコピーする。.npmrc は engine-strict を npm ci に効かせるために要る
COPY package*.json .npmrc ./
COPY core ./core/
COPY batch ./batch/

# 依存関係をインストール（ソースコード存在下で実行）
RUN npm ci --omit=optional

# リポジトリのルートからビルド
RUN npm run build --workspace=@nagiyu/niconico-mylist-assistant-core
RUN npm run build --workspace=@nagiyu/niconico-mylist-assistant-batch

# 実行ステージ
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

# ルートの node_modules をコピー（依存関係のホイスティングに対応）
COPY --from=builder /app/node_modules ./node_modules

# 必要なビルド成果物とpackage.jsonをコピー
COPY --from=builder /app/package*.json ./

# Core パッケージ
COPY --from=builder /app/core/package*.json ./core/
COPY --from=builder /app/core/dist ./core/dist

# Batch パッケージ
COPY --from=builder /app/batch/package*.json ./batch/
COPY --from=builder /app/batch/dist ./batch/dist

# エントリーポイント
CMD ["node", "batch/dist/index.js"]
