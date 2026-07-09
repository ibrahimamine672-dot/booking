# ================= STAGE 1: Build the React frontend =================
FROM node:20-alpine AS client-builder

WORKDIR /app/client

# Copy client package files first for better layer caching
COPY travel-booking-app/client/package.json travel-booking-app/client/package-lock.json* ./
RUN npm install

# Copy client source & config
COPY travel-booking-app/client/ .

# Vite embeds VITE_* values while building, not when the container starts.
# Leave this empty when the frontend and API are served from the same origin.
ARG VITE_API_URL=
ENV VITE_API_URL=${VITE_API_URL}

# Build the static frontend
RUN npm run build

# ================= STAGE 2: Build server dependencies =================
FROM node:20-alpine AS server-builder

WORKDIR /app

# Copy root package files (hoisted dependencies used by serve.js)
COPY package.json package-lock.json* ./

# Copy the server's package.json for dependency resolution
COPY travel-booking-app/server/package.json travel-booking-app/server/

# Install production dependencies only
RUN npm install --only=production

# ================= STAGE 3: Production runtime =================
FROM node:20-alpine AS runtime

WORKDIR /app

# Install tini for proper signal handling
RUN apk add --no-cache tini

# Copy server node_modules
COPY --from=server-builder /app/node_modules ./node_modules

# Copy server application code
COPY travel-booking-app/server/ travel-booking-app/server/

# Copy the main serve.js entry point
COPY serve.js .

# Copy built frontend from client-builder stage
COPY --from=client-builder /app/client/dist travel-booking-app/client/dist

# Expose the application port
EXPOSE 3000

# Use tini as init for proper signal forwarding
ENTRYPOINT ["/sbin/tini", "--"]

# Start the server in production mode
CMD ["node", "serve.js"]
