// The booking form's hidden trap field: people never see or fill it; bots that fill
// every field do. Shared by the form and the API so the name can't drift.
export const BOOKING_TRAP_FIELD = "mo_extra_note";

/** The form field that carries the server-signed "form was shown at" token (see formToken.ts). */
export const BOOKING_FORM_FIELD = "mo_form";
