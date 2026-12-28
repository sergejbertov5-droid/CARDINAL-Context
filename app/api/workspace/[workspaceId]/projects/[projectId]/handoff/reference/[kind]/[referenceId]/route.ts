import { json,run } from '@/lib/api';
import { handoffReference } from '@/lib/services/handoff-service';
export async function GET(_req:Request,{params}:{params:Promise<{workspaceId:string;projectId:string;kind:string;referenceId:string}>}) {
  const {workspaceId,projectId,kind,referenceId}=await params;
  return run(async()=>json(await handoffReference(workspaceId,projectId,kind,referenceId),200,{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}));
}
