// Audit trail helper. Every mutating action and every sensitive access
// (MCP tool calls, exports, admin actions) is recorded here.

import { prisma } from "@/lib/prisma";

export interface AuditInput {
  action: string; // e.g. "project.create", "mcp.export_context"
  entityType: string; // e.g. "Project", "McpToken"
  entityId?: string;
  workspaceId?: string;
  userId?: string;
  ip?: string;
  metadata?: Record<string, unknown>;
}

export async function audit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        workspaceId: input.workspaceId,
        userId: input.userId,
        ip: input.ip,
        metadata: input.metadata ? (input.metadata as object) : undefined,
      },
    });
  } catch {
    // Auditing must never break the primary operation.
    console.error("[audit] failed to write audit entry", input.action);
  }
}
