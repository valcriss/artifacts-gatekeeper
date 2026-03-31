import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export const analyzeSchema = z.object({
  name: z.string().min(1),
  version: z.string().optional()
});

export const pythonResolveQuerySchema = z.object({
  pythonVersion: z.string().optional(),
  platform: z.string().optional(),
  allowSourceDistributions: z.coerce.boolean().optional()
});

export const dockerResolveQuerySchema = z.object({
  tag: z.string().min(1)
});

export const artifactsQuerySchema = z.object({
  type: z.string().optional(),
  term: z.string().optional(),
  status: z.string().optional(),
  version: z.string().optional(),
  minScore: z.coerce.number().optional(),
  maxScore: z.coerce.number().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional()
});

export const createRequestSchema = z.object({
  artifactId: z.string().min(1),
  reason: z.string().min(3)
});

export const reviewRequestSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reviewComment: z.string().optional()
});

export const overrideSchema = z.object({
  status: z.enum(["approved", "warn", "review", "blocked"]),
  reason: z.string().min(3)
});

export const scoringSchema = z.object({
  weights: z.object({
    vulnerabilities: z.number(),
    supplyChain: z.number(),
    provenance: z.number(),
    freshness: z.number(),
    maintenance: z.number(),
    reputation: z.number(),
    hygiene: z.number()
  }),
  thresholds: z.object({
    warn: z.number(),
    review: z.number(),
    block: z.number()
  })
});

export const platformModeSchema = z.object({
  mode: z.enum(["observation", "warn", "enforce"])
});
