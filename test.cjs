const vm = require('node:vm'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const dir = process.argv[2] || process.env.TABNAP_DIR || __dirname;
assert.deepEqual(
  JSON.parse(fs.readFileSync(dir + '/manifest.json')).permissions,
  ['alarms', 'storage'],
);
let now = 1000,
  state = {},
  calls = [],
  alarm;
const tabs = [
  { active: true },
  {},
  { pinned: true },
  { audible: true },
  { autoDiscardable: false },
  { discarded: true },
  { status: 'loading' },
  { lastAccessed: 50000 },
  { active: true, windowId: 2 },
].map((t, id) => ({
  id,
  windowId: 1,
  status: 'complete',
  autoDiscardable: true,
  lastAccessed: 0,
  ...t,
}));
const event = { addListener() {} };
let minutes;
const chrome = {
  action: { onClicked: event },

  storage: {
    local: { get: async () => ({ minutes }) },
    session: {
      get: async () => structuredClone(state),
      set: async (x) => Object.assign(state, structuredClone(x)),
    },
  },
  tabs: {
    query: async () => tabs,
    get: async (id) => tabs[id],
    discard: async (id) => {
      calls.push(id);
      tabs[id].discarded = true;
    },
    onActivated: event,
  },
  alarms: {
    onAlarm: event,
    get: async () => alarm,
    create: async (n, a) => (alarm = a),
  },
  runtime: { onInstalled: event, onStartup: event },
};
const ctx = vm.createContext({ chrome, Date: { now: () => now }, console });
ctx.importScripts = (name) =>
  vm.runInContext(fs.readFileSync(dir + '/' + name, 'utf8'), ctx, {
    filename: dir + '/' + name,
  });
vm.runInContext(fs.readFileSync(dir + '/worker.js', 'utf8'), ctx, {
  filename: dir + '/worker.js',
});
(async () => {
  await ctx.start();
  assert.equal(alarm.periodInMinutes, 0.5);
  now += 299999;
  await ctx.schedule();
  assert.deepEqual(calls, []);
  now++;
  await ctx.schedule();
  assert.deepEqual(calls, [1]);
  tabs[0].active = false;
  tabs[2].active = true;
  await ctx.schedule({ windowId: 1, tabId: 2, time: now });
  now += 299999;
  await ctx.schedule();
  assert.deepEqual(calls, [1]);
  now++;
  await ctx.schedule();
  assert.deepEqual(calls, [1, 0, 7]);
  for (minutes of [0, -1, 1.5, 1441, null, '15'])
    assert.equal(await ctx.readMinutes(), 5);
  minutes = 1440;
  assert.equal(await ctx.readMinutes(), 1440);
  tabs[3].audible = false;
  now += 60000;
  await ctx.schedule();
  assert.deepEqual(calls, [1, 0, 7]);
  minutes = 1;
  await ctx.schedule();
  assert.deepEqual(calls, [1, 0, 7, 3]);
  tabs[4].autoDiscardable = true;
  tabs[4].lastAccessed = now;
  await ctx.schedule();
  now += 59999;
  await ctx.schedule();
  assert.deepEqual(calls, [1, 0, 7, 3]);
  now++;
  await ctx.schedule();
  assert.deepEqual(calls, [1, 0, 7, 3, 4]);
  console.log(
    'PASS: threshold, selection, protection, reset, multiple windows',
  );
})();
