import assert from "node:assert/strict";
import test from "node:test";

// Load the built plugin with a simulated Decky and Steam. The page and panel stay unmounted.
const routes = new Map();
const calls = [];

const api = {
  _version: 2,
  callable: (name) => (...args) => { calls.push([name, ...args]); return Promise.resolve(null); },
  addEventListener: (_, fn) => fn,
  removeEventListener: () => undefined,
  toaster: { toast: () => undefined },
  routerHook: {
    addRoute: (path, component) => routes.set(path, component),
    removeRoute: (path) => routes.delete(path),
  },
};
const wake = { registered: 0, unregistered: 0 };
globalThis.window = {
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: { connect: () => api },
  SteamClient: { System: { RegisterForOnResumeFromSuspend: () => {
    wake.registered++;
    return { unregister: () => { wake.unregistered++; } };
  } } },
};
globalThis.SP_REACT = {};
globalThis.SP_JSX = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
globalThis.DFL = { staticClasses: { Title: "Title" }, Navigation: {} };

const { default: load } = await import("../dist/index.js");

test("adds the page and removes it again", async () => {
  const plugin = load();
  assert.equal(plugin.name, "Waves");
  assert.ok(routes.has("/waves"));
  // Without a library (the backend answered nothing) loading does not throw.
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(calls[0], ["get_library", false]);
  // Waking from sleep is watched while the plugin is loaded, and no longer after.
  assert.equal(wake.registered, 1);
  // What is playing is shared with other plugins (nothing yet), and taken back on unload.
  assert.equal(globalThis.WavesNowPlaying.version, 1);
  assert.equal(globalThis.WavesNowPlaying.current(), null);
  plugin.onDismount();
  assert.equal(globalThis.WavesNowPlaying, undefined);
  assert.equal(routes.size, 0);
  assert.equal(wake.unregistered, 1);
});
