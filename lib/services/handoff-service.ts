import { prisma } from '@/lib/prisma';
import { ApiError } from '@/lib/session';
import { requireProject } from '@/lib/services/project-service';
import { buildHandoff, type HandoffBudget, type HandoffLocale } from '@/lib/context-engine/handoff';
const MAX_RECORDS = 5000;
export async function smartHandoff(workspaceId: string, projectId: string, options: {query:string; budget:HandoffBudget; locale:HandoffLocale}, origin: string) {
  const { project } = await requireProject(workspaceId, projectId);
  const where = {projectId};
  const take = MAX_RECORDS + 1;
  const [decisions,tasks,memories,conflicts,sources] = await prisma.$transaction([
    prisma.decision.findMany({where,take,select:{id:true,key:true,value:true,active:true,supersededBy:true,sourceId:true,updatedAt:true}}),
    prisma.task.findMany({where,take,select:{id:true,text:true,done:true,stale:true,sourceId:true,updatedAt:true}}),
    prisma.memoryEntry.findMany({where,take,select:{id:true,kind:true,text:true,status:true,meta:true,sourceId:true,updatedAt:true}}),
    prisma.conflict.findMany({where,take,select:{id:true,key:true,status:true}}),
    prisma.contextSource.findMany({where,take,select:{id:true}})
  ]);
  if ([decisions,tasks,memories,conflicts,sources].some(rows=>rows.length>MAX_RECORDS)) throw new ApiError('HANDOFF_LIMIT','Too many project records for a complete handoff. Narrow or archive the project first.',413);
  return buildHandoff({...options, project:{name:project.name,goal:project.goal}, decisions,tasks,memories,conflicts,sourceIds:sources.map(s=>s.id),referenceBase:`/api/workspace/${workspaceId}/projects/${projectId}/handoff/reference`,referenceOrigin:origin});
}
export async function handoffReference(workspaceId:string, projectId:string, kind:string, referenceId:string) {
  await requireProject(workspaceId, projectId);
  const where={id:referenceId,projectId};
  let row: unknown;
  switch(kind){
    case 'decision': row=await prisma.decision.findFirst({where});break;
    case 'task': row=await prisma.task.findFirst({where});break;
    case 'memory': row=await prisma.memoryEntry.findFirst({where});break;
    case 'conflict': row=await prisma.conflict.findFirst({where});break;
    case 'source': row=await prisma.contextSource.findFirst({where,select:{id:true,title:true,platform:true,text:true,createdAt:true}});break;
    default: throw new ApiError('NOT_FOUND','Reference not found.',404);
  }
  if(!row) throw new ApiError('NOT_FOUND','Reference not found.',404);
  return row;
}
