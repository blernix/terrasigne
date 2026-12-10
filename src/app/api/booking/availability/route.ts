import { NextResponse } from "next/server";
import { appFetch, ErreurApp } from "@/lib/app-api";
import { fetchBookingOption } from "@/lib/contenu";

/**
 * Créneaux disponibles — lus dans l'application KIKDEV, plus dans Google Agenda.
 *
 * Le contrat rendu à l'assistant de réservation ne change pas : mêmes `days`, mêmes `slots`, mêmes
 * libellés. Seule la source change — c'est précisément l'objet de la migration.
 */

const MAX_AHEAD_DAYS = 60;

/** Fin d'un créneau = début + durée de la prestation, en heure murale. */
function finDeCreneau(date: string, heure: string, dureeMin: number): string {
  const [h, m] = heure.split(":").map(Number);
  const total = h * 60 + m + (Number.isFinite(dureeMin) && dureeMin > 0 ? dureeMin : 60);
  const finH = String(Math.floor(total / 60) % 24).padStart(2, "0");
  const finM = String(total % 60).padStart(2, "0");
  return `${date}T${finH}:${finM}:00`;
}

function formatter(timeZone: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone, ...options });
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const serviceId = url.searchParams.get("serviceId");
    const jours = Math.min(Number(url.searchParams.get("days") || MAX_AHEAD_DAYS), MAX_AHEAD_DAYS);

    if (!serviceId) {
      return NextResponse.json({ message: "Paramètre serviceId manquant" }, { status: 400 });
    }

    const option = await fetchBookingOption(serviceId);
    if (!option) {
      return NextResponse.json({ message: "Ce service n'est pas réservable" }, { status: 400 });
    }

    const aujourdhui = new Date().toISOString().slice(0, 10);
    // Le back rend des heures murales **nues** (« 09:00 »), pas des objets : c'est son contrat, et
    // il n'a pas à connaître l'objet `slot` de l'assistant.
    const plage = await appFetch<{
      jours: { date: string; creneaux: string[] }[];
    }>(
      `/api/v1/disponibilites?prestation=${encodeURIComponent(serviceId)}&depuis=${aujourdhui}&jours=${jours}`,
    );

    // Les libellés se construisent depuis la date **murale** (midi UTC : même jour civil partout),
    // jamais depuis un instant converti — sinon « 15 décembre » devient « 14 ».
    const weekdayFmt = formatter("UTC", { weekday: "long" });
    const monthFmt = formatter("UTC", { month: "short" });

    const days = (plage.jours ?? [])
      .filter((jour) => jour.creneaux.length > 0)
      .map((jour) => {
        const midi = new Date(`${jour.date}T12:00:00Z`);
        return {
          date: jour.date,
          weekday: weekdayFmt.format(midi),
          month: monthFmt.format(midi),
          dayNum: jour.date.slice(8, 10),
          slots: jour.creneaux.map((heure) => ({
            start: `${jour.date}T${heure}:00`,
            end: finDeCreneau(jour.date, heure, option.duree),
            timeLabel: heure,
            supplement: 0,
          })),
        };
      });

    return NextResponse.json({
      service: {
        id: option.serviceId,
        titre: option.titre,
        duree: option.duree,
        pause: option.pause,
        prix: option.prix,
      },
      timezone: "America/Guadeloupe",
      timezoneLabel: "Guadeloupe",
      days,
    });
  } catch (error) {
    if (error instanceof ErreurApp) {
      return NextResponse.json({ message: error.message }, { status: error.statut });
    }
    console.error("Erreur API disponibilité :", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
