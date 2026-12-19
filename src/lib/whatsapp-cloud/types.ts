export type WhatsAppAccountStatus = "disabled" | "enabled";

export type ClubWhatsAppAccount = {
  id: number;
  club_id: number;
  phone_number_id: string;
  waba_id: string | null;
  display_phone_number: string | null;
  access_token_ref: string | null;
  status: WhatsAppAccountStatus;
  is_test_mode: boolean;
};

export type WhatsAppEventDirection = "inbound" | "outbound" | "status";

export type WhatsAppProcessingStatus =
  | "accepted"
  | "skipped"
  | "processed"
  | "failed"
  | "duplicate";

export type ParsedInboundMessage = {
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  waMessageId: string;
  fromWaId: string;
  type: string;
  textBody: string | null;
  timestamp: string | null;
  contactName: string | null;
  /** id de la opción elegida (botón, lista o quick reply de plantilla). */
  replyId?: string | null;
  nfmReply?: {
    name: string | null;
    body: string | null;
    responseJson: string | null;
  } | null;
};

export type ParsedStatusPricing = {
  billable: boolean | null;
  pricingModel: string | null;
  category: string | null;
  type: string | null;
};

export type ParsedStatusUpdate = {
  phoneNumberId: string;
  waMessageId: string;
  status: string;
  recipientId: string | null;
  timestamp: string | null;
  pricing?: ParsedStatusPricing | null;
};

export type SendTextResult =
  | { ok: true; waMessageId: string | null; httpStatus: number }
  | { ok: false; error: string; httpStatus: number; code?: string };
