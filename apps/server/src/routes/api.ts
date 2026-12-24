import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  CapabilityError,
  ProfileIdSchema,
  SimulatePresetNameSchema,
  UpdateApiIntegrationsInputSchema,
  UpdateSettingsInputSchema,
  UpsertProfileInputSchema,
  UpsertSecurityCameraInputSchema,
  type HorizonConfig
} from '@lakehouse/core';
import { z } from 'zod';
import type { AtriumStore } from '../store/atrium-store.js';
import { searchLocations } from '../services/geocode.js';
import { resolveSpotifyMetadata } from '../services/spotify.js';

const HorizonUploadSchema = z.object({
  mode: z.enum(['generic-lakehouse', 'custom-svg', 'custom-silhouette']),
  label: z.string().min(1).max(80).default('Custom Horizon'),
  svgPath: z.string().max(120_000).optional(),
  imageDataUrl: z
    .string()
    .max(2_000_000)
    .refine(
      (val) =>
        val.startsWith('data:image/png;base64,') ||
        val.startsWith('data:image/jpeg;base64,') ||
        val.startsWith('data:image/webp;base64,') ||
        val.startsWith('data:image/svg+xml'),
      'Only PNG, JPEG, WebP, or SVG data URLs are permitted.'
    )
    .optional()
});

const PresetBodySchema = z.object({
  preset: SimulatePresetNameSchema
});

export async function registerApiRoutes(
  app: FastifyInstance,
  store: AtriumStore
): Promise<void> {
  const startedAt = Date.now();

  app.get('/healthz', async () => {
    const snap = store.getSnapshot();
    return {
      status: 'ok',
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      mode: snap.simulationMode ? 'mock' : 'live',
      theme: snap.theme,
      overlay: snap.overlay.mode,
      surfaces: snap.surfaces
    };
  });

  app.get('/api/state', async () => {
    return store.getSnapshot();
  });

  app.get<{ Querystring: { q?: string } }>('/api/geocode', async (request, reply) => {
    const q = typeof request.query.q === 'string' ? request.query.q.trim() : '';
    if (q.length < 2 || q.length > 100) {
      return reply.code(200).send({ ok: true, results: [] });
    }
    const results = await searchLocations(q);
    return { ok: true, results };
  });

  app.get<{ Querystring: { url?: string } }>('/api/spotify/metadata', async (request) => {
    const queryUrl = typeof request.query.url === 'string' ? request.query.url.trim() : '';
    const targetUrl = queryUrl || store.getIntegrationsStatus().spotify.playlistUrl;
    const metadata = await resolveSpotifyMetadata(targetUrl);
    return { ok: true, metadata };
  });

  app.get('/api/settings', async () => {
    return { settings: store.getSettings() };
  });

  app.get('/api/integrations', async () => {
    return { integrations: store.getIntegrationsStatus() };
  });

  app.put<{ Body: unknown }>('/api/integrations', async (request, reply) => {
    const parsed = UpdateApiIntegrationsInputSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: 'INVALID_INTEGRATIONS',
        details: parsed.error.flatten()
      });
    }
    const integrations = await store.updateIntegrations(parsed.data);
    return {
      ok: true,
      integrations,
      snapshot: store.getSnapshot()
    };
  });

  app.post<{ Body: unknown }>('/api/integrations/test', async (request, reply) => {
    const schema = z.object({
      target: z.enum(['homeAssistant', 'proxmox'])
    });
    const parsed = schema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        message: 'Target must be homeAssistant or proxmox.'
      });
    }
    return store.testIntegrationConnection(parsed.data.target);
  });

  app.put<{ Body: unknown }>('/api/settings', async (request, reply) => {
    const parsed = UpdateSettingsInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: 'INVALID_SETTINGS',
        details: parsed.error.flatten()
      });
    }
    const settings = await store.updateSettings(parsed.data);
    return {
      ok: true,
      settings,
      snapshot: store.getSnapshot()
    };
  });

  app.get('/api/cameras', async () => {
    return { cameras: store.listCameras() };
  });

  app.put<{ Params: { id: string }; Body: unknown }>(
    '/api/cameras/:id',
    async (request, reply) => {
      const idCheck = ProfileIdSchema.safeParse(request.params.id);
      if (!idCheck.success) {
        return reply.code(400).send({
          ok: false,
          error: 'INVALID_CAMERA_ID',
          message: 'Camera ID must be lowercase letters, numbers, and hyphens only.'
        });
      }
      const parsed = UpsertSecurityCameraInputSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          ok: false,
          error: 'INVALID_CAMERA',
          details: parsed.error.flatten()
        });
      }
      const camera = await store.upsertCamera(idCheck.data, parsed.data);
      return {
        ok: true,
        camera,
        cameras: store.listCameras(),
        snapshot: store.getSnapshot()
      };
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/cameras/:id',
    async (request, reply) => {
      const status = await store.deleteCamera(request.params.id);
      if (status === 'missing') {
        return reply.code(404).send({
          ok: false,
          error: 'NOT_FOUND',
          message: `Camera '${request.params.id}' not found.`
        });
      }
      return {
        ok: true,
        cameras: store.listCameras(),
        snapshot: store.getSnapshot()
      };
    }
  );

  app.get('/api/profiles', async () => {
    return { profiles: store.listProfiles() };
  });

  app.put<{ Params: { id: string }; Body: unknown }>(
    '/api/profiles/:id',
    async (request, reply) => {
      const idCheck = ProfileIdSchema.safeParse(request.params.id);
      if (!idCheck.success) {
        return reply.code(400).send({
          ok: false,
          error: 'INVALID_PROFILE_ID',
          message: 'Profile ID must be lowercase letters, numbers, and hyphens only.'
        });
      }
      const parsed = UpsertProfileInputSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          ok: false,
          error: 'INVALID_PROFILE',
          details: parsed.error.flatten()
        });
      }
      const profile = await store.upsertProfile(idCheck.data, parsed.data);
      return {
        ok: true,
        profile,
        profiles: store.listProfiles(),
        snapshot: store.getSnapshot()
      };
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/profiles/:id',
    async (request, reply) => {
      const status = await store.deleteProfile(request.params.id);
      if (status === 'protected') {
        return reply.code(400).send({
          ok: false,
          error: 'PROTECTED_PROFILE',
          message: 'The default profile cannot be deleted.'
        });
      }
      if (status === 'missing') {
        return reply.code(404).send({
          ok: false,
          error: 'NOT_FOUND',
          message: `Profile '${request.params.id}' not found.`
        });
      }
      return {
        ok: true,
        profiles: store.listProfiles(),
        snapshot: store.getSnapshot()
      };
    }
  );

  app.get('/api/capabilities', async () => {
    return {
      capabilities: store.registry.listMetadata()
    };
  });

  app.post<{ Params: { id: string }; Body: unknown }>(
    '/api/capabilities/:id',
    async (request, reply) => {
      const capId = request.params.id;
      const surfaceHeader =
        typeof request.headers['x-atrium-surface'] === 'string'
          ? request.headers['x-atrium-surface']
          : 'http';

      try {
        const result = await store.registry.invoke(capId, request.body ?? {}, {
          requestId: crypto.randomUUID(),
          correlationId: crypto.randomUUID(),
          surface: surfaceHeader,
          actorId: 'local-operator',
          scopes: ['display:*']
        });
        return {
          ok: true,
          result,
          snapshot: store.getSnapshot()
        };
      } catch (err) {
        if (err instanceof CapabilityError) {
          const statusCode =
            err.code === 'NOT_FOUND' ? 404 : err.code === 'DENIED' ? 403 : 400;
          return reply.code(statusCode).send({
            ok: false,
            error: err.code,
            message: err.message,
            details: err.details
          });
        }
        throw err;
      }
    }
  );

  app.post<{ Body: unknown }>('/api/sim/preset', async (request, reply) => {
    const parsed = PresetBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: 'INVALID_INPUT',
        details: parsed.error.flatten()
      });
    }
    const snapshot = store.applyPreset(parsed.data.preset);
    return { ok: true, snapshot };
  });

  app.post<{ Body: unknown }>('/api/horizon/upload', async (request, reply) => {
    const parsed = HorizonUploadSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: 'INVALID_HORIZON',
        message: 'Horizon payload failed validation.',
        details: parsed.error.flatten()
      });
    }
    const saved: HorizonConfig = await store.saveHorizon(parsed.data);
    return {
      ok: true,
      horizon: saved,
      snapshot: store.getSnapshot()
    };
  });

  app.get('/ws/display', { websocket: true }, (socket) => {
    socket.send(
      JSON.stringify({
        type: 'snapshot',
        payload: store.getSnapshot()
      })
    );

    const unsubscribe = store.subscribe((snapshot) => {
      if (socket.readyState === 1) {
        socket.send(
          JSON.stringify({
            type: 'snapshot',
            payload: snapshot
          })
        );
      }
    });

    socket.on('close', () => {
      unsubscribe();
    });
    socket.on('error', () => {
      unsubscribe();
    });
  });
}
