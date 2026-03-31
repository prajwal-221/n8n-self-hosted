# Creating and Installing a Custom n8n Node (TypeScript)

This guide documents the exact steps taken to build and install a custom node (`n8n-nodes-text-utils`) into a self-hosted n8n instance running via Docker Compose.

---

## Table of Contents

1. [Project Structure](#1-project-structure)
2. [Create the Node Package](#2-create-the-node-package)
3. [Write the Node in TypeScript](#3-write-the-node-in-typescript)
4. [Add an SVG Icon](#4-add-an-svg-icon)
5. [Configure TypeScript](#5-configure-typescript)
6. [Write the Entry Point](#6-write-the-entry-point)
7. [Build the Multi-Stage Dockerfile](#7-build-the-multi-stage-dockerfile)
8. [Add a .dockerignore](#8-add-a-dockerignore)
9. [Update docker-compose.yml](#9-update-docker-composeyml)
10. [Build and Run](#10-build-and-run)
11. [How Hashing Works in This Node](#11-how-hashing-works-in-this-node)
12. [How It Works Internally](#12-how-it-works-internally)
13. [Adding More Nodes Later](#13-adding-more-nodes-later)

---

## 1. Project Structure

The final layout after completing all steps:

```
n8n/
├── Dockerfile
├── .dockerignore
├── docker-compose.yml
├── .env
└── custom-nodes/
    └── n8n-nodes-text-utils/
        ├── package.json
        ├── tsconfig.json
        ├── index.ts
        └── nodes/
            └── TextUtils/
                ├── TextUtils.node.ts
                └── textUtils.svg
```

---

## 2. Create the Node Package

Create the directory structure for the custom node package:

```bash
mkdir -p custom-nodes/n8n-nodes-text-utils/nodes/TextUtils
```

Create `custom-nodes/n8n-nodes-text-utils/package.json`:

```json
{
  "name": "n8n-nodes-text-utils",
  "version": "0.1.0",
  "description": "Custom n8n node providing text hashing, encoding, and transformation utilities",
  "keywords": [
    "n8n-community-node-package"
  ],
  "license": "MIT",
  "main": "dist/index.js",
  "scripts": {
    "build": "tsc && npm run copy-icons",
    "copy-icons": "find nodes -name '*.svg' -o -name '*.png' | while IFS= read -r f; do dir=\"dist/$(dirname \"$f\")\"; mkdir -p \"$dir\"; cp \"$f\" \"$dir/\"; done",
    "dev": "tsc --watch"
  },
  "n8n": {
    "n8nNodesApiVersion": 1,
    "credentials": [],
    "nodes": [
      "dist/nodes/TextUtils/TextUtils.node.js"
    ]
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "n8n-workflow": "*",
    "typescript": "^5.0.0"
  },
  "peerDependencies": {
    "n8n-workflow": "*"
  }
}
```

**Key points:**
- The `keywords` array must contain `"n8n-community-node-package"` — n8n uses this to identify node packages.
- `n8n.n8nNodesApiVersion` must be `1`.
- `n8n.nodes` lists the compiled JS paths (not the TypeScript source).
- `n8n-workflow` is a **peer dependency** (provided at runtime by n8n itself) and a **dev dependency** (needed only for TypeScript types during compilation). Never bundle it.

---

## 3. Write the Node in TypeScript

Create `custom-nodes/n8n-nodes-text-utils/nodes/TextUtils/TextUtils.node.ts`.

### Key structural requirements

Every n8n node must implement the `INodeType` interface from `n8n-workflow`:

```typescript
import type {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

export class TextUtils implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Text Utils',
    name: 'textUtils',           // camelCase, must be unique across all nodes
    icon: 'file:textUtils.svg',  // references the SVG file in the same directory
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description: 'Hash, encode/decode, and transform text values',
    defaults: { name: 'Text Utils' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [ /* node parameters defined here */ ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        // process each item ...

        returnData.push({
          json: { ...items[i].json, result: 'output' },
          pairedItem: { item: i },  // always include for proper item tracking
        });
      } catch (error) {
        if (this.continueOnFail()) {   // respect the "Continue on Fail" setting
          returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
          continue;
        }
        throw error;
      }
    }

    return [returnData];
  }
}
```

### Best practices applied

| Practice | How it was applied |
|---|---|
| Always iterate over `this.getInputData()` | Handles multi-item inputs correctly |
| Use `pairedItem: { item: i }` | Maintains item pairing for error reporting |
| Respect `this.continueOnFail()` | Lets the user decide whether errors stop the workflow |
| Throw `NodeOperationError` with `{ itemIndex: i }` | Links errors to the correct input item |
| Use `noDataExpression: true` on the operation selector | Prevents the operation from being set via expression |
| Use `displayOptions.show` for conditional parameters | Only shows relevant parameters per operation |
| Use `BinaryToTextEncoding` (not `BufferEncoding`) for `crypto.digest()` | Correct TypeScript type for hash output format |

### The node built for this project

The `TextUtils` node implements three operations:

- **Hash** — MD5 / SHA-1 / SHA-256 / SHA-512, output as hex or base64 (uses Node.js built-in `crypto`)
- **Encode/Decode** — Base64 encode/decode, URL encode/decode
- **Transform** — uppercase, lowercase, capitalize, reverse, trim, slugify, remove-whitespace

No external npm dependencies are needed — everything uses Node.js built-ins.

---

## 4. Add an SVG Icon

Create `custom-nodes/n8n-nodes-text-utils/nodes/TextUtils/textUtils.svg`.

The icon file must live **in the same directory as the compiled `.node.js` file** (`dist/nodes/TextUtils/`). The `copy-icons` build script handles copying it there.

Reference it in the node description with the `file:` prefix:

```typescript
icon: 'file:textUtils.svg',
```

Alternatively, you can use a Font Awesome icon (no file needed):

```typescript
icon: 'fa:font',
```

---

## 5. Configure TypeScript

Create `custom-nodes/n8n-nodes-text-utils/tsconfig.json`:

```json
{
  "compilerOptions": {
    "strict": true,
    "module": "commonjs",
    "moduleResolution": "node",
    "target": "es2019",
    "lib": ["es2019", "dom"],
    "outDir": "dist",
    "rootDir": ".",
    "declaration": true,
    "sourceMap": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true
  },
  "include": ["nodes/**/*.ts", "index.ts"],
  "exclude": ["dist", "node_modules"]
}
```

**Key settings:**
- `"module": "commonjs"` — n8n loads nodes via `require()`, so CommonJS is required.
- `"target": "es2019"` — safe minimum for the Node.js version in the n8n Docker image.
- `"outDir": "dist"` — compiled output goes here; this is what n8n actually loads.

---

## 6. Write the Entry Point

Create `custom-nodes/n8n-nodes-text-utils/index.ts`:

```typescript
export { TextUtils } from './nodes/TextUtils/TextUtils.node';
```

This satisfies the `"main": "dist/index.js"` field in `package.json` and makes the package importable as a module.

---

## 7. Build the Multi-Stage Dockerfile

Create `Dockerfile` in the project root (`n8n/`):

```dockerfile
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
```

**Why multi-stage?**
- Stage 1 (`node:20-alpine`) has the TypeScript compiler and dev dependencies. It produces the compiled `dist/` output.
- Stage 2 (`n8nio/n8n:latest`) only receives the compiled output — no TypeScript compiler, no devDependencies, smaller final image.

**Why copy `package.json` before the source?**
Docker caches each layer. By copying `package.json` first and running `npm install` as a separate step, the dependency install layer is only re-run when `package.json` changes — not on every source code change.

---

## 8. Add a .dockerignore

Create `.dockerignore` in the project root:

```
custom-nodes/n8n-nodes-text-utils/dist
custom-nodes/n8n-nodes-text-utils/node_modules

Dockerfile
.dockerignore
docker-compose.yml
docker-compose.*.yml

.git
.gitignore
*.md
.DS_Store
```

This prevents the host's `dist/` and `node_modules/` from being sent to the Docker build context, ensuring the image always uses a fresh build.

---

## 9. Update docker-compose.yml

Two changes are required from the original compose file:

### Change 1 — Replace `image:` with `build:`

Both `n8n` and `n8n-worker` must use the custom-built image. Move `build: .` into the shared `x-shared` anchor so both services pick it up:

```yaml
x-shared: &shared
  restart: unless-stopped
  build:
    context: .
    dockerfile: Dockerfile
  environment:
    # ... existing env vars ...
    - N8N_CUSTOM_EXTENSIONS=/home/node/custom-nodes   # ← add this
```

### Change 2 — Add `N8N_CUSTOM_EXTENSIONS`

```yaml
- N8N_CUSTOM_EXTENSIONS=/home/node/custom-nodes
```

This tells n8n where to scan for custom node packages. The value must be the **parent directory** that contains your package folder(s), not the package folder itself.

**Why both services need it:**
The `n8n-worker` service executes workflow nodes. Without this env var, the worker won't know about the custom node and will fail when it tries to run a workflow containing it.

---

## 10. Build and Run

```bash
# Build the custom image (runs both Dockerfile stages)
docker compose build

# Start / recreate all services
docker compose up -d

# Watch logs to confirm clean startup
docker compose logs -f n8n
```

To verify the node file is in place inside the running container:

```bash
docker exec n8n-n8n-1 ls /home/node/custom-nodes/n8n-nodes-text-utils/dist/nodes/TextUtils/
# Expected output:
# TextUtils.node.d.ts  TextUtils.node.js  TextUtils.node.js.map  textUtils.svg
```

To confirm n8n picked up the env var:

```bash
docker exec n8n-n8n-1 env | grep N8N_CUSTOM
# Expected output:
# N8N_CUSTOM_EXTENSIONS=/home/node/custom-nodes
```

Once n8n is running, open `http://localhost:5678`, create a workflow, add a node, and search for **"Text Utils"** to use the custom node.

---

## 11. How Hashing Works in This Node

The hashing operation uses Node.js's built-in `crypto` module — no external npm dependencies are needed.

### The code

```typescript
import { createHash, type BinaryToTextEncoding } from 'crypto';

const algorithm = this.getNodeParameter('hashAlgorithm', i) as string;
const format    = this.getNodeParameter('hashOutputFormat', i) as BinaryToTextEncoding;

result = createHash(algorithm).update(text, 'utf8').digest(format);
```

### Step-by-step breakdown

| Step | Method | What it does |
|------|--------|-------------|
| 1 | `createHash(algorithm)` | Creates a hash object configured for the chosen algorithm (e.g. `'sha256'`) |
| 2 | `.update(text, 'utf8')` | Feeds the input string into the hash function, explicitly encoding it as UTF-8 bytes |
| 3 | `.digest(format)` | Finalises the computation and returns the result as either `'hex'` or `'base64'` |

### Supported algorithms

| Algorithm | Output length (hex) | Notes |
|-----------|-------------------|-------|
| MD5 | 32 chars | Fast, not collision-resistant — avoid for security-critical use |
| SHA-1 | 40 chars | Deprecated for security use, still common for checksums |
| SHA-256 | 64 chars | Recommended general-purpose choice |
| SHA-512 | 128 chars | Stronger, larger output |

### Output formats

| Format | Example output | Use case |
|--------|---------------|---------|
| Hex | `a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3` | Readable, easy to compare, common in checksums |
| Base64 | `pmWkWSBCL51Bfkhn/9+jPgqmurA3H3oBBns3OBdMENM=` | More compact, common in HTTP headers and tokens |

### Important properties of hashing

- **One-way** — a hash cannot be reversed back to the original text.
- **Deterministic** — the same input always produces the same output.
- **Fixed-length output** — regardless of input size, the output is always the same length for a given algorithm.
- **Avalanche effect** — a tiny change in the input (even one character) produces a completely different hash.

### Example

Input text: `hello world`
Algorithm: SHA-256
Output (hex): `b94d27b9934d3e08a52e52d7da7dabfac484efe04294e576fb5e8b438d4675a9`

---

## 12. How It Works Internally

When n8n starts, it calls `loadNodesFromCustomDirectories()` which:

1. Reads `N8N_CUSTOM_EXTENSIONS` and splits it on `;` to get a list of directories.
2. For each directory, it runs a `CustomDirectoryLoader` which uses `fast-glob` to find all `**/*.node.js` files recursively.
3. Each found file is `require()`'d. The exported class is instantiated and its `description` property is read.
4. n8n validates the node description, resolves the icon path, and registers the node under the package name `CUSTOM`.
5. The node becomes available in the editor under its `displayName`.

This means:
- n8n does **not** log a success message when a custom node loads — only errors appear in the log.
- The node is discovered purely by glob pattern (`*.node.js`), not by reading `package.json` at discovery time.
- The `package.json` `n8n.nodes` field is used when loading via the community packages mechanism, but `N8N_CUSTOM_EXTENSIONS` uses the glob approach instead.

---

## 13. Adding More Nodes Later

To add a second custom node to the same package, create a new folder under `nodes/`:

```
nodes/
├── TextUtils/
│   ├── TextUtils.node.ts
│   └── textUtils.svg
└── MyNewNode/             ← new node
    ├── MyNewNode.node.ts
    └── myNewNode.svg
```

Add it to `package.json`:

```json
"n8n": {
  "nodes": [
    "dist/nodes/TextUtils/TextUtils.node.js",
    "dist/nodes/MyNewNode/MyNewNode.node.js"
  ]
}
```

Then export it from `index.ts`:

```typescript
export { TextUtils } from './nodes/TextUtils/TextUtils.node';
export { MyNewNode } from './nodes/MyNewNode/MyNewNode.node';
```

To deploy:

```bash
docker compose build
docker compose up -d
```

To add an entirely separate node package, create a new folder under `custom-nodes/` (e.g., `custom-nodes/n8n-nodes-my-package/`) and append its path to `N8N_CUSTOM_EXTENSIONS` separated by a semicolon:

```yaml
- N8N_CUSTOM_EXTENSIONS=/home/node/custom-nodes/n8n-nodes-text-utils;/home/node/custom-nodes/n8n-nodes-my-package
```
