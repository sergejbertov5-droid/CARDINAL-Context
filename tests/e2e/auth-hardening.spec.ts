import {test,expect} from '@playwright/test';
import { createAccount, safeGoto } from './helpers';

// Synthetic fixture only: never run against an external/live deployment.
test('auth remains usable but unavailable mail never reports success',async({page,context})=>{
  const origin=process.env.E2E_BASE_URL??'http://localhost:3000';
  const account=await createAccount(context.request,'auth-hardening');
  const mailPaths=['/request-password-reset','/send-verification-email','/email-otp/send-verification-otp','/email-otp/request-password-reset','/forget-password/email-otp','/email-otp/request-email-change'];
  for(const path of mailPaths){
    const res=await context.request.post('/api/auth'+path,{data:{email:account.email,type:'forget-password'},headers:{origin,referer:origin+'/'}});
    expect(res.status(),path).toBe(503);expect(await res.json()).toMatchObject({code:'EMAIL_NOT_CONFIGURED'});expect(res.headers()['cache-control']).toBe('no-store');
  }
  const extra=await context.request.post('/api/auth/request-password-reset',{data:{email:'nonexistent-mail-test@example.com'},headers:{origin,referer:origin+'/'}});
  expect(extra.status()).toBe(503);expect(await extra.json()).toMatchObject({code:'EMAIL_NOT_CONFIGURED'});
  await context.addCookies([{name:'cc-locale',value:'en',url:origin}]);
  // The auth pages redirect authenticated users; sign out first.
  await context.request.post('/api/auth/sign-out',{headers:{origin,referer:origin+'/'}});
  await safeGoto(page,'/recover');
  await page.getByPlaceholder('you@example.com').fill(account.email);
  await page.getByRole('button',{name:'Send code',exact:true}).click();
  await expect(page.getByText('Email delivery is not configured. Contact an administrator.',{exact:true})).toBeVisible();
  await expect(page.getByText('If an account exists for this email, a reset code has been issued.',{exact:true})).not.toBeVisible();
  await page.getByRole('button',{name:'Password',exact:true}).click();
  await page.getByRole('button',{name:'Send code',exact:true}).click();
  await expect(page.getByText('Email delivery is not configured. Contact an administrator.',{exact:true})).toBeVisible();
});
