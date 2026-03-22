sap.ui.define([
	'sap/ui/core/mvc/Controller',
	'sap/ui/core/UIComponent'
], function (Controller, UIComponent) {

	const className = 'bwwb.fiori.zzmobility.controller.BaseController'

	const BaseController = Controller.extend(className, {
		constructor: function () {}
	})

	BaseController.prototype.getRouter = function () {
		return UIComponent.getRouterFor(this)
	}

	BaseController.prototype.getText = function (...args) {
		return this.getOwnerComponent().getModel('i18n').getResourceBundle().getText(...args)
	}

	return BaseController
})
