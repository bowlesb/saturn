import os from 'os';
import path from 'path';

/**
 * Central configuration, all overridable via environment variables.
 *
 * In Docker, SATURN_DATA_DIR is set to /data and the host's ~/.saturn is
 * mounted there. Outside Docker it defaults to ~/.saturn so local dev and
 * container runs share the same on-disk layout.
 */
export const config = {
  port: Number(process.env.PORT ?? 8080),

  /** Root directory for all persistent state. */
  dataDir: process.env.SATURN_DATA_DIR ?? path.join(os.homedir(), '.saturn'),

  /** Where the static web build lives (populated in the Docker image). */
  webDir: process.env.SATURN_WEB_DIR ?? path.resolve(__dirname, '../../web/dist'),

  /** Default lock lifetime in milliseconds before a claim is reclaimable. */
  lockTtlMs: Number(process.env.SATURN_LOCK_TTL_MS ?? 15 * 60 * 1000),

  /** Max upload size for a single artifact, in bytes. */
  maxUploadBytes: Number(process.env.SATURN_MAX_UPLOAD_BYTES ?? 25 * 1024 * 1024),
};

export const paths = {
  db: () => path.join(config.dataDir, 'db.json'),
  artifacts: () => path.join(config.dataDir, 'artifacts'),
};
