"use strict";

const cachePrefix = "gift-list-shell-";
const cacheName = `${cachePrefix}v1`;
const root = new URL("./", self.location.href).href;
const index = new URL("index.html", root).href;
const shell = new Set([index, ...["styles.css", "app.js", "gift.svg", "manifest.webmanifest"]
  .map((path) => new URL(path, root).href)]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...shell].map((url) => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  let key = request.url;
  if (request.mode === "navigate") {
    const url = new URL(key);
    url.search = "";
    if (url.href !== root && url.href !== index) return;
    key = index;
  }
  if (!shell.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      response = await fetch(request);
    } catch {
      return (await cache.match(key)) ?? Response.error();
    }
    if (response.ok) await cache.put(key, response.clone()).catch(() => {});
    return response;
  })());
});
