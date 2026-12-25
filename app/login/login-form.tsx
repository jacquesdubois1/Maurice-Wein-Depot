"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { LOGIN_MESSAGES } from "@/lib/login-errors";
import { useOnline } from "@/lib/use-online";

import { login, type LoginState } from "./actions";

const INITIAL: LoginState = { error: null, email: "" };

const FIELD =
  "block min-h-14 w-full rounded-xl border border-line-strong bg-surface px-4 text-lg text-ink read-only:bg-raised";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, INITIAL);
  const online = useOnline();
  const [blockedOffline, setBlockedOffline] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Ohne Netz gar nicht erst abschicken, sondern gleich Klartext zeigen.
    if (!online) event.preventDefault();
    setBlockedOffline(!online);
  }

  const message = blockedOffline ? LOGIN_MESSAGES.unreachable : state.error;

  // Eine Meldung macht das Formular länger. Auf kleinen Handys läge der Knopf
  // dann unter dem Bildschirmrand – er wird darum wieder ins Bild gerollt.
  // `state` ist nach jedem Versuch ein neues Objekt, auch bei gleicher Meldung.
  const submitButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!message) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    submitButton.current?.scrollIntoView({
      block: "nearest",
      behavior: calm ? "auto" : "smooth",
    });
  }, [message, state]);

  return (
    <form action={formAction} onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="email" className="mb-2 block font-medium">
          E-Mail-Adresse
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          readOnly={pending}
          defaultValue={state.email}
          className={FIELD}
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-2 block font-medium">
          Passwort
        </label>
        <input
          id="password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          readOnly={pending}
          className={FIELD}
        />
        <label className="mt-1 flex min-h-12 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(event) => setShowPassword(event.target.checked)}
            className="size-7 shrink-0 accent-ink"
          />
          Passwort anzeigen
        </label>
      </div>

      {message ? <Notice tone="error">{message}</Notice> : null}

      <Button
        ref={submitButton}
        type="submit"
        disabled={pending}
        className="w-full"
      >
        {pending ? (
          <>
            <SpinnerIcon className="size-6" />
            Du wirst angemeldet …
          </>
        ) : (
          "Anmelden"
        )}
      </Button>
    </form>
  );
}
