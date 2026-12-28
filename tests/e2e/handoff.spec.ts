import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createAccount,createProject,importSource,safeGoto} from './helpers';
// Run only with an isolated local database, never against a live deployment.
test('Smart Handoff: real Export tab, API, preview, source reference, download',async({page,context})=>{
  const account=await createAccount(context.request,'handoff');
  const id=await createProject(context.request,account.workspaceId,'Handoff fixture');
  const base=`/api/workspace/${account.workspaceId}/projects/${id}`;
  await importSource(context.request,account.workspaceId,id,'Decision: login = browser sessions\n- [ ] test login\nSynthetic transcript marker');
  await expect(await context.request.post(`${base}/memory`,{data:{kind:'CONSTRAINT',text:'No production changes',status:'CONFIRMED'}})).toBeOK();
  await expect(await context.request.post(`${base}/memory`,{data:{kind:'NOTE',text:'login pending proposal',status:'PENDING'}})).toBeOK();
  await context.addCookies([{name:'cc-locale',value:'en',url:process.env.E2E_BASE_URL??'http://localhost:3000'}]);
  await safeGoto(page,`/projects/${id}`);
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await page.getByLabel('What do you need to do?').fill('login');
  await page.getByRole('button',{name:'Compile handoff'}).click();
  const preview=page.getByTestId('handoff-preview');
  await expect(preview).toContainText('No production changes');
  await expect(preview).not.toContainText('pending proposal');
  await expect(preview).not.toContainText('Synthetic transcript marker');
  const contents=(await preview.textContent())!;
  await page.screenshot({path:test.info().outputPath('handoff-preview.png'),fullPage:true});
  // Firefox does not expose a stable test clipboard permission; instrument the
  // browser clipboard boundary and verify the exact text sent by the UI.
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(value:string)=>{document.body.dataset.testCopied=value;}}});});
  await page.getByRole('button',{name:'Copy',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Copied');
  expect(await page.evaluate(()=>document.body.dataset.testCopied)).toEqual(contents);
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download Markdown'}).click()]);
  expect(await readFile((await download.path())!,'utf8')).toEqual(contents);
  const references=[...contents.matchAll(/\]\((https?:\/\/[^)]+\/source\/[^)]+)\)/g)];
  expect(references.length).toBeGreaterThan(0);
  const source=await context.request.get(references[0][1]);await expect(source).toBeOK();expect((await source.json()).text).toContain('Synthetic transcript marker');
  await page.getByLabel('Context budget (estimate)').selectOption('2000');await expect(preview).not.toBeVisible();
});
