import { NextResponse } from "next/server";
import { appFetch, ErreurApp } from "@/lib/app-api";
import { fetchBookingOption } from "@/lib/contenu";

/**
 * Réservation — écrite dans l'application KIKDEV, plus dans Google Agenda.
 *
 * Ce que la route garde de l'ancienne version :
 * - le corps attendu par l'assistant (`serviceId`, `start`, `firstName`…) est inchangé ;
 * - la réponse `{ message, dateLabel, eventId }` est inchangée, donc l'écran de confirmation
 *   s'affiche sans retouche ;
 * - le corps de la requête ne fait **jamais** foi pour la durée ou le prix : c'est le back qui les
 *   connaît (`fetchBookingOption` ici, la prestation publiée là-bas).
 *
 * Ce qu'elle ne fait plus : créer l'événement Google, envoyer les deux mails Brevo, ajouter le
 * contact à une liste, fabriquer un jeton d'annulation. Le back s'en charge — et pour un site de
 * test, c'est exactement ce qu'on veut vérifier.
 *
 * Adaptation de forme : `start` arrive en instant (`2026-12-15T09:00:00`) ou en ISO complet ;
 * le back attend une **heure murale** `YYYY-MM-DDTHH:MM` dans le fuseau du cabinet.
 */

const DATE_MURALE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;

function heureMurale(start: string): string | null {
  const trouve = DATE_MURALE.exec(String(start ?? ""));
  return trouve ? `${trouve[1]}T${trouve[2]}` : null;
}

function dateLabel(murale: string): string {
  const midi = new Date(`${murale.slice(0, 10)}T12:00:00Z`);
  const jour = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(midi);
  return `${jour} à ${murale.slice(11, 16).replace(":", " h ")}`;
}

export async function POST(req: Request) {
  try {
    const corps = (await req.json()) as Record<string, unknown>;
    const serviceId = String(corps.serviceId ?? "");
    const debut = heureMurale(String(corps.start ?? ""));

    if (!serviceId || !debut) {
      return NextResponse.json({ message: "Créneau invalide." }, { status: 400 });
    }

    const option = await fetchBookingOption(serviceId);
    if (!option) {
      return NextResponse.json({ message: "Ce service n'est pas réservable." }, { status: 400 });
    }

    const nom = [corps.firstName, corps.lastName]
      .filter((v) => typeof v === "string" && v.trim() !== "")
      .join(" ")
      .trim();

    if (!nom || typeof corps.email !== "string" || !corps.email.includes("@")) {
      return NextResponse.json({ message: "Merci de renseigner votre nom et votre adresse e-mail." }, { status: 400 });
    }

    if (corps.consent !== true) {
      return NextResponse.json(
        { message: "Le consentement est nécessaire pour enregistrer le rendez-vous." },
        { status: 400 },
      );
    }

    const reponse = await appFetch<{ rdv: { id: number; debut: string } }>("/api/v1/reservations", {
      methode: "POST",
      corps: {
        prestationId: Number(option.serviceId),
        debut,
        nom,
        email: String(corps.email),
        telephone: typeof corps.phone === "string" ? corps.phone : "",
        note: typeof corps.message === "string" ? corps.message : null,
      },
    });

    return NextResponse.json({
      message: "Rendez-vous confirmé",
      eventId: reponse.rdv?.id ?? null,
      dateLabel: dateLabel(debut),
    });
  } catch (error) {
    if (error instanceof ErreurApp) {
      // 409 = créneau pris entre-temps : c'est le message le plus utile de tout le parcours.
      return NextResponse.json({ message: error.message }, { status: error.statut });
    }
    console.error("Erreur API réservation :", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
