import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthUnknownError,
} from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { LOGIN_MESSAGES, loginErrorMessage } from "./login-errors";

describe("loginErrorMessage", () => {
  it("meldet falsche Zugangsdaten, ohne zu verraten, was falsch war", () => {
    const error = new AuthApiError(
      "Invalid login credentials",
      400,
      "invalid_credentials",
    );
    expect(loginErrorMessage(error)).toBe(LOGIN_MESSAGES.invalidCredentials);
  });

  it("behandelt eine ungültige E-Mail-Adresse wie falsche Zugangsdaten", () => {
    const error = new AuthApiError("Invalid email", 400, "validation_failed");
    expect(loginErrorMessage(error)).toBe(LOGIN_MESSAGES.invalidCredentials);
  });

  it("erklärt ein noch nicht bestätigtes Konto", () => {
    const error = new AuthApiError(
      "Email not confirmed",
      400,
      "email_not_confirmed",
    );
    expect(loginErrorMessage(error)).toBe(LOGIN_MESSAGES.notConfirmed);
  });

  it("bittet bei zu vielen Versuchen um Geduld", () => {
    const error = new AuthApiError(
      "Request rate limit reached",
      429,
      "over_request_rate_limit",
    );
    expect(loginErrorMessage(error)).toBe(LOGIN_MESSAGES.tooManyAttempts);
  });

  it("erkennt eine fehlende Verbindung zu Supabase", () => {
    const error = new AuthRetryableFetchError("fetch failed", 0);
    expect(loginErrorMessage(error)).toBe(LOGIN_MESSAGES.unreachable);
  });

  it("erkennt einen Ausfall bei Supabase (5xx)", () => {
    const error = new AuthApiError("Service unavailable", 503, undefined);
    expect(loginErrorMessage(error)).toBe(LOGIN_MESSAGES.unreachable);
  });

  it("erkennt einen Netzwerkfehler, den fetch selbst wirft", () => {
    expect(loginErrorMessage(new TypeError("fetch failed"))).toBe(
      LOGIN_MESSAGES.unreachable,
    );
  });

  it("gibt bei unbekannten Fehlern einen allgemeinen Hinweis", () => {
    expect(loginErrorMessage(new AuthUnknownError("?", null))).toBe(
      LOGIN_MESSAGES.unknown,
    );
    expect(loginErrorMessage(null)).toBe(LOGIN_MESSAGES.unknown);
    expect(loginErrorMessage("kaputt")).toBe(LOGIN_MESSAGES.unknown);
  });

  it("verwendet durchgehend Schweizer Schreibweise ohne Eszett", () => {
    for (const message of Object.values(LOGIN_MESSAGES)) {
      expect(message).not.toContain("ß");
    }
  });
});
