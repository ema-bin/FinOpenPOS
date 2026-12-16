"use client";

import { WhatsAppIntegration } from "@/components/club/WhatsAppIntegration";

export default function WhatsAppPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">WhatsApp</h1>
        <p className="text-sm text-muted-foreground">
          Envío de mensajes y administración de plantillas del número de WhatsApp del complejo.
        </p>
      </div>
      <WhatsAppIntegration />
    </div>
  );
}
