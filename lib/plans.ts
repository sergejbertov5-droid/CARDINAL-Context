// CARDINAL CONTEXT — server-managed pricing & limits.
// Prices/limits live here so they are enforced server-side and can be
// adjusted without touching client code.

import type { PlanTier } from "@prisma/client";

export interface PlanConfig {
  tier: PlanTier;
  priceRub: number; // per month; 0 = free
  maxProjects: number;
  maxSourcesPerProject: number;
  maxSourceBytes: number;
  aiSemantic: boolean;
  aiCallsPerMonth: number; // 0 = unlimited within fair-use
  conflictDetection: boolean;
  mcpAccess: boolean;
  extendedFormats: boolean; // json/txt/agents.md/claude.md beyond markdown
  historyDays: number;
  team: boolean;
  maxMembers: number;
}

const RUB = (n: number) => n;

export const PLANS: Record<PlanTier, PlanConfig> = {
  FREE: {
    tier: "FREE",
    priceRub: RUB(0),
    maxProjects: 2,
    maxSourcesPerProject: 50,
    maxSourceBytes: 1_000_000,
    aiSemantic: false,
    aiCallsPerMonth: 0,
    conflictDetection: false,
    mcpAccess: false,
    extendedFormats: false,
    historyDays: 30,
    team: false,
    maxMembers: 1,
  },
  PRO: {
    tier: "PRO",
    priceRub: RUB(499),
    maxProjects: 50,
    maxSourcesPerProject: 500,
    maxSourceBytes: 5_000_000,
    aiSemantic: true,
    aiCallsPerMonth: 200,
    conflictDetection: true,
    mcpAccess: true,
    extendedFormats: true,
    historyDays: 365,
    team: false,
    maxMembers: 1,
  },
  TEAM: {
    tier: "TEAM",
    priceRub: RUB(1990),
    maxProjects: 200,
    maxSourcesPerProject: 1000,
    maxSourceBytes: 10_000_000,
    aiSemantic: true,
    aiCallsPerMonth: 2000,
    conflictDetection: true,
    mcpAccess: true,
    extendedFormats: true,
    historyDays: 365,
    team: true,
    maxMembers: 25,
  },
};

export function planConfig(tier: PlanTier): PlanConfig {
  return PLANS[tier] ?? PLANS.FREE;
}
