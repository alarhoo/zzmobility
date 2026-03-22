/* eslint-disable no-console */
//This is the service worker with the Advanced caching

const CACHE = 'mobility-cache'
const precacheFiles = [
	'/resources/sap/ui/core/BusyIndicator.js',
	'sap/bc/ui5_ui5/sap/zzmobility/resources/sap/ui/core/themes/base/fonts/SAP-icons.woff',
	'sap/bc/ui5_ui5/sap/zzmobility/resources/sap/ui/core/themes/base/fonts/SAP-icons.ttf',
	'sap/bc/ui5_ui5/sap/zzmobility/resources/sap-ui-core.js',
	// '/control/GoogleMap.js.map',
	// '/control/GoogleMap-dbg.js',
	'/control/GoogleMap.js',
	'/controller/NotFound.controller.js',
	'/controller/Master.controller.js',
	'/controller/Map.controller.js',
	'/controller/Final.controller.js',
	'/controller/Detail.controller.js',
	'/controller/Container.controller.js',
	'/controller/BaseController.js',
	'/controller/App.controller.js',
	// '/controller/NotFound-dbg.controller.js',
	// '/controller/NotFound.controller.js.map',
	// '/controller/Master-dbg.controller.js',
	// '/controller/Master.controller.js.map',
	// '/controller/Map-dbg.controller.js',
	// '/controller/Map.controller.js.map',
	// '/controller/Final-dbg.controller.js',
	// '/controller/Final.controller.js.map',
	// '/controller/Detail-dbg.controller.js',
	// '/controller/Detail.controller.js.map',
	// '/controller/Container-dbg.controller.js',
	// '/controller/Container.controller.js.map',
	// '/controller/BaseController-dbg.js',
	// '/controller/BaseController.js.map',
	// '/controller/App-dbg.controller.js',
	// '/controller/App.controller.js.map',
	'/i18n/i18n_en.properties',
	'/i18n/i18n_en_US.properties',
	'/i18n/i18n.properties',
	'/js/dom-to-image.min.js',
	// '/js/dom-to-image.min-dbg.js',
	// '/js/dom-to-image.min.js.map',
	'/lib/Workorder.js',
	'/lib/Utils.js',
	'/lib/Offline.js',
	'/lib/Logger.js',
	'/lib/html2canvas.min.js',
	'/lib/DownloadOrders.js',
	'/lib/AutoRefresh.js',
	'/lib/ActivityLog.js',
	// '/lib/Workorder-dbg.js',
	// '/lib/Workorder.js.map',
	// '/lib/Utils-dbg.js',
	// '/lib/Utils.js.map',
	// '/lib/Offline-dbg.js',
	// '/lib/Offline.js.map',
	// '/lib/Logger-dbg.js',
	// '/lib/Logger.js.map',
	// '/lib/html2canvas.min-dbg.js',
	// '/lib/html2canvas.min.js.map',
	// '/lib/DownloadOrders-dbg.js',
	// '/lib/DownloadOrders.js.map',
	// '/lib/AutoRefresh-dbg.js',
	// '/lib/AutoRefresh.js.map',
	// '/lib/ActivityLog-dbg.js',
	// '/lib/ActivityLog.js.map',
	'/model/config.json',
	'/model/formatter.js',
	'/model/models.js',
	// '/model/models-dbg.js',
	// '/model/models.js.map',
	// '/model/formatter-dbg.js',
	// '/model/formatter.js.map',
	// '/service-worker.js',
	'/Component.js',
	// '/service-worker-dbg.js',
	// '/Component-dbg.js',
	// '/Component-preload.js',
	'/pwa-manifest.json',
	'/manifest.json',
	'/view/NotFound.view.xml',
	'/view/Master.view.xml',
	'/view/Map.view.xml',
	'/view/Final.view.xml',
	'/view/Detail.view.xml',
	'/view/Container.view.xml',
	'/view/App.view.xml',
	'/img/spotlight.png',
	'/img/pause.gif',
	'/img/hourglass.gif',
	'/img/favicon-32x32.png',
	'/img/favicon-16x16.png',
	'/img/directions_car.png',
	'/img/clock.gif',
	'/img/clock-1.gif',
	'/img/BWWB_LOGO.png',
	'/img/blue-dot.png',
	'/icons/web-app-manifest-512x512.png',
	'/icons/web-app-manifest-192x192.png',
	'/icons/manifest-icon-512.maskable.png',
	'/icons/manifest-icon-192.maskable.png',
	'/icons/logo.png',
	'/icons/favicon.ico',
	'/icons/favicon-96x96.png',
	'/icons/apple-touch-icon.png',
	'/icons/apple-icon-180.png',
	'/css/style.css',
	'/css/loader.css',
	'/fragment/TruckDialog.fragment.xml',
	'/fragment/SortDialog.fragment.xml',
	'/fragment/OfflineQueue.fragment.xml',
	'/fragment/MeterReadSummaryTable.fragment.xml',
	'/fragment/InfoDialog.fragment.xml',
	'/fragment/GroupDialog.fragment.xml',
	'/fragment/ErrorListQueue.fragment.xml',
	'/fragment/CommentsFeed.fragment.xml',
	'/fragment/AdditionalMeterTable.fragment.xml',
	'/fragment/ActivityLog.fragment.xml',
	'/fragment/AboutDialog.fragment.xml',
	'/index.html'
]

const offlineFallbackPage = 'offline.html'

const networkFirstPaths = ['/sap/opu/odata/.*']

const avoidCachingPaths = ['/sap/opu/odata/.*']

function pathComparer (requestUrl, pathRegEx) {
	return requestUrl.match(new RegExp(pathRegEx))
}

function comparePaths (requestUrl, pathsArray) {
	if (requestUrl) {
		for (let index = 0; index < pathsArray.length; index++) {
			const pathRegEx = pathsArray[index]
			if (pathComparer(requestUrl, pathRegEx)) {
				return true
			}
		}
	}

	return false
}

self.addEventListener('install', function (event) {
	console.log('[Service Worker] Install Event processing')

	console.log('[Service Worker] Skip waiting on install')
	self.skipWaiting()

	event.waitUntil(
		caches.open(CACHE).then(function (cache) {
			console.log('[Service Worker] Caching pages during install')
			return Promise.all(
				precacheFiles.map(async function (file) {
					try {
						await cache.add(file)
					} catch (error) {
						console.error(`Failed to cache ${file}: ${error.message}`)
						throw error
					}
				})
			).then(function () {
				return cache.add(offlineFallbackPage)
			})
		})
	)
})

// Allow sw to control of current page
self.addEventListener('activate', function (event) {
	console.log('[Service Worker] Claiming clients for current page')
	event.waitUntil(self.clients.claim())
})

// If any fetch fails, it will look for the request in the cache and serve it from there first
self.addEventListener('fetch', function (event) {
	const { url } = event.request
	if (event.request.method !== 'GET') {
		return
	}

	if (url.startsWith('chrome-extension') || url.includes('extension')) {
		return
	}

	if (comparePaths(url, networkFirstPaths)) {
		networkFirstFetch(event)
	} else {
		cacheFirstFetch(event)
	}
})

function cacheFirstFetch (event) {
	event.respondWith(
		fromCache(event.request).then(
			function (response) {
				// The response was found in the cache so we responde with it and update the entry

				// This is where we call the server to get the newest version of the
				// file to use the next time we show view
				event.waitUntil(
					fetch(event.request).then(function (response) {
						return updateCache(event.request, response)
					})
				)

				return response
			},
			function () {
				// The response was not found in the cache so we look for it on the server
				return fetch(event.request)
					.then(function (response) {
						// If request was success, add or update it in the cache
						event.waitUntil(updateCache(event.request, response.clone()))

						return response
					})
					.catch(function (error) {
						// The following validates that the request was for a navigation to a new document
						if (event.request.destination !== 'document' || event.request.mode !== 'navigate') {
							return
						}

						console.log('[Service Worker] Network request failed and no cache.' + error)
						// Use the precached offline page as fallback
						// eslint-disable-next-line consistent-return
						return caches.open(CACHE).then(function (cache) {
							cache.match(offlineFallbackPage)
						})
					})
			}
		)
	)
}

function networkFirstFetch (event) {
	event.respondWith(
		fetch(event.request)
			.then(function (response) {
				// If request was success, add or update it in the cache
				event.waitUntil(updateCache(event.request, response.clone()))
				return response
			})
			.catch(function (error) {
				console.log('[Service Worker] Network request Failed. Serving content from cache: ' + error)
				return fromCache(event.request)
			})
	)
}

function fromCache (request) {
	// Check to see if you have it in the cache
	// Return response
	// If not in the cache, then return error page
	return caches.open(CACHE).then(function (cache) {
		return cache.match(request).then(function (matching) {
			if (!matching || matching.status === 404) {
				return Promise.reject('no-match')
			}

			return matching
		})
	})
}

function updateCache (request, response) {
	if (!comparePaths(request.url, avoidCachingPaths)) {
		return caches.open(CACHE).then(function (cache) {
			return cache.put(request, response)
		})
	}

	return Promise.resolve()
}
