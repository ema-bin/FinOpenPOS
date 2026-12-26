import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ClubPublicView } from "@/components/public-portal/ClubPublicView";
import { todayInZone } from "@/lib/public-portal/dates";
import type { PublicClubProfile } from "@/lib/public-portal/types";

const club: PublicClubProfile = {
  slug: "pcp",
  name: "Padel Center Puan",
  city: "Puan",
  province: "Buenos Aires",
  courtCount: 2,
  coverUrl: null,
  logoUrl: null,
  shortDescription: null,
  amenities: [],
  description: null,
  address: null,
  mapsUrl: null,
  instagramUrl: null,
  facebookUrl: null,
  websiteUrl: null,
  publicWhatsapp: "5492923447444",
  publicPhone: null,
  openingHours: null,
  availabilityEnabled: true,
  showPrices: false,
  showOccupied: true,
  whatsappRequestsEnabled: true,
  whatsappMessagePrefix: null,
  infoMessage: null,
  showAds: false,
  listed: true,
  timeZone: "America/Argentina/Buenos_Aires",
  primaryColor: null,
  accentColor: null,
  coverPosition: "center",
  gallery: [],
  courts: [
    { id: 1, name: "C1" },
    { id: 2, name: "C2" },
  ],
  ads: [],
};

function renderTurnos(initialVista?: string | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ClubPublicView club={club} section="turnos" initialDate={null} initialCourt={null} initialVista={initialVista ?? null} />
    </QueryClientProvider>
  );
}

describe("ClubPublicView nav stability", () => {
  const today = todayInZone(club.timeZone);
  let fetchMock: ReturnType<typeof vi.fn>;
  let replaceState: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.history.replaceState({}, "", "/pcp/turnos");
    window.localStorage.clear();
    window.sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/player/")) {
        return { ok: true, json: async () => ({ enabled: false }) };
      }
      if (url.includes("availability-summary")) {
        return {
          ok: true,
          json: async () => ({
            days: [{ date: today, availableSlots: 1, status: "AVAILABLE", level: "low" }],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          availability: {
            status: "AVAILABLE",
            slug: "pcp",
            clubName: club.name,
            date: today,
            timeZone: club.timeZone,
            updatedAt: new Date().toISOString(),
            showPrices: false,
            showOccupied: true,
            whatsappRequestsEnabled: true,
            contactPhone: club.publicWhatsapp,
            whatsappMessagePrefix: null,
            infoMessage: null,
            courts: club.courts,
            slots: [
              {
                courtId: 1,
                courtName: "C1",
                startTime: "18:00",
                endTime: "19:30",
                durationMinutes: 90,
                state: "available",
              },
            ],
          },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    replaceState = vi.spyOn(window.history, "replaceState");
  });

  afterEach(() => {
    cleanup();
    replaceState.mockRestore();
    vi.unstubAllGlobals();
  });

  it("aplica la vista grilla guardada sin ciclar la URL", async () => {
    window.localStorage.setItem("pc-player-prefs", JSON.stringify({ viewMode: "grid" }));
    const errors: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((message) => {
      errors.push(String(message));
    });

    renderTurnos();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Grilla" }).className).toContain("bg-white/15");
    });
    await waitFor(() => {
      expect(window.location.search).toContain("vista=grilla");
    });
    await waitFor(() => {
      expect(screen.getByText("1 libre")).toBeInTheDocument();
    });

    const replaceCount = replaceState.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(replaceState.mock.calls.length).toBe(replaceCount);
    expect(replaceCount).toBeLessThan(4);
    expect(errors.join("\n")).not.toMatch(/Maximum update depth exceeded/);
    spy.mockRestore();
  });

  it("respeta vista explícita en la URL aunque la preferencia sea grilla", async () => {
    window.localStorage.setItem("pc-player-prefs", JSON.stringify({ viewMode: "grid" }));
    window.history.replaceState({}, "", `/pcp/turnos?fecha=${today}&vista=disponibles`);
    renderTurnos("disponibles");

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Disponibles" })[0].className).toContain("bg-white/15");
    });
    expect(window.location.search).toContain("vista=disponibles");
    expect(window.location.search).not.toContain("vista=grilla");
  });
});
