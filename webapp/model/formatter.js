sap.ui.define([
	'sap/ui/core/format/DateFormat',
	'sap/ui/core/ValueState'
], function (DateFormat, ValueState) {

	return {
		getPriorityText: function (sPriority) {
			let sPriorityText = ''
			switch (sPriority) {
			case '1':
				sPriorityText = 'Emergency'
				break
			case '2':
				sPriorityText = 'High'
				break
			case '3':
				sPriorityText = 'Medium'
				break
			case '4':
				sPriorityText = 'Low'
				break
			case '5':
				sPriorityText = 'Night'
				break
			default:
				sPriorityText = 'No Priority'
				break
			}
			return sPriorityText
		},

		getPriorityIcon: function (sPriority) {
			let sPriorityIcon = ''
			switch (sPriority) {
			case '1':
				sPriorityIcon = 'sap-icon://error'
				break
			case '2':
				sPriorityIcon = 'sap-icon://alert'
				break
			case '3':
				sPriorityIcon = 'sap-icon://alert'
				break
			case '4':
				sPriorityIcon = 'sap-icon://arrow-down'
				break
			case '5':
				sPriorityIcon = 'sap-icon://circle-task-2'
				break
			default:
				sPriorityIcon = 'sap-icon://sys-enter'
				break
			}
			return sPriorityIcon
		},

		getPriorityState: function (sPriority) {
			let sPriorityState = ''
			switch (sPriority) {
			case '1':
				sPriorityState = ValueState.Error
				break
			case '2':
				sPriorityState = ValueState.Warning
				break
			case '3':
				sPriorityState = ValueState.Warning
				break
			case '4':
				sPriorityState = ValueState.Success
				break
			case '5':
				sPriorityState = ValueState.Information
				break
			default:
				sPriorityState = ValueState.Success
				break
			}
			return sPriorityState
		},

		// 2024-06-07T00:00:00
		formatEdmDate: function (edmDate) {
			if (edmDate) {
				const oDateTimeInstance = DateFormat.getDateTimeInstance({ pattern: 'MM/dd/yyyy' })
				const oDate = oDateTimeInstance.parse(edmDate)
				return oDateTimeInstance.format(oDate)
			} else {
				return edmDate
			}
		},

		getFormattedDate: function (datetime) {
			if (datetime) {
				const year = datetime.getFullYear()
				const month = String(datetime.getMonth() + 1).padStart(2, '0') // Pad month with leading zero
				const day = String(datetime.getDate()).padStart(2, '0')
				const hours = String(datetime.getHours()).padStart(2, '0')
				const minutes = String(datetime.getMinutes()).padStart(2, '0')
				const seconds = String(datetime.getSeconds()).padStart(2, '0')
				const edmDateTime = `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`

				return edmDateTime
			} else {
				return datetime
			}
		},

		getFormattedTime: function (time) {
			const hours = String(time.getHours()).padStart(2, '0')
			const minutes = String(time.getMinutes()).padStart(2, '0')
			const seconds = String(time.getSeconds()).padStart(2, '0')
			return `PT${hours}H${minutes}M${seconds}S`
		},

		getDateTime: function (date) {
			if (date) {
				const oDateFormat = DateFormat.getDateTimeInstance({
					pattern: 'dd/MM/yyyy HH:mm:ss',
					style: 'short'
				})

				return oDateFormat.format(date)
			} else {
				return date
			}
		},

		checkMeterReading: function (sPreviousRead, sCurrentRead) {
			if (sCurrentRead === '') {
				return sap.ui.core.ValueState.Error
			} else if (isNaN(sCurrentRead)) {
				return sap.ui.core.ValueState.Error
			} else if (sCurrentRead === '0') {
				return sap.ui.core.ValueState.Error
			} else if (parseInt(sCurrentRead, 10) < parseInt(sPreviousRead, 10)) {
				return sap.ui.core.ValueState.Warning
			} else {
				return sap.ui.core.ValueState.None
			}
		},

		getMeterReadingErrorMessage: function (sPreviousRead, sCurrentRead) {
			if (sCurrentRead === '') {
				return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText('Error.MeterReadRequired')
			} else if (isNaN(sCurrentRead)) {
				return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText('Error.MeterReadNaN')
			} else if (sCurrentRead === '0') {
				return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText('Error.MeterReadInvalid')
			} else if (parseInt(sCurrentRead, 10) < parseInt(sPreviousRead, 10)) {
				return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText('Error.MeterReadPrev', [sPreviousRead])
			} else {
				return ''
			}
		},

		checkMeterReading1: function (sPreviousRead, sCurrentRead, actType) {
			if (sCurrentRead === '') {
				return sap.ui.core.ValueState.Error
			} else if (isNaN(sCurrentRead)) {
				return sap.ui.core.ValueState.Error
			// eslint-disable-next-line max-len
			} else if (sCurrentRead === '0'  && !['210', '211', '212', '213', '220', '221', '224', '236', '237', '240', '242', '243', '245', '247', '249', '250', '251', '252', '253', '256', '258', '261', '263', '264'].includes(actType)) {
				return sap.ui.core.ValueState.Error
			} else if (parseInt(sCurrentRead, 10) < parseInt(sPreviousRead, 10)) {
				return sap.ui.core.ValueState.Warning
			} else {
				return sap.ui.core.ValueState.None
			}
		},

		getMeterReadingErrorMessage1: function (sPreviousRead, sCurrentRead, actType) {
			if (sCurrentRead === '') {
				return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText('Error.MeterReadRequired')
			} else if (isNaN(sCurrentRead)) {
				return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText('Error.MeterReadNaN')
			// eslint-disable-next-line max-len
			} else if (sCurrentRead === '0'  && !['210', '211', '212', '213', '220', '221', '224', '236', '237', '240', '242', '243', '245', '247', '249', '250', '251', '252', '253', '256', '258', '261', '263', '264'].includes(actType)) {
				return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText('Error.MeterReadInvalid')
			} else if (parseInt(sCurrentRead, 10) < parseInt(sPreviousRead, 10)) {
				return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText('Error.MeterReadPrev', [sPreviousRead])
			} else {
				return ''
			}
		},

		getOrderStatus (sStatus) {
			if (sStatus === 'Added') {
				return ValueState.Success
			} else if (sStatus === 'Updated') {
				return ValueState.Warning
			} else if (sStatus === 'Deleted') {
				return ValueState.Error
			} else {
				return ValueState.None
			}
		},

		countDownTimer: function (iSeconds) {
			const iMinutes = Math.floor(iSeconds / 60)
			const iRemainingSeconds = iSeconds % 60

			return `${iMinutes}:${iRemainingSeconds.toString().padStart(2, '0')}`
		}
	}
})
