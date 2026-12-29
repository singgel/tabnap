importScripts('settings.js');
const alarm = 'tabnap';
const session = chrome.storage.session;
let queue = Promise.resolve();

function schedule(change) {
  queue = queue.then(async () => {
    const {since = {}, selected = {}} = await session.get(['since', 'selected']);
    if (change) {
      const old = selected[change.windowId];
      if (old != null) since[old] = change.time;
      delete since[change.tabId];
      selected[change.windowId] = change.tabId;
      await session.set({since, selected});
      return;
    }
    const delay = (await readMinutes()) * 60000;
    const tabs = await chrome.tabs.query({});
    const now = Date.now();
    const next = {}, active = {};
    const due = [];
    for (const t of tabs) {
      if (t.active) active[t.windowId] = t.id;
      if (t.active || t.discarded) continue;
      next[t.id] = since[t.id] ?? now;
      if (now - next[t.id] >= delay && eligible(t)) due.push(t.id);
    }
    await session.set({since: next, selected: active});
    for (const id of due) {
      try {
        const tab = await chrome.tabs.get(id);
        if (eligible(tab) && tab.lastAccessed <= next[id]) {
          await chrome.tabs.discard(id);
        } else if (tab.lastAccessed > next[id]) {
          next[id] = now;
          await session.set({since: next});
        }
      } catch (error) {
        // A tab may close or become unavailable between checks.
        console.debug(error.message);
      }
    }
  }).catch(console.error);
  return queue;
}

function eligible(t) {
  return !t.active && !t.pinned && !t.audible && !t.discarded &&
    t.autoDiscardable && t.status === 'complete';
}

chrome.tabs.onActivated.addListener(info => schedule({...info, time: Date.now()}));
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === alarm) schedule();
});
async function start() {
  if (!await chrome.alarms.get(alarm)) {
    await chrome.alarms.create(alarm, {periodInMinutes: 0.5});
  }
  await schedule();
}
chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);
start();
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
