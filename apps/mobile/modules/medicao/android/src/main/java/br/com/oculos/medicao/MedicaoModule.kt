package br.com.oculos.medicao

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MedicaoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Medicao")

    Events("onChange")

    AsyncFunction("setValueAsync") { value: String ->
      sendEvent("onChange", mapOf(
        "value" to value
      ))
    }

    View(MedicaoView::class) {
      // Defines an event that the view can send to JavaScript.
      Events("onTap")
    }
  }
}
