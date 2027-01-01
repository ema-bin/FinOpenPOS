import { createClient } from "@/lib/supabase/server";
import { OrdersRepository } from "@/repositories/orders.repository";
import { PlayersRepository } from "@/repositories/players.repository";
import { ProductsRepository } from "@/repositories/products.repository";
import { CourtsRepository } from "@/repositories/courts.repository";
import { CourtSlotsRepository } from "@/repositories/court-slots.repository";
import { CourtSlotDayNotesRepository } from "@/repositories/court-slot-day-notes.repository";
import { CourtPricingRepository } from "@/repositories/court-pricing.repository";
import { SuppliersRepository } from "@/repositories/suppliers.repository";
import { PaymentMethodsRepository } from "@/repositories/payment-methods.repository";
import { ProductCategoriesRepository } from "@/repositories/product-categories.repository";
import { OrderItemsRepository } from "@/repositories/order-items.repository";
import {
  PurchasesRepository,
  PurchaseItemsRepository,
} from "@/repositories/purchases.repository";
import {
  TournamentsRepository,
  TournamentGroupSlotsRepository,
  TournamentTeamsRepository,
  TournamentGroupsRepository,
  TournamentMatchesRepository,
  TournamentPlayoffsRepository,
} from "@/repositories/tournaments.repository";
import { TournamentPaymentsRepository } from "@/repositories/tournament-payments.repository";
import { CategoriesRepository } from "@/repositories/categories.repository";
import { PlayerTournamentPointsRepository } from "@/repositories/player-tournament-points.repository";
import { TournamentRegistrationNotifiedRepository } from "@/repositories/tournament-registration-notified.repository";
import { WhatsAppMessageTemplatesRepository } from "@/repositories/whatsapp-message-templates.repository";
import { ClassesRepository } from "@/repositories/classes.repository";
import { SlotCreditsRepository } from "@/repositories/slot-credits.repository";
import { CourtReservationsRepository } from "@/repositories/court-reservations.repository";

/** Un JWT inválido o una sesión ausente es 401, no un 500 con el mensaje de Auth. */
function asSessionError(error: unknown): unknown {
  if (!error || typeof error !== "object") return error;
  const status = "status" in error ? Number((error as { status?: unknown }).status) : NaN;
  const message = error instanceof Error ? error.message : "";
  if (
    status === 401 ||
    status === 403 ||
    /jwt|auth session missing|refresh token|invalid claim|not authenticated/i.test(message)
  ) {
    return new Error("Unauthorized");
  }
  return error;
}

/**
 * Factory function to create repositories with authenticated user context
 * This ensures all repositories have the correct user_uid for queries
 */
export async function createRepositories() {
  const supabase = createClient();
  
  // Intentar obtener el usuario con retry en caso de timeout
  let user;
  let retries = 2;
  let lastError: Error | null = null;
  
  while (retries >= 0) {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      user = data.user;
      break;
    } catch (err: any) {
      lastError = err;
      // Si es un error de timeout o conexión, reintentar
      if (
        (err.message?.includes('timeout') || 
         err.message?.includes('fetch failed') ||
         err.cause?.code === 'UND_ERR_CONNECT_TIMEOUT') &&
        retries > 0
      ) {
        retries--;
        // Esperar un poco antes de reintentar
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      // Si no es un error de timeout o se acabaron los reintentos, lanzar el error
      throw asSessionError(err);
    }
  }

  if (!user) {
    // Si después de los reintentos no hay usuario, verificar si fue un error de conexión
    if (lastError && (
      lastError.message?.includes('timeout') || 
      lastError.message?.includes('fetch failed') ||
      (lastError as any).cause?.code === 'UND_ERR_CONNECT_TIMEOUT'
    )) {
      throw new Error("Error de conexión con el servidor. Por favor, intentá nuevamente.");
    }
    throw new Error("Unauthorized");
  }

  return {
    orders: new OrdersRepository(supabase, user.id),
    orderItems: new OrderItemsRepository(supabase, user.id),
    players: new PlayersRepository(supabase, user.id),
    products: new ProductsRepository(supabase, user.id),
    productCategories: new ProductCategoriesRepository(supabase, user.id),
    courts: new CourtsRepository(supabase, user.id),
    courtSlots: new CourtSlotsRepository(supabase, user.id),
    courtSlotDayNotes: new CourtSlotDayNotesRepository(supabase, user.id),
    courtPricing: new CourtPricingRepository(),
    suppliers: new SuppliersRepository(supabase, user.id),
    paymentMethods: new PaymentMethodsRepository(supabase, user.id),
    purchases: new PurchasesRepository(supabase, user.id),
    purchaseItems: new PurchaseItemsRepository(supabase, user.id),
    tournaments: new TournamentsRepository(supabase, user.id),
    tournamentGroupSlots: new TournamentGroupSlotsRepository(supabase, user.id),
    tournamentTeams: new TournamentTeamsRepository(supabase, user.id),
    tournamentGroups: new TournamentGroupsRepository(supabase, user.id),
    tournamentMatches: new TournamentMatchesRepository(supabase, user.id),
    tournamentPlayoffs: new TournamentPlayoffsRepository(supabase, user.id),
    tournamentPayments: new TournamentPaymentsRepository(supabase, user.id),
    categories: new CategoriesRepository(supabase),
    playerTournamentPoints: new PlayerTournamentPointsRepository(supabase, user.id),
    tournamentRegistrationNotified: new TournamentRegistrationNotifiedRepository(
      supabase,
      user.id
    ),
    whatsappMessageTemplates: new WhatsAppMessageTemplatesRepository(supabase, user.id),
    classes: new ClassesRepository(supabase, user.id),
    slotCredits: new SlotCreditsRepository(supabase, user.id),
    courtReservations: new CourtReservationsRepository(supabase, user.id),
  };
}

