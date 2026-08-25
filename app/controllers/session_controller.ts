import type { HttpContext } from '@adonisjs/core/http'
import sessionReportService, { formatDay } from '#services/session_report_service'

export default class SessionController {
  /**
   * Informe de una noche de juego. Sin fecha en la URL, la ultima jugada.
   *
   * Ver session_report_service para que cuenta como una jornada: no es el dia
   * natural, porque se juega cruzando la medianoche.
   */
  async show({ params, inertia }: HttpContext) {
    const report = await sessionReportService.forDay(params.day)
    const days = await sessionReportService.days()

    return inertia.render('Session', {
      report,
      // Para el selector: cada jornada con su fecha en bonito.
      days: days.map((day) => ({ day, label: formatDay(day) })),
    })
  }
}
