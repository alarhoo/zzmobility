sap.ui.define([
	'sap/m/MessageBox',
	'bwwb/fiori/zzmobility/lib/Utils',
	'bwwb/fiori/zzmobility/lib/Logger'
], function (MessageBox, Utils, Logger) {

	return {
		// returns a data in format that google maps custom control accepts
		populateAddressData: function (WoOperationSet) {
			const addressData = []

			for (const key in WoOperationSet) {
				if (Object.prototype.hasOwnProperty.call(WoOperationSet, key)) {
					const order = WoOperationSet[key]
					const { Orderid, Priority, OrderType, HouseNo, Street, City, PostalCode, State, Country } = order
					const FullAddress = `${HouseNo} ${Street} ${City} ${PostalCode} ${State} ${Country}`
					addressData.push({
						sOrderID: Orderid,
						sFullAddress: FullAddress,
						sPriority: Priority,
						sOrderType: OrderType
					})
				}
			}

			return addressData
		},

		// The entity set - 'WoOperationSet' the ultimate entity used in the UI for binding
		// Hence, keep all the data responsible for the UI in 'WoOperationSet' for simplicity
		sanitize: function (oAllEntitiesData, aMeterReadSummary, isDelta = false) {
			// First, sort the order list by Priority and add sequence numbers for DC01 orders
			oAllEntitiesData['WoOperationSet'] = this._sortAndSequenceWoOperationSet(oAllEntitiesData['WoOperationSet'])

			const { WoOperationSet, MeterReadingSet, Floc_LtextSet: FlocLtextSet, SystCondSet, PrioritySet } = oAllEntitiesData
			const { PmactivityTypeSet, UStatusSet, OrderLTextSet, AdditionalMeterSet } = oAllEntitiesData

			WoOperationSet.forEach((OperationData) => {
				this._addAddressForMap(OperationData)
				this._addOldAndNewMeter(OperationData, MeterReadingSet)
				this._addAdditionalMeters(OperationData, AdditionalMeterSet)
				this._addFunctionalLocationText(OperationData, FlocLtextSet)
				this._addMeterStatusSelect(OperationData, SystCondSet)
				this._addPrioritySelect(OperationData, PrioritySet)
				this._addActivityTypeSelect(OperationData, PmactivityTypeSet)
				this._addStatusMultiComboBox(OperationData, UStatusSet)
				this._addFullAddress(OperationData)
				this._addStatusIcon(OperationData)
				this._addMeterReadSummaryTable(OperationData, aMeterReadSummary)
				this.addCommentTextArea(OperationData, OrderLTextSet)
			})
			return WoOperationSet
		},

		_sortAndSequenceWoOperationSet: function (WoOperationSet) {
			WoOperationSet.sort((a, b) => {
			/*	// Handle empty Priority
				if (!a.Priority) {
					a.Priority = '9'
				}
				if (!b.Priority) {
					b.Priority = '9'
				}

				// Prioritize Disconnection Orders (DC01)
				if (a.OrderType === 'DC01') {
					if (b.OrderType === 'DC01') {
						return a.OrderSortno - b.OrderSortno // Compare OrderSortno for DC01 orders
					} else {
						return -1 // DC01 orders come first
					}
				} else if (b.OrderType === 'DC01') {
					return 1 // DC01 orders come first
				}

				// Prioritize Orders with Defined Priority
				if (a.Priority && !b.Priority) {
					return -1
				} else if (!a.Priority && b.Priority) {
					return 1
				}

				// Compare Priorities if both are defined
				if (a.Priority && b.Priority) {
					return a.Priority.localeCompare(b.Priority)
				}

				// Prioritize Orders with Empty Priority Last
				return a.Priority ? -1 : 1 */

				// Prioritize Disconnection Orders (DC01)
				if (a.OrderType === 'DC01' && b.OrderType === 'DC01'){
					return a.OrderSortno - b.OrderSortno
				}
				//if any of them are DC01 orders
				if (a.OrderType === 'DC01') {return -1}
				if (b.OrderType === 'DC01') {return 1}

				//assume empty priority value as 9 and sort by Priority
				const aPriority = isNaN(Number(a.Priority)) ? 9 : Number(a.Priority)
				const bPriority = isNaN(Number(b.Priority)) ? 9 : Number(b.Priority)
				return aPriority - bPriority

			})

			// Assign SequenceNumber to DC01 orders
			let sequenceNumber = 1
			WoOperationSet.forEach((order) => {
				if (order.OrderType === 'DC01') {
					order.ZMobSequenceNumber = sequenceNumber++
				}
				// Mark order as active
				order.ZMobActive = true
			})

			return WoOperationSet
		},

		// Populate address information as intended to pass GoogleMap custom control
		_addAddressForMap: function (oOperationDetails) {
			const { Orderid, Priority, OrderType, HouseNo, Street, City, PostalCode, State, Country } = oOperationDetails
			const FullAddress = `${HouseNo} ${Street} ${City} ${PostalCode} ${State} ${Country}`
			oOperationDetails.ZMobAddressForMap = [
				{
					sOrderID: Orderid,
					sFullAddress: FullAddress,
					sPriority: Priority,
					sOrderType: OrderType
				}
			]
		},

		// Fetch Old and New Meter existence information for the current order
		_addOldAndNewMeter: function (oOperationDetails, aMeterReadingSet) {
			// add oldmeter and newmeter details to operation data
			// this is required to decide whether to show meter read fields in UI
			const sServiceRequested = oOperationDetails?.Acttype
			const aSelectedMeterRead = aMeterReadingSet?.filter((obj) => obj.Auart === oOperationDetails.OrderType && obj.Ilart === sServiceRequested) || []
			if (aSelectedMeterRead?.length > 0) {
				oOperationDetails.ZMobOldMeter = aSelectedMeterRead[0]?.Omet === 'X'
				oOperationDetails.ZMobNewMeter = aSelectedMeterRead[0]?.Nmet === 'X'
			}
		},

		_addAdditionalMeters: function (oOperationDetails, AdditionalMeterSet) {
			const aSelectedAdditionMeters = AdditionalMeterSet?.filter((obj) => obj.Orderid === oOperationDetails.Orderid)
			oOperationDetails.ZMobAdditionalMeters = aSelectedAdditionMeters || []
		},

		// Set 'Other Location Info' text
		_addFunctionalLocationText: function (oOperationDetails, FlocLtextSet) {
			if (FlocLtextSet?.length > 0) {
				const oSelectedFunctionalLocation = FlocLtextSet.filter((obj) => obj.Orderid === oOperationDetails.Orderid)
				const sFinalText = oSelectedFunctionalLocation.reduce((text, obj) => text + obj.Ltext + '\n', '')
				oOperationDetails.ZMobFunctionalLocationText = sFinalText
			}
		},

		// Set data for 'Meter Status' select control
		_addMeterStatusSelect: function (oOperationDetails, SystCondSet) {
			if (SystCondSet?.length > 0) {
				// create a copy of 'SystCondSet' because it is passed by reference
				// which makes the new object being pushed every time this data is used
				// create the copy to avoid the duplication
				const aSystCondSet = [...SystCondSet]
				// OData response does not have a condition for 'No Status'
				// Hence, push the condition
				aSystCondSet.push({
					Anlzu: '',
					Anlzux: '-'
				})
				oOperationDetails.ZMobMeterStatusSet = aSystCondSet
			}
		},

		// Set data for 'Priority' select control
		_addPrioritySelect: function (oOperationDetails, PrioritySet) {
			// create a copy of 'PrioritySet' because it is passed by reference
			// which makes the new object being pushed every time this code called
			if (PrioritySet?.length > 0) {
				const aPrioritySet = [...PrioritySet]
				// OData response have no condition for 'No Priority'
				// Hence, push the condition manually
				if (aPrioritySet?.length > 0) {
					aPrioritySet.push({
						Auart: oOperationDetails.OrderType,
						Priok: '',
						Priokx: 'No Priority'
					})
					const aSelectedPrioritySet = aPrioritySet.filter((obj) => obj.Auart === oOperationDetails.OrderType)
					oOperationDetails.ZMobPrioritySet = aSelectedPrioritySet
				}
			}
		},

		// Set data for 'Service Requested' select control
		_addActivityTypeSelect: function (oOperationDetails, PmactivityTypeSet) {
			if (PmactivityTypeSet?.length > 0) {
				const aSelectedPmactivityType = PmactivityTypeSet.filter((obj) => obj.Auart === oOperationDetails.OrderType)
				oOperationDetails.ZMobServiceRequestedSet = aSelectedPmactivityType
			}
		},

		// Set data for 'User Status' select control
		_addStatusMultiComboBox: function (oOperationDetails, UStatusSet) {
			if (UStatusSet?.length > 0) {
				const aSelectedUStatus = UStatusSet.filter((obj) => obj.OrderType === oOperationDetails.OrderType)
				oOperationDetails.ZMobUserStatusSet = aSelectedUStatus
			}
		},

		_addFullAddress: function (oOperationDetails) {
			const { HouseNo, Street, City, PostalCode, State, Country } = oOperationDetails
			const FullAddress = `${HouseNo} ${Street} ${City} ${PostalCode} ${State} ${Country}`
			oOperationDetails.ZMobFullAddress = FullAddress
		},

		_addStatusIcon: function (oOperationDetails) {
			// Assign ListIcon to determine order's status (new, read, updated, cancelled)
			const bHasCancelStatus = Utils.checkOrderHasCancelStatus(oOperationDetails.UserStatus)
			oOperationDetails.ZMobListIcon = 'sap-icon://email' // New Order
			if (bHasCancelStatus) {
				oOperationDetails.ZMobListIcon = 'sap-icon://cancel-maintenance' // Cancelled Order
			}
		},

		// Set data for 'Meter Read Summary' table
		_addMeterReadSummaryTable: function (oOperationDetails, aMeterReadSummary) {
			const aSelectedMeterReadSummary = aMeterReadSummary?.filter((obj) => obj?.results[0]?.Orderid === oOperationDetails.Orderid)
			oOperationDetails.ZMobMeterReadSummary = aSelectedMeterReadSummary[0]?.results || []
		},

		// Prepare and set 'Final Comments' text field
		addCommentTextArea: function (oOperationDetails, OrderLTextSet) {
			if (OrderLTextSet?.length > 0) {
				const aSelectedOrderLText = OrderLTextSet.filter((obj) => obj.Orderid === oOperationDetails.Orderid)
				const sFinalComments = aSelectedOrderLText.reduce((text, obj) => text + obj.Text + '\n', '')
				oOperationDetails.ZMobFinalComments = sFinalComments
				oOperationDetails.ZMobAdditionalComments = ''

				const oCommentsCollection = this._getCommentsCollection(aSelectedOrderLText)
				oOperationDetails.ZMobCommentsCollection = oCommentsCollection
			}
		},

		_getCommentsCollection: function (aCommentsData) {
			const result = []
			let currentEntry = {}

			if (aCommentsData.length > 0 && !this._isAuthorLine(aCommentsData[0].Text)) {
				// If the first item is not an author line, create a default entry
				currentEntry = {
					Author: 'SAP',
					AuthorPicUrl: 'sap-icon://customer',
					Type: 'Request',
					Date: '',
					Text: ''
				}
				result.push(currentEntry)
			}

			aCommentsData.forEach((item) => {
				const { Text } = item

				if (this._isAuthorLine(Text)) {
					// Extract author and date
					const authorMatch = Text.match(/^(.+?),\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*,\s*(\d{1,2}:\d{1,2}:\d{1,2})$/)
					const author = authorMatch[1].trim()
					const date = authorMatch[2] + ' ' + authorMatch[3]

					// Create a new entry object
					currentEntry = {
						Author: author,
						AuthorPicUrl: 'sap-icon://customer',
						Type: 'Request',
						Date: date,
						Text: ''
					}
					result.push(currentEntry)
				} else {
					// Append Text to the current entry
					currentEntry.Text += item.Text
				}
			})

			return result
		},

		_isAuthorLine: function (text) {
			return text.match(/^(.+?),\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*,\s*(\d{1,2}:\d{1,2}:\d{1,2})$/) !== null
		},

		// ------------------------ DELTA DATA SANITIZE ------------------------ //

		sanitizeDelta: async function (oAddedWoOperationSet) {
			const aMeterReadSummary = await this.downloadMeterReadSummary(oAddedWoOperationSet)

			const downloadModel = sap.ui.getCore().getModel('download')
			const existingWoOperationSet = downloadModel.getProperty('/WoOperationSet')

			const { MeterReadingSet, Floc_LtextSet: FlocLtextSet, SystCondSet, PrioritySet } = existingWoOperationSet
			const { PmactivityTypeSet, UStatusSet, OrderLTextSet, AdditionalMeterSet } = existingWoOperationSet

			oAddedWoOperationSet.forEach((OperationData) => {
				this._addAddressForMap(OperationData)
				this._addOldAndNewMeter(OperationData, MeterReadingSet)
				this._addAdditionalMeters(OperationData, AdditionalMeterSet)
				this._addFunctionalLocationText(OperationData, FlocLtextSet)
				this._addMeterStatusSelect(OperationData, SystCondSet)
				this._addPrioritySelect(OperationData, PrioritySet)
				this._addActivityTypeSelect(OperationData, PmactivityTypeSet)
				this._addStatusMultiComboBox(OperationData, UStatusSet)
				this._addFullAddress(OperationData)
				// this._addStatusIcon(OperationData)
				this._addMeterReadSummaryTable(OperationData, aMeterReadSummary)
				this.addCommentTextArea(OperationData, OrderLTextSet)
			})

			return oAddedWoOperationSet
		},

		downloadMeterReadSummary: async function (WoOperationSet) {
			const model = sap.ui.getCore().getModel('main')
			const aSummaryPromises = WoOperationSet.map(function (Order) {
				const sPath = `/OrderListSet(Orderid='${Order.Orderid}',OrderType='${Order.OrderType}')/ServiceOrderSet`
				return new Promise(function (resolve, reject) {
					model.read(sPath, {
						success: function (oData) {
							resolve(oData)
						},
						error: function (oError) {
							reject(oError)
						}
					})
				})
			})

			const aSummaries = await Promise.all(aSummaryPromises)
			return aSummaries
		}
	}
})