sap.ui.define([
	'bwwb/fiori/zzmobility/controller/BaseController',
	'sap/m/MessageToast',
	'sap/ui/model/json/JSONModel'
], function (BaseController, MessageToast, JSONModel) {

	const className = 'bwwb.fiori.zzmobility.controller.Map'

	const _Controller = BaseController.extend(className, {
		constructor: function () {}
	})

	_Controller.prototype.onInit = function () {}

	return _Controller
})
