# ── Stage 1: Build the custom node ──────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /build

# Copy package.json first to leverage Docker layer caching.
# Dependencies are only reinstalled when package.json changes.
COPY custom-nodes/n8n-nodes-text-utils/package.json ./

# Install all dependencies (devDependencies needed for TypeScript compilation)
RUN npm install --ignore-scripts

# Copy the rest of the source
COPY custom-nodes/n8n-nodes-text-utils/ ./

# Compile TypeScript → dist/ and copy SVG assets
RUN npm run build

# ── Stage 2: Production n8n image with the custom node ───────────────────────
FROM n8nio/n8n:latest

USER root

# Create the directory that will hold custom extension packages.
# N8N_CUSTOM_EXTENSIONS points to this parent directory; n8n scans
# each sub-directory inside it as a separate node package.
RUN mkdir -p /home/node/custom-nodes/n8n-nodes-text-utils \
    && chown -R node:node /home/node/custom-nodes

# Copy only the compiled artefacts from the builder stage.
# We copy the whole build directory (dist + package.json) so n8n can read
# the "n8n.nodes" manifest from package.json at startup.
COPY --from=builder --chown=node:node /build /home/node/custom-nodes/n8n-nodes-text-utils

USER node
