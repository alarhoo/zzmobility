sap.ui.define([
	'bwwb/fiori/zzmobility/lib/Utils',
	'sap/m/MessageToast',
	'bwwb/fiori/zzmobility/model/formatter'
], function (Utils, MessageToast, formatter) {

	const WORKORDER_STATE = {}

	return {
		start: function (sOrderID, sWorkActual) {
			// initialize a new work order state object with start time as current date
			if (!WORKORDER_STATE[sOrderID]) {
				const { days, hours, minutes, seconds, milliseconds } = this._getTotalTime(sWorkActual == '' ? 0 : parseInt(sWorkActual, 10))
				WORKORDER_STATE[sOrderID] = {
					startDate: Utils.getCurrentDate(),
					holdDate: null,
					onsiteDate: null,
					saveDate: null,
					completeDate: null,
					actualWork: { days, hours, minutes, seconds, milliseconds }
				}
				return WORKORDER_STATE[sOrderID]
			} else {
				return WORKORDER_STATE[sOrderID]
			}
		},

		hold: function (oWorkOrder) {
			// calculate the time difference in milliseconds
			try {
				oWorkOrder.holdDate = Utils.getCurrentDate()
				const { startDate, holdDate, onsiteDate, actualWork } = oWorkOrder
				let workDoneSinceStartOrOnSite = null
				if (onsiteDate === null) {
					// pressed hold for the first time, work is calculated from start date
					workDoneSinceStartOrOnSite = this._getTimeDifferenceInMilliseconds(startDate, holdDate)
				} else {
					// after the first time, work is calculated from onsite date
					workDoneSinceStartOrOnSite = this._getTimeDifferenceInMilliseconds(onsiteDate, holdDate)
				}

				const totalActualWork = actualWork.milliseconds + workDoneSinceStartOrOnSite
				oWorkOrder.actualWork = this._getTotalTime(totalActualWork)
				return oWorkOrder
			} catch (error) {
				MessageToast.show(error.message)
				throw Error(error)
			}
		},

		onsite: function (oWorkOrder) {
			try {
				// work resumed
				oWorkOrder.onsiteDate = Utils.getCurrentDate()
				return oWorkOrder
			} catch (error) {
				MessageToast.show(error.message)
				throw Error(error)
			}
		},

		save: function (oWorkOrder, oPayload) {
			try {
				oWorkOrder.saveDate = Utils.getCurrentDate()
				const { startDate, onsiteDate, saveDate, actualWork } = oWorkOrder
				let workDoneSinceLastEdit = null
				if (onsiteDate === null) {
					// save immediately after work started
					workDoneSinceLastEdit = this._getTimeDifferenceInMilliseconds(startDate, saveDate)
				} else {
					// save after work was on hold, work is calculated from onsite date
					workDoneSinceLastEdit = this._getTimeDifferenceInMilliseconds(onsiteDate, saveDate)
				}
				const totalActualWork = actualWork.milliseconds + workDoneSinceLastEdit
				oWorkOrder.actualWork = this._getTotalTime(totalActualWork)

				// convert milliseconds into number of hours
				let workActual = this._millisecondsToHours(actualWork.milliseconds)
				if (workActual === '0.00') {
					workActual = '0.01'
				}

				oPayload.ExStrtDate = formatter.getFormattedDate(startDate)
				oPayload.ExEndDate = formatter.getFormattedDate(saveDate)
				oPayload.Zznreaddat = formatter.getFormattedDate(saveDate)
				oPayload.Zzoreaddat = formatter.getFormattedDate(saveDate)
				oPayload.WorkActual = workActual
				oPayload.FinalConfirmation = ''

				return {
					oWorkOrder,
					oPayload
				}
			} catch (error) {
				MessageToast.show(error.message)
				return error
			}
		},

		complete: function (oWorkOrder, oPayload) {
			try {
				oWorkOrder.completeDate = Utils.getCurrentDate()
				const { startDate, completeDate, onsiteDate, actualWork } = oWorkOrder
				let workDoneSinceLastEdit = null
				if (onsiteDate === null) {
					// complete immediately after work started
					workDoneSinceLastEdit = this._getTimeDifferenceInMilliseconds(startDate, completeDate)
				} else {
					// save after work was on hold, work is calculated from onsite date
					workDoneSinceLastEdit = this._getTimeDifferenceInMilliseconds(onsiteDate, completeDate)
				}
				const totalActualWork = actualWork.milliseconds + workDoneSinceLastEdit
				oWorkOrder.actualWork = this._getTotalTime(totalActualWork)

				// convert milliseconds into number of hours
				let workActual = this._millisecondsToHours(actualWork.milliseconds)
				if (workActual === '0.00') {
					workActual = '0.01'
				}

				oPayload.ExStrtDate = formatter.getFormattedDate(startDate)
				oPayload.ExEndDate = formatter.getFormattedDate(completeDate)
				oPayload.Zznreaddat = formatter.getFormattedDate(completeDate)
				oPayload.Zzoreaddat = formatter.getFormattedDate(completeDate)
				oPayload.Zzoreadtime = formatter.getFormattedTime(completeDate)
				oPayload.WorkActual = workActual
				oPayload.FinalConfirmation = 'X'

				return {
					oWorkOrder,
					oPayload
				}
			} catch (error) {
				MessageToast.show(error.message)
				return error
			}
		},

		syncToSAP: async function (oPayload) {
			const oModel = sap.ui.getCore().getModel('main')
			const oData = await this._createEntity(oModel, '/WoOperationSet', oPayload)
			return oData
		},

		_getTimeDifferenceInMilliseconds: function (startDate, endDate) {
			// Calculate the difference in milliseconds
			return endDate - startDate
		},

		_getTotalTime: function (milliseconds) {
			// Convert milliseconds to seconds, minutes, hours, and days
			const seconds = Math.floor(milliseconds / 1000)
			const minutes = Math.floor(seconds / 60)
			const hours = Math.floor(minutes / 60)
			const days = Math.floor(hours / 24)

			// Calculate the remaining seconds, minutes, and hours
			const remainingSeconds = seconds % 60
			const remainingMinutes = minutes % 60
			const remainingHours = hours % 24

			return {
				days,
				hours: remainingHours,
				minutes: remainingMinutes,
				seconds: remainingSeconds,
				milliseconds
			}
		},

		_millisecondsToHours: function (milliseconds) {
			// Calculate the number of hours by dividing milliseconds by 3600000 (1 hour = 3600 seconds * 1000 milliseconds/second)
			const hours = milliseconds / 3600000
			const roundedHours = hours.toFixed(2)
			// Return the calculated hours
			return roundedHours
		},

		_createEntity: function (oModel, sPath, oPayload) {
			return new Promise(function (resolve, reject) {
				oModel.create(sPath, oPayload, {
					success:  (oData) =>  resolve({
						data: oData,
						success: true
					}),
					error: (oError) => reject({
						data: oError,
						success: false
					})
				})
			})
		}
	}
})
