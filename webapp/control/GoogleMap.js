/* eslint-disable fiori-custom/sap-no-hardcoded-url */
/* eslint-disable fiori-custom/sap-no-dom-insertion */
/* eslint-disable no-undef */
/* eslint-disable fiori-custom/sap-no-navigator */
/* eslint-disable fiori-custom/sap-no-element-creation */
/* eslint-disable fiori-custom/sap-no-inner-html-access */
/* eslint-disable fiori-custom/sap-no-inner-html-write */

sap.ui.define([
	'sap/ui/core/Control',
	'sap/m/MessageBox',
	'sap/ui/core/HTML',
	'sap/m/MessageToast'
], function (Control, MessageBox, HTML, MessageToast) {

	const className = 'bwwb.fiori.zzmobility.control.GoogleMap'
	const MAP_ID = 'MOBILITY_MAP'
	const GOOGLE_MAPS_API_URL = 'https://maps.googleapis.com/maps/api/js'

	const _Control = Control.extend(className, {
		constructor: function () {
			this._map = null
			this._mapInitialized = false
			Control.apply(this, arguments)
		},
		metadata: {
			aggregations: {
				_map: {
					type: 'sap.ui.core.HTML',
					multiple: false,
					visibility: 'hidden'
				}
			},
			properties: {
				addresses: {
					type: 'object[]'
				},
				selectedOrder: {
					type: 'string'
				},
				selectedOrderType: {
					type: 'string'
				},
				width: {
					type: 'sap.ui.core.CSSSize',
					defaultValue: '100%'
				},
				height: {
					type: 'sap.ui.core.CSSSize',
					defaultValue: '92vh'
				},
				mapType: {
					type: 'string',
					defaultValue: 'roadmap'
				},
				mapZoom: {
					type: 'string',
					defaultValue: '10'
				}
			}
		},
		renderer: {
			apiVersion: 2,
			render: (oRm, oControl) => {
				oRm.write('<div')
				oRm.writeControlData(oControl)
				oRm.addClass('mapContainer')
				oRm.writeClasses()
				oRm.write('>')

				const map = oControl.getAggregation('_map')
				map.setContent(`<div style="width: 100%; min-height: 50vh; height: ${oControl.getHeight()};">Loading...</div>`)
				oRm.renderControl(oControl.getAggregation('_map'))
				oRm.write('</div>')
			}
		}
	})

	_Control.prototype.init = function () {
		if (this._map === null) {
			const mapContainer = new HTML({
				preferDOM: true
			})
			this.setAggregation('_map', mapContainer)
		}

		 // Check if the Google Maps API is already loaded
		 if (!window.google || !window.google.maps) {
			this._loadGoogleMapsAPI()
		}
	}

	_Control.prototype._loadGoogleMapsAPI = function () {
		return new Promise((resolve, reject) => {
			const apiKey = 'AIzaSyBGpkS0o9Y6et0Ic1SIUhVTQfocI9rzlM8'
			if (!apiKey) {
				MessageBox.error('Google Maps API key is required.')
				reject(new Error('API key not provided.'))
				return
			}

			const script = document.createElement('script')
			script.src = `${GOOGLE_MAPS_API_URL}?key=${apiKey}&callback=_googleMapsLoaded`
			script.async = true
			script.defer = true
			document.head.appendChild(script)

			// Create a global callback function
			// eslint-disable-next-line fiori-custom/sap-no-global-define
			window._googleMapsLoaded = () => {
				resolve()
				delete window._googleMapsLoaded // Clean up the global function
			}

			script.onerror = () => {
				reject(new Error('Failed to load Google Maps API.'))
				delete window._googleMapsLoaded // Clean up in case of error
			}
		})
	}

	_Control.prototype.onAfterRendering = async function () {
		if (this.getAddresses()) {
			try {
				await this._initializeMap()
				const currentLocation = await this._getCurrentLocation()
				this._createCurrentLocationMarker(currentLocation)

				const addresses = sap.ui.getCore().getModel('download').getProperty('/AddressListSet')
				const geocodedAddresses = await this._getGeoCodeAddresses(addresses)

				const processedData = this._createUniqueCoordinates(geocodedAddresses)
				await this._createMarkers(processedData, currentLocation)

				const selectedAddress = geocodedAddresses.find((a) => a.orderId === this.getSelectedOrder())
				await this._showDirection(currentLocation, selectedAddress)

				// this._mapInitialized = true
			} catch (error) {
				MessageToast.show(error.message)
				MessageBox.error(`Map initialization failed: ${error.message}`)
			}
		}
	}

	_Control.prototype._initializeMap = async function () {
		const mapContainer = this.getAggregation('_map').getDomRef()
		const zoom = parseInt(this.getMapZoom(), 10)

		const mapOptions = {
			mapId: MAP_ID,
			mapTypeId: 'roadmap',
			zoom: zoom,
			fullscreenControl: true
		}

		try {
			const { Map } = await google.maps.importLibrary('maps')
			this._map = new Map(mapContainer, mapOptions)
		} catch (error) {
			MessageToast.show(error.message)
			throw new Error('Failed to load Google Maps API.')
		}
	}

	_Control.prototype._getCurrentLocation = function () {
		return new Promise((resolve, reject) => {
			const getLocation = () => {
				if (navigator.geolocation) {
					navigator.geolocation.getCurrentPosition(
						(position) => {
							// // Birmingham Latitude: 33.51591750591589, Longitude: -86.82000820531717
							// resolve({
							// 	lat: 33.51591750591589,
							// 	lng: -86.82000820531717
							// })
							resolve({
								lat: position.coords.latitude,
								lng: position.coords.longitude
							})
						},
						(error) => {
							if (error.code === error.PERMISSION_DENIED) {
								MessageBox.warning('Location permission was denied. To use this feature, please enable location services in your browser settings and refresh the page.', {
									actions: [sap.m.MessageBox.Action.OK],
									onClose: () => {
										// Optionally, you can also direct the user to browser settings or guide them with further instructions
									}
								})
							} else if (error.code === error.POSITION_UNAVAILABLE) {
								reject(new Error('Position unavailable. Please ensure GPS is enabled.'))
							} else if (error.code === error.TIMEOUT) {
								reject(new Error('Geolocation request timed out.'))
							} else {
								reject(new Error('Geolocation failed: ' + error.message))
							}
						}
					)
				} else {
					reject(new Error('Geolocation is not supported by this browser.'))
				}
			}

			getLocation() // Request location initially
		})
	}

	_Control.prototype._createCurrentLocationMarker = async function (currentLocation) {
		try {
			const {
				AdvancedMarkerElement
			} = await google.maps.importLibrary('marker')

			const currentLocationImg = document.createElement('img')
			currentLocationImg.src = '/sap/bc/ui5_ui5/sap/zzmobility/img/blue-dot.png'

			const marker = new AdvancedMarkerElement({
				content: currentLocationImg,
				map: this._map,
				position: currentLocation,
				title: 'Current Location'
			})

			return marker
		} catch (error) {
			MessageBox.error(`Failed to create current location marker: ${error.message}`)
			return error
		}
	}

	_Control.prototype._createMarkers = async function (geocodedAddresses, currentLocation) {
		const markers = []
		const {
			AdvancedMarkerElement,
			PinElement
		} = await google.maps.importLibrary('marker')
		const {
			InfoWindow
		} = await google.maps.importLibrary('maps')

		const infoWindow = new InfoWindow()

		const createMarker = (geoAddress) => {
			const {
				orderId,
				orderType,
				latitude,
				longitude,
				address
			} = geoAddress
			let glyphBackground = '#558b2f'

			if (orderType === 'DC01') {
				glyphBackground = '#7b1fa2'
			} else if (orderType === 'RC01') {
				glyphBackground = '#ff9800'
			}

			const icon = document.createElement('div')
			icon.innerHTML = `<i>${orderType}</i>`

			const oPin = new PinElement({
				glyph: icon,
				glyphColor: '#ffffff',
				background: glyphBackground,
				borderColor: glyphBackground,
				scale: 1.5
			})

			const marker = new AdvancedMarkerElement({
				content: oPin.element,
				map: this._map,
				position: {
					lat: latitude,
					lng: longitude
				},
				title: orderId
			})

			const infoWindowContent = `
							<div class="infowindow">
									<a id="orderIdAnchor" href="javascript:void(0);">${orderType} / ${orderId}</a>
									<p class="description">${address}</p>
									<a id="orderDetailsAnchor" href="javascript:void(0);">View details</a>
							</div>`
			marker.addListener('click', () => {
				infoWindow.close()
				infoWindow.setContent(infoWindowContent)
				infoWindow.open(this._map, marker)
				// eslint-disable-next-line fiori-custom/sap-timeout-usage
				setTimeout(() => {
					$('#orderDetailsAnchor').on('click', () => {
						const oRouter = sap.ui.getCore().getComponent(sap.ui.core.Component.getOwnerIdFor(sap.ui.getCore().byId('__xmlview0'))).getRouter()
						oRouter.navTo('detail', {
							layout: 'TwoColumnsMidExpanded',
							orderId: orderId,
							orderType: orderType
						})
					})
					$('#orderIdAnchor').on('click', () => {
						const oRouter = sap.ui.getCore().getComponent(sap.ui.core.Component.getOwnerIdFor(sap.ui.getCore().byId('__xmlview0'))).getRouter()
						oRouter.navTo('map', {
							layout: 'TwoColumnsMidExpanded',
							orderId: orderId,
							orderType: orderType
						})
					})
				}, 1000)
			})
			markers.push(marker)
		}

		const bounds = new google.maps.LatLngBounds()
		bounds.extend(new google.maps.LatLng(currentLocation.lat, currentLocation.lng))
		geocodedAddresses.forEach((geoAddress) => {
			createMarker(geoAddress)
			bounds.extend(new google.maps.LatLng(geoAddress.latitude, geoAddress.longitude))
		})

		this._map.fitBounds(bounds)
		return markers
	}

	_Control.prototype._getGeoCodeAddresses = async function (addresses) {
		const {
			Geocoder
		} = await google.maps.importLibrary('geocoding')
		const geocoder = new Geocoder()

		const geocodeAddress = (address) => {
			return new Promise((resolve, reject) => {
				geocoder.geocode({
					address: address.sFullAddress
				}, (results, status) => {
					if (status === 'OK') {
						resolve({
							orderId: address.sOrderID,
							orderType: address.sOrderType,
							address: address.sFullAddress,
							latitude: results[0].geometry.location.lat(),
							longitude: results[0].geometry.location.lng()
						})
					} else {
						reject(new Error(`Geocoding failed for address: ${address.sFullAddress}`))
					}
				})
			})
		}

		const geocodedAddresses = await Promise.all(addresses.map(geocodeAddress))
		return geocodedAddresses
	}

	_Control.prototype._showDirection = async function (currentLocation, selectedAddress) {
		try {
			const directionsService = new google.maps.DirectionsService()
			const directionsRenderer = new google.maps.DirectionsRenderer({
				suppressMarkers: true,
				preserveViewport: true
			})

			const response = await directionsService.route({
				origin: currentLocation,
				destination: {
					lat: selectedAddress.latitude,
					lng: selectedAddress.longitude
				},
				travelMode: google.maps.TravelMode.DRIVING
			})

			if (response.status === 'OK') {
				const route = response.routes[0]
				const distance = route.legs[0].distance.text
				const duration = route.legs[0].duration.text

				const content = `<div style="display: flex; align-items: center;">
													<img aria-label="Driving" data-tooltip="Driving" src="/sap/bc/ui5_ui5/sap/zzmobility/img/directions_car.png" width="36px" />
													<div style="font-weight: bold;font-size: large; margin-left: 5px;">${duration}</div>
												</div>
												<div><span style="font-weight: normal;padding-left: 3px;font-size: small;">${distance}</span></div>`

				const infoWindowControl = document.createElement('div')
				infoWindowControl.style.padding = '10px'
				infoWindowControl.style.backgroundColor = 'white'
				infoWindowControl.style.borderRadius = '5px'
				infoWindowControl.innerHTML = content
				this._map.controls[google.maps.ControlPosition.INLINE_END_BLOCK_CENTER].push(infoWindowControl)

				directionsRenderer.setDirections(response)
				directionsRenderer.setMap(this._map)
			}
		} catch (error) {
			MessageToast.show(`Error while fetching directions: ${error.message}`)
		}
	}

	_Control.prototype._createUniqueCoordinates = function (data) {
		const addressMap = new Map()

		return data.map((order) => {
			const key = order.address
			if (addressMap.has(key)) {
				const offset = Math.random() * 0.0001
				return {
					...order,
					latitude: order.latitude,
					longitude: order.longitude + offset
				}
			} else {
				addressMap.set(key, true)
				return order
			}
		})
	}

	return _Control
})
