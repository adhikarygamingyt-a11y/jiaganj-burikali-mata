/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "maskable-512.png",
    "revision": "b52f1f1307dbb44e7d7e1663f090d691"
  }, {
    "url": "maa-kali-idol.jpg",
    "revision": "fe962ff68b4fd77a321600c12f7ac9e5"
  }, {
    "url": "index.html",
    "revision": "5aa02f6d7ab673168eaf2a7716b32327"
  }, {
    "url": "icon-512.png",
    "revision": "ba05dd532aa0a90675e0db0cebfcf6f3"
  }, {
    "url": "icon-192.png",
    "revision": "23112c90b707c2dca937826ba685f4c6"
  }, {
    "url": "favicon-32.png",
    "revision": "26a3712c945d7ab4f821c9e253fba944"
  }, {
    "url": "favicon-16.png",
    "revision": "e2c9b1fa2a9825e2aa064ef975d10f37"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "63af19dfc35de9d03e3925db4d8f37a8"
  }, {
    "url": "1791452453929.png",
    "revision": "ba2373d707f720c80166bf0ba7d9f7b7"
  }, {
    "url": "audio/temple-bgm.mp3",
    "revision": "dccd6131a4448909e164b0b8e2968741"
  }, {
    "url": "audio/kali-meditation-bgm.mp3",
    "revision": "dccd6131a4448909e164b0b8e2968741"
  }, {
    "url": "audio/aarti-chimes-bgm.mp3",
    "revision": "dccd6131a4448909e164b0b8e2968741"
  }, {
    "url": "assets/web-Dl5pi7dB.js",
    "revision": null
  }, {
    "url": "assets/web-DZ9SEYCf.js",
    "revision": null
  }, {
    "url": "assets/web-B8yI07do.js",
    "revision": null
  }, {
    "url": "assets/index-DBKDmy7V.css",
    "revision": null
  }, {
    "url": "assets/index-1mwokvxw.js",
    "revision": null
  }, {
    "url": "1791452453929.png",
    "revision": "ba2373d707f720c80166bf0ba7d9f7b7"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "63af19dfc35de9d03e3925db4d8f37a8"
  }, {
    "url": "favicon-16.png",
    "revision": "e2c9b1fa2a9825e2aa064ef975d10f37"
  }, {
    "url": "favicon-32.png",
    "revision": "26a3712c945d7ab4f821c9e253fba944"
  }, {
    "url": "icon-192.png",
    "revision": "23112c90b707c2dca937826ba685f4c6"
  }, {
    "url": "icon-512.png",
    "revision": "ba05dd532aa0a90675e0db0cebfcf6f3"
  }, {
    "url": "maa-kali-idol.jpg",
    "revision": "fe962ff68b4fd77a321600c12f7ac9e5"
  }, {
    "url": "maskable-512.png",
    "revision": "b52f1f1307dbb44e7d7e1663f090d691"
  }, {
    "url": "audio/aarti-chimes-bgm.mp3",
    "revision": "dccd6131a4448909e164b0b8e2968741"
  }, {
    "url": "audio/kali-meditation-bgm.mp3",
    "revision": "dccd6131a4448909e164b0b8e2968741"
  }, {
    "url": "audio/temple-bgm.mp3",
    "revision": "dccd6131a4448909e164b0b8e2968741"
  }, {
    "url": "manifest.webmanifest",
    "revision": "034801ef2d5fb00e6899bc4a2cf39fa6"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
