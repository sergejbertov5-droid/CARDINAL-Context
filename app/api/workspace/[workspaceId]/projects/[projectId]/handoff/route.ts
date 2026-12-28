import { NextRequest } from 'next/server';
import { z } from 'zod';
import { error,json,run } from '@/lib/api';
import { smartHandoff } from '@/lib/services/handoff-service';
const schema=z.object({query:z.string().trim().min(1).max(500),budget:z.union([z.literal(2000),z.literal(4000),z.literal(8000)]),locale:z.enum(['ru','en']).default('ru')});
export async function POST(req:NextRequest,{params}:{params:Promise<{workspaceId:string;projectId:string}>}) {
  const {workspaceId,projectId}=await params;
  return run(async()=>{
    const parsed=schema.safeParse(await req.json().catch(()=>null));
    if(!parsed.success)return error('INVALID_INPUT','Invalid handoff options.');
    const canonical=process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL;
    const origin=canonical ? new URL(canonical).origin : req.nextUrl.origin;
    return json(await smartHandoff(workspaceId,projectId,parsed.data,origin),200,{'Cache-Control':'private, no-store'});
  },{rateLimitKey:`handoff:${workspaceId}`});
}
