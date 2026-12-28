import {describe,it,expect,vi,beforeEach} from 'vitest';
import {NextRequest} from 'next/server';
const db=vi.hoisted(()=>({user:null as string|null,member:false,project:false,read:vi.fn(),sourceRead:vi.fn(),findFirst:vi.fn(),all:vi.fn()}));
vi.mock('@/lib/auth',()=>({auth:{api:{getSession:vi.fn(async()=>db.user?{session:{id:'s',userId:db.user},user:{id:db.user}}:null)}}}));
vi.mock('next/headers',()=>({headers:vi.fn(async()=>new Headers())}));
vi.mock('@/lib/prisma',()=>({prisma:{workspaceMember:{findUnique:vi.fn(async()=>db.member?{role:'MEMBER'}:null)},project:{findFirst:vi.fn(async()=>db.project?{id:'p',workspaceId:'w',name:'P',goal:'Goal'}:null)},decision:{findMany:db.read,findFirst:db.findFirst},task:{findMany:db.read,findFirst:db.findFirst},memoryEntry:{findMany:db.read,findFirst:db.findFirst},conflict:{findMany:db.read,findFirst:db.findFirst},contextSource:{findMany:db.read,findFirst:db.sourceRead},$transaction:db.all}}));
import {POST} from '@/app/api/workspace/[workspaceId]/projects/[projectId]/handoff/route';
import {GET} from '@/app/api/workspace/[workspaceId]/projects/[projectId]/handoff/reference/[kind]/[referenceId]/route';
const params=Promise.resolve({workspaceId:'w',projectId:'p'});
const refParams=Promise.resolve({workspaceId:'w',projectId:'p',kind:'source',referenceId:'foreign'});
const request=()=>new NextRequest('https://demo.example/api/workspace/w/projects/p/handoff',{method:'POST',body:JSON.stringify({query:'login',budget:4000,locale:'en'})});
beforeEach(()=>{db.user=null;db.member=false;db.project=false;db.read.mockReset().mockResolvedValue([]);db.all.mockReset().mockImplementation((p:Promise<unknown>[])=>Promise.all(p));db.sourceRead.mockReset().mockResolvedValue(null);db.findFirst.mockReset().mockResolvedValue(null);});
describe('handoff project authorization',()=>{
  it('rejects anonymous calls before reading records',async()=>{expect((await POST(request(),{params})).status).toBe(401);expect((await GET(request(),{params:refParams})).status).toBe(401);expect(db.read).not.toHaveBeenCalled();expect(db.sourceRead).not.toHaveBeenCalled();});
  it('rejects non-member and foreign project',async()=>{db.user='u';expect((await POST(request(),{params})).status).toBe(404);db.member=true;expect((await POST(request(),{params})).status).toBe(404);expect(db.read).not.toHaveBeenCalled();});
  it('returns member preview without loading source text',async()=>{db.user='u';db.member=true;db.project=true;const res=await POST(request(),{params});expect(res.status).toBe(200);expect(res.headers.get('cache-control')).toBe('private, no-store');expect((await res.json()).content).toContain('Task handoff');expect(db.read.mock.calls[4][0]).toMatchObject({where:{projectId:'p'},select:{id:true}});expect(db.read.mock.calls[4][0].select).not.toHaveProperty('text');});
  it('binds original links to the requested project and denies missing reference',async()=>{db.user='u';db.member=true;db.project=true;const res=await GET(request(),{params:refParams});expect(res.status).toBe(404);expect(db.sourceRead.mock.calls[0][0].where).toEqual({id:'foreign',projectId:'p'});});
});
