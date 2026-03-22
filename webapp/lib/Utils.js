sap.ui.define([
	'sap/m/MessageBox',
	'sap/m/MessageToast',
	'bwwb/fiori/zzmobility/lib/Logger'
], function (MessageBox, MessageToast, Logger) {

	const CANCELED_STATUS = ['CANA', 'CANO', 'CANP']
	const LOCKED_CODE = ['IWO_BAPI/124', 'IW/014', 'CO/726', 'CO/469']
	// const NO_WORK_STATUS = ['NWKD', 'WDNA']
	// 'CANA'='Order Canceled due to Payment Arrangement'
	// 'CANO'='Order Canceled due to Other reason'
	// 'CANP'='Order Canceled due to Payment'
	// 'NWKD'='No-Work, '
	// 'WDNA'='Work-Done, No-Action'

	return {

		// parses an XML string representing an error and extracts the error code, message, and inner error details
		parseErrorXmlToJson: function (xmlString) {
			const parser = new DOMParser()
			const doc = parser.parseFromString(xmlString, 'text/xml')

			// Handle potential parsing errors:
			if (!doc || doc.documentElement.nodeName !== 'error') {
				throw new Error('Invalid XML format: Expected root element \'error\'')
			}

			const errorObject = {}

			// Extract error code and message from the top-level 'error' element
			errorObject.code = doc.documentElement.querySelector('code').textContent
			errorObject.codeStatus = LOCKED_CODE.includes(errorObject.code) ? 'Locked' : ''
			errorObject.message = doc.documentElement.querySelector('message').textContent || ''

			// Extract inner error details
			const innerError = doc.documentElement.querySelector('innererror')
			if (innerError) {
				errorObject.innerError = {}
				errorObject.innerError.application = {}

				// Extract application details
				errorObject.innerError.application.componentId = this._getChildTextContent(innerError, 'component_id')
				errorObject.innerError.application.serviceNamespace = this._getChildTextContent(innerError, 'service_namespace')
				errorObject.innerError.application.serviceId = this._getChildTextContent(innerError, 'service_id')
				errorObject.innerError.application.serviceVersion = this._getChildTextContent(innerError, 'service_version')

				// Extract other inner error details
				errorObject.innerError.transactionid = this._getChildTextContent(innerError, 'transactionid')
				errorObject.innerError.timestamp = this._getChildTextContent(innerError, 'timestamp')

				// Extract error resolution details (if present)
				const errorResolution = innerError.querySelector('Error_Resolution')
				if (errorResolution) {
					errorObject.innerError.errorResolution = {}
					errorObject.innerError.errorResolution.sapTransaction = this._getChildTextContent(errorResolution, 'SAP_Transaction')
					errorObject.innerError.errorResolution.sapNote = this._getChildTextContent(errorResolution, 'SAP_Note')
				}

				// Extract error details from inner error details
				const errorDetails = innerError.querySelector('errordetails')
				if (errorDetails) {
					errorObject.innerError.errorDetails = []
					const errorDetailElements = errorDetails.querySelectorAll('errordetail')
					for (const errorDetailElement of errorDetailElements) {
						errorObject.innerError.errorDetails.push({
							code: this._getChildTextContent(errorDetailElement, 'code'),
							message: this._getChildTextContent(errorDetailElement, 'message'),
							propertyref: this._getChildTextContent(errorDetailElement, 'propertyref'),
							severity: this._getChildTextContent(errorDetailElement, 'severity'),
							target: this._getChildTextContent(errorDetailElement, 'target')
						})
					}
				}
			}

			return errorObject
		},

		_getChildTextContent: function (element, childName) {
			return element.querySelector(childName)?.textContent || ''
		},

		odataRead: function (model, path, options = {}) {
			return new Promise((resolve, reject) => {
				model.read(path, {
					...options,
					success: (data) => {
						resolve(data)
					},
					error: (err) => {
						reject(err)
					}
				})
			})
		},

		/**
		 * Merges two arrays of order data based on 'Orderid'. If an order from deltaData
		 * matches an order in originalData, the properties from deltaData will overwrite
		 * those in originalData. New orders from deltaData that do not exist in originalData
		 * are added to the result. The function returns the merged array of order data.
		 *
		 */

		mergeData: function (originalData, deltaData, ignoreProperties = []) {
			// Convert original data array into a map using Orderid as the key
			const dataMap = new Map(originalData.map(item => [item.Orderid, item]))

			// Loop through the delta data
			deltaData.forEach(deltaItem => {
				const orderId = deltaItem.Orderid
				if (dataMap.has(orderId)) {
					// Update existing data
					const existingItem = dataMap.get(orderId)
					for (const key in deltaItem) {
						if (Object.prototype.hasOwnProperty.call(deltaItem, key) && !ignoreProperties.includes(key)) {
							existingItem[key] = deltaItem[key]
						}
					}
				} else {
					// Add new data
					dataMap.set(orderId, deltaItem)
				}
			})

			// Convert the map back to an array
			const mergedData = Array.from(dataMap.values())
			return mergedData
		},

		mergeObject: function (originalObject, deltaObject, ignoreProperties = []) {
			// Create a new object to avoid modifying the original directly
			const mergedObject = { ...originalObject }

			// Loop through the properties of the delta object
			for (const key in deltaObject) {
				if (Object.prototype.hasOwnProperty.call(deltaObject, key) && !ignoreProperties.includes(key)) {
					mergedObject[key] = deltaObject[key]
				}
			}

			return mergedObject
		},

		checkOrderHasCancelStatus: function (sStatus) {
			// if the current order has any of the cancel status, return true
			// if the order has cancel status, form will not be editable
			const aUserStatus = sStatus?.trim()?.split(' ') || []
			return aUserStatus.some(status => CANCELED_STATUS.includes(status))
		},

		// checkOrderHasNoWorkStatus: function (sStatus) {
		// 	// if the current order has any of no-work status, return true
		// 	// if the order has no-work status, form will not be validated
		// 	const aUserStatus = sStatus.split(' ')
		// 	return aUserStatus.some(status => NO_WORK_STATUS.includes(status))
		// },

		getUserInfo: async function () {
			try {
				const response = await fetch('/sap/bc/ui2/start_up')
				if (!response.ok) {
					throw new Error('Network response was not ok')
				}
				const data = await response.json()

				const { firstName, lastName, fullName, id, email } = data

				return { firstName, lastName, fullName, id, email }
			} catch (error) {
				Logger.error('Error fetching user info')
				Logger.error(error)
				MessageToast.show(error.message)
				throw error
			}
		},

		reportIssue: function (sErrorDetail = {}) {
			MessageBox.confirm(this.getResourceBundle().getText('REPORT_ISSUE_CONFIRM'), {
				actions: [MessageBox.Action.YES, MessageBox.Action.NO],
				onClose: (oAction) => {
					if (oAction === MessageBox.Action.YES) {
						this._screenshotAndEmail(sErrorDetail)
						// Logger.downloadLogs()
					}
				},
				styleClass: 'width-50'
			})
		},

		_screenshotAndEmail: async function (sErrorDetail = '\n\n') {
			try {
				sap.ui.core.BusyIndicator.show()

				const imageData = await this._takeScreenshot()

				const blob = this._dataURLToBlob(imageData)

				// eslint-disable-next-line fiori-custom/sap-no-navigator
				navigator.clipboard.write([
					new ClipboardItem({
						'image/png': new Blob([blob], { type: 'image/png' })
					})
				])

				// 4. Open the email client with the attachment
				const configModel = this.getModel('config')
				const recipients = configModel.getProperty('/Email/SendFeedback/TO')
				const cc = configModel.getProperty('/Email/SendFeedback/CC')
				const bcc = configModel.getProperty('/Email/SendFeedback/BCC')
				const subject = this.getResourceBundle().getText('Email.IssueReport.Subject')
				const body = sErrorDetail + '\n\n' + this.getResourceBundle().getText('Email.IssueReport.Body') + '\n\n'

				sap.m.URLHelper.triggerEmail(recipients, subject, body, cc, bcc)
			} catch (error) {
				MessageToast.show('Error while reporting issue: ' + error)
			} finally {
				sap.ui.core.BusyIndicator.hide()
			}
		},

		_emailFeedback: function () {
			return new Promise((resolve, reject) => {
				try {
					const configModel = this.getModel('config')
					const recipients = configModel.getProperty('/Email/SendFeedback/TO')
					const cc = configModel.getProperty('/Email/SendFeedback/CC')
					const bcc = configModel.getProperty('/Email/SendFeedback/BCC')
					const subject = this.getResourceBundle().getText('Email.IssueReport.Subject')
					const body = this.getResourceBundle().getText('Email.IssueReport.Body')

					// Open email client
					sap.m.URLHelper.triggerEmail(recipients, subject, body, cc, bcc)

					// Resolve promise after triggering email
					resolve('Email client opened successfully')
				} catch (error) {
					reject('Failed to open email client: ' + error.message)
				}
			})
		},

		compressImage: function (imageFile, quality) {
			return new Promise((resolve, reject) => {
				const reader = new FileReader()

				reader.onload = (event) => {
					const img = new Image()
					img.onload = () => {
						// eslint-disable-next-line fiori-custom/sap-no-element-creation
						const canvas = document.createElement('canvas')

						const ctx = canvas.getContext('2d')
						canvas.width = img.width
						canvas.height = img.height
						ctx.drawImage(img, 0, 0)

						const dataURL = canvas.toDataURL('image/jpeg', quality / 100)
						// const blob = this.dataURLToBlob(dataURL)

						resolve(dataURL)
					}
					img.src = event.target.result
				}

				reader.onerror = (error) => {
					reject(error)
				}

				reader.readAsDataURL(imageFile)
			})
		},

		_takeScreenshot: async function () {
			try {
				const node = $('#container').get(0)
				const dataUrl = await domtoimage.toPng(node)
				return dataUrl
			} catch (error) {
				Logger.error(error)
				MessageToast.show(error.message)
				return error
			}
		},

		_dataURLToBlob: function (dataURL) {
			const binaryString = window.atob(dataURL.split(',')[1])

			const mimeString = dataURL.split(',')[0].split(':')[1].split(';')[0]
			const arr = new Uint8Array(binaryString.length)
			for (let i = 0; i < arr.length; i++) {
				arr[i] = binaryString.charCodeAt(i)
			}
			return new Blob([arr], { type: mimeString })
		},

		// get current date and time in CST timezone
		getCurrentDate: function () {
			const now = new Date()
			// Calculate CST time offset (GMT-6)
			const cstOffset = -6 * 60 // in minutes
			const cstDate = new Date(now.getTime() + (now.getTimezoneOffset() + cstOffset) * 60000)
			return cstDate
		},

		getResourceBundle: function () {
			return sap.ui.getCore().getComponent(sap.ui.core.Component.getOwnerIdFor(sap.ui.getCore().byId('__xmlview0'))).getModel('i18n').getResourceBundle()
		},

		getModel: function (modelName) {
			return sap.ui.getCore().getComponent(sap.ui.core.Component.getOwnerIdFor(sap.ui.getCore().byId('__xmlview0'))).getModel(modelName)
		},

		sendFeedback: function () {
			const configModel = this.getModel('config')
			const recipients = configModel.getProperty('/Email/SendFeedback/TO')
			const cc = configModel.getProperty('/Email/SendFeedback/CC')
			const bcc = configModel.getProperty('/Email/SendFeedback/BCC')
			const subject = 'Mobility Application Feedback'
			const body = ''

			sap.m.URLHelper.triggerEmail(recipients, subject, body, cc, bcc, true)
		},

		// Perform logout action
		logout: function () {
			try {
				const oDialog = new sap.m.Dialog({
					type: 'Message',
					state: 'Error',
					title: this.getResourceBundle().getText('Confirm'),
					icon: 'sap-icon://sys-help',
					content: new sap.m.Text({
						text: this.getResourceBundle().getText('LogoutConfirm')
					}),
					beginButton: new sap.m.Button({
						text: this.getResourceBundle().getText('OK'),
						press: function () {
							sap.m.URLHelper.redirect('/sap/public/bc/icf/logoff')
						}
					}),
					endButton: new sap.m.Button({
						text: this.getResourceBundle().getText('Cancel'),
						press: function () {
							oDialog.close()
						}
					})
				})
				oDialog.open()
			} catch (error) {
				MessageToast.show(error.message)
			}
		}
	}
})
