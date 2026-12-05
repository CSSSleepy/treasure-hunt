/*
 * Treasure Hunt email alerts: a Google Apps Script web app.
 * It emails you each time a team completes a stop, and says whether they got there
 * by location (GPS) or forced it with "Mark as arrived".
 *
 * SETUP (about 5 minutes, free, uses your own Gmail):
 *  1. Go to https://script.google.com and click "New project".
 *  2. Delete what's there, paste in this whole file, and click Save.
 *  3. Choose "testAlert" in the function dropdown at the top and click Run.
 *     Google asks for permission to send email as you: allow it.
 *     You should get a test email within a minute.
 *  4. Click Deploy → New deployment → the gear icon → "Web app".
 *       Execute as:      Me
 *       Who has access:  Anyone
 *     Click Deploy and copy the "Web app" URL (it ends in /exec).
 *  5. Paste that URL into notifyUrl in waypoints.js.
 *
 * Alerts go to the Google account that deploys this script. To send them somewhere
 * else, put an address in SEND_TO below, e.g. const SEND_TO = 'someone@example.com';
 * If you edit this file later, redeploy with Deploy → Manage deployments → Edit →
 * Version: New version, so the same URL picks up the change.
 */
const SEND_TO = '';

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (_) {
    return reply('bad request');
  }

  // The phone may resend an alert it wasn't sure got through. Only email it once.
  const id = clip(d.id, 200);
  const cache = CacheService.getScriptCache();
  if (id && cache.get(id)) return reply('duplicate');

  sendAlert(d);
  if (id) cache.put(id, '1', 6 * 60 * 60);
  return reply('ok');
}

function sendAlert(d) {
  const forced = d.method !== 'location';
  const team = clip(d.team, 60) || 'A team';
  const stop = `${clip(d.stop, 3)}/${clip(d.total, 3)}`;
  const stopName = clip(d.stopName, 80);
  const how = forced ? 'FORCED (Mark as arrived)' : 'Location (GPS)';
  const when = d.at ? new Date(d.at) : new Date();

  const subject = `${forced ? '✋' : '📍'} ${team} completed stop ${stop}: ${stopName} (${forced ? 'forced' : 'location'})` +
    (d.finished ? ' 🏆 FINISHED' : '');
  const body = [
    `${team} completed stop ${stop}: ${stopName}`,
    '',
    `How:   ${how}`,
    `When:  ${Utilities.formatDate(when, Session.getScriptTimeZone(), 'EEE d MMM, h:mm a')}`,
    `Code:  ${clip(d.code, 30)}`,
    d.finished ? '\n🏆 That was their last stop: they have finished the hunt!' : null,
    '',
    `Sent by ${clip(d.hunt, 80) || 'the treasure hunt'}.`,
  ].filter((line) => line !== null).join('\n');

  MailApp.sendEmail(SEND_TO || Session.getEffectiveUser().getEmail(), subject, body);
}

// Run this once from the editor to grant permission and check emails arrive.
function testAlert() {
  sendAlert({
    hunt: 'Birthday Treasure Hunt (test)', team: 'Team Test', code: 'TEST',
    stop: 1, total: 4, stopName: 'Test Stop', method: 'location', finished: false,
    at: new Date().toISOString(),
  });
}

function clip(v, n) {
  return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').slice(0, n);
}

function reply(text) {
  return ContentService.createTextOutput(text);
}
