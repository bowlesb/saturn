import fs from 'fs';
import path from 'path';
import cors from 'cors';
import express from 'express';
import { config, paths } from './config';
import { artifactsRouter } from './routes/artifacts';
import { documentationPage, openapiSpec } from './routes/docs';
import { projectsRouter } from './routes/projects';
import { ticketsRouter } from './routes/tickets';
import { store } from './store';

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// --- Health & meta ---------------------------------------------------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'saturn', dataDir: config.dataDir, time: new Date().toISOString() });
});

/**
 * Agent convenience endpoint: the single most useful thing an agent needs —
 * "what should I work on next?". Returns the oldest actionable ticket (open and
 * unclaimed). With ?claim=<agentId> it atomically claims that ticket in the
 * same call, so an agent can go from idle to working in one request.
 */
app.get('/api/next', (req, res) => {
  const available = store.listTickets({ available: true });
  // Oldest first — work the backlog fairly.
  const next = available.sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (!next) return res.json({ ticket: null });

  const agentId = req.query.claim ? String(req.query.claim) : undefined;
  if (agentId) {
    const result = store.claim(next.id, agentId);
    if (result && !result.conflict) return res.json({ ticket: result.ticket, claimed: true });
    // Lost the race to another agent between listing and claiming; report none.
    return res.json({ ticket: null });
  }
  res.json({ ticket: next, claimed: false });
});

// --- API -------------------------------------------------------------------

app.use('/api/tickets', ticketsRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/artifacts', artifactsRouter);

// --- Built-in documentation ------------------------------------------------
app.get('/api/openapi.json', openapiSpec);
app.get('/documentation', documentationPage);

// --- Static artifact files -------------------------------------------------

app.use('/files', express.static(paths.artifacts()));

// --- Web UI (production) ---------------------------------------------------
// In dev the Vite server hosts the UI; in the Docker image we serve the build.

if (fs.existsSync(config.webDir)) {
  app.use(express.static(config.webDir));
  // SPA fallback: any non-API route returns index.html.
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/files')) return next();
    res.sendFile(path.join(config.webDir, 'index.html'));
  });
}

app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(
    `\n  🪐  Saturn is up\n` +
      `      URL:      http://localhost:${config.port}\n` +
      `      Data dir: ${config.dataDir}\n` +
      `      Tickets:  ${store.listTickets().length}\n`,
  );
});
