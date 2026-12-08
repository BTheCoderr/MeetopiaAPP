const test = require('node:test');
const assert = require('node:assert/strict');
const { reportEmailConfig, sendReportAlert } = require('./reportEmail');
const env = { REPORT_EMAIL_ENABLED:'true', REPORT_EMAIL_PROVIDER:'brevo', BREVO_API_KEY:'ci-not-real', REPORT_FROM_EMAIL:'sender@example.invalid', REPORT_NOTIFY_EMAIL:'review@example.invalid' };
test('explicit config only, staging and CI cannot send', () => {
  assert.ok(reportEmailConfig(env));
  for (const extra of [{MEETOPIA_DEPLOY_ENV:'ci'},{MEETOPIA_DEPLOY_ENV:'staging'},{REPORT_EMAIL_ENABLED:'false'},{BREVO_API_KEY:''},{REPORT_FROM_EMAIL:''},{REPORT_EMAIL_PROVIDER:'unknown'}]) assert.equal(reportEmailConfig({...env,...extra}),null);
});
test('Brevo alert only includes report reference; requires accepted message ID', async () => {
  const config = reportEmailConfig(env);
  assert.equal(await sendReportAlert(config,'test-report',true,async(url,init)=>{
    assert.equal(url,'https://api.brevo.com/v3/smtp/email');
    assert.equal(init.headers['api-key'],'ci-not-real');
    const payload=JSON.parse(init.body);
    assert.equal(payload.sender.name,'Meetopia');
    assert.equal(payload.to[0].email,env.REPORT_NOTIFY_EMAIL);
    assert.ok(payload.textContent.includes('test-report'));
    assert.ok(!payload.textContent.includes('ci-not-real'));
    assert.equal(init.redirect,'error');
    return new Response(JSON.stringify({messageId:'test'}),{status:201});
  }),true);
  assert.equal(await sendReportAlert(config,'test-report',false,async()=>new Response('{}',{status:201})),false);
  assert.equal(await sendReportAlert(config,'test-report',false,async()=>{throw Error('offline')}),false);
});
