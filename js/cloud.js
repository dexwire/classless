// Keeps this device and the player's account in step. The device copy always
// saves first, so the game works offline and catches up later.
import { CLOUD } from './config.js';
import { store, persist, clean, useSlot, find } from './store.js';

export const cloud = { status: CLOUD.clientId ? 'signed-out' : 'off', name: '', error: '' };

let sdk, auth, link, changed;
let retry = 2000;
let retryTimer, sendTimer;
const sent = new Map(); // id -> newest updatedAt the server is known to have
const waiting = new Set();

const set = (status, error = '') => { Object.assign(cloud, { status, error }); changed(); };

async function load() {
  sdk ??= await import('../vendor/cloud.js');
  auth ??= sdk.auth(CLOUD);
}

function receive(rows) {
  let news = false;
  for (const row of rows) {
    sent.set(row.id, Math.max(row.updatedAt, sent.get(row.id) || 0));
    const mine = find(row.id);
    const localTime = Math.max(mine?.updatedAt || 0, store.deleted[row.id] || 0);
    if (row.updatedAt <= localTime) continue;
    news = true;
    store.characters = store.characters.filter((c) => c !== mine);
    delete store.deleted[row.id];
    if (row.deleted) store.deleted[row.id] = row.updatedAt;
    else {
      try {
        store.characters.push(clean({ ...JSON.parse(row.json), id: row.id, updatedAt: row.updatedAt }));
      } catch (error) {
        console.error('Skipped a damaged save', row.id, error);
      }
    }
  }
  if (news) { persist(); changed(true); }
}

async function push() {
  if (!link) return;
  const current = link;
  const rows = [
    ...store.characters.map((c) => ({ id: c.id, updatedAt: c.updatedAt, deleted: false, json: JSON.stringify(c) })),
    ...Object.entries(store.deleted).map(([id, updatedAt]) => ({ id, updatedAt, deleted: true, json: '' })),
  ].filter((r) => r.updatedAt > (sent.get(r.id) || 0) && !waiting.has(r.id));
  let failure = '';
  await Promise.all(rows.map(async (row) => {
    waiting.add(row.id);
    try {
      await current.save(row);
      sent.set(row.id, Math.max(row.updatedAt, sent.get(row.id) || 0));
    } catch (error) {
      failure = error?.message || 'Could not save online';
    } finally {
      waiting.delete(row.id);
    }
  }));
  if (link !== current) return;
  if (failure) set('error', failure);
  else {
    if (cloud.status !== 'synced') set('synced');
    // Pick up anything edited while the last save was on its way.
    if (store.characters.some((c) => c.updatedAt > (sent.get(c.id) || 0))) schedule();
  }
}

function schedule() {
  clearTimeout(sendTimer);
  sendTimer = setTimeout(push, 600);
}

function lost() {
  if (!link && cloud.status !== 'connecting') return;
  link = null;
  set('offline');
  clearTimeout(retryTimer);
  retryTimer = setTimeout(open, retry);
  retry = Math.min(60_000, retry * 2);
}

async function open() {
  clearTimeout(retryTimer);
  if (link || cloud.status === 'connecting') return;
  set('connecting');
  try {
    await load();
    const user = await auth.user();
    if (!user) { set(store.key === 'classless.guest' ? 'signed-out' : 'expired'); return; }
    cloud.name = user.profile.preferred_username || user.profile.name || 'your account';
    if (store.key !== `classless.account.${user.profile.sub}`) sent.clear();
    useSlot(user.profile.sub);
    changed(true);
    link = await sdk.connect(CLOUD, user.id_token, { onRows: receive, onClose: lost });
    retry = 2000;
    set('synced');
    await push();
  } catch (error) {
    console.error('Cloud saves', error);
    if (cloud.status === 'connecting') lost();
  }
}

export async function signIn() {
  try {
    await load();
    await auth.signIn();
  } catch (error) {
    console.error('Sign in', error);
    set(cloud.status, 'Could not reach the sign-in page. Check your connection and try again.');
  }
}

export async function signOut() {
  const old = link;
  if (old) await push();
  link = null;
  set('signed-out');
  old?.close();
  clearTimeout(retryTimer);
  sent.clear();
  await load().then(() => auth.signOut()).catch(() => {});
  useSlot(null);
  changed(true);
}

// onChange(true) means the characters changed, not only the status.
export async function start(onChange) {
  changed = onChange;
  if (cloud.status === 'off') return;
  store.onSave = schedule;
  addEventListener('online', open);
  const query = new URLSearchParams(location.search);
  if (query.has('state') && (query.has('code') || query.has('error'))) {
    try {
      await load();
      await auth.finishSignIn();
    } catch (error) {
      console.error('Sign in', error);
      cloud.error = 'Sign-in did not finish. Please try again.';
    }
    history.replaceState(null, '', location.pathname + location.hash);
    if (cloud.error) { changed(); if (store.key === 'classless.guest') return; }
  } else if (store.key === 'classless.guest') return;
  await open();
}
