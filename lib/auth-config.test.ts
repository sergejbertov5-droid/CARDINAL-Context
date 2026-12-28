import {describe,it,expect,vi} from 'vitest';
import {resolveAuthSecret} from './auth-config';
import {isUnavailableMailPath,rejectUnavailableMail,EMAIL_UNAVAILABLE} from './auth-mail-guard';

describe('authentication security defaults',()=>{
  it.each([undefined,'','short',' '.repeat(64),'dev-only-insecure-secret-change-me'])('fails closed in production with missing or weak known secret',secret=>{
    expect(()=>resolveAuthSecret({NODE_ENV:'production',BETTER_AUTH_SECRET:secret})).toThrow('BETTER_AUTH_SECRET must be configured');
  });
  it('uses explicit production secret without printing it',()=>{
    const fixture='synthetic-only-'+Array.from({length:32},(_,i)=>(i%10)).join('');expect(resolveAuthSecret({NODE_ENV:'production',BETTER_AUTH_SECRET:fixture})).toBe(fixture);
  });
  it('preserves local development with a process-stable ephemeral random secret',()=>{
    const a=resolveAuthSecret({NODE_ENV:'development'});expect(a).toMatch(/^[a-f0-9]{64}$/);expect(resolveAuthSecret({NODE_ENV:'development'})).toBe(a);expect(resolveAuthSecret({NODE_ENV:'test'})).toBe(a);
    expect(resolveAuthSecret({NODE_ENV:'test',BETTER_AUTH_SECRET:'local-fixture'})).toBe('local-fixture');
  });
});
describe('mail delivery guard',()=>{
  it.each(['/request-password-reset','/send-verification-email','/email-otp/send-verification-otp','/email-otp/request-password-reset','/forget-password/email-otp','/email-otp/request-email-change','/request-password-reset/'])('blocks mail issuance path %s',(path)=>expect(isUnavailableMailPath(path)).toBe(true));
  it.each(['/sign-up/email','/sign-in/email','/get-session','/email-otp/reset-password','/sign-out','/request-password-reset-malicious'])('does not interfere with ordinary or existing-token endpoints %s',path=>expect(isUnavailableMailPath(path)).toBe(false));
  it('sender fails closed without writing recipient or token to console',async()=>{
    const spies=[vi.spyOn(console,'log').mockImplementation(()=>{}),vi.spyOn(console,'warn').mockImplementation(()=>{}),vi.spyOn(console,'error').mockImplementation(()=>{})];
    try {const callback=rejectUnavailableMail as (...args:unknown[])=>Promise<never>;await expect(callback({email:'synthetic@example.com',otp:'SYNTHETIC_OTP',url:'https://example.test/RESET_SYNTHETIC'})).rejects.toMatchObject({statusCode:503,body:EMAIL_UNAVAILABLE});for(const s of spies)expect(s).not.toHaveBeenCalled();}finally{for(const s of spies)s.mockRestore();}
  });
});
