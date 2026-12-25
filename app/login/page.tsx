import type { Metadata } from "next";
import Image from "next/image";

import wordmark from "@/components/brand/wordmark.svg";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Anmelden" };

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      {/*
        Das weinrote Feld mit dem Logo nimmt die Höhe, die das Formular übrig lässt:
        kein leerer Rest unter dem Knopf, die Felder liegen in Reichweite des Daumens.
        Querformat (short:): schmales Band, damit die Felder ohne Rollen zu sehen sind.
      */}
      <div className="flex flex-1 items-center justify-center wine-field px-safe-6 pt-[calc(env(safe-area-inset-top)+2rem)] pb-14 select-none short:flex-none short:pt-[calc(env(safe-area-inset-top)+1rem)] short:pb-10">
        <Image
          src={wordmark}
          alt="Maurice Wein-Depot"
          priority
          draggable={false}
          className="h-auto w-full max-w-[19rem] short:max-w-[12rem]"
        />
      </div>

      <main className="relative -mt-7 rounded-t-[1.75rem] bg-paper px-safe-5 pt-8 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] short:pt-5">
        <div className="mx-auto max-w-md">
          <h1 className="mb-6 text-3xl font-bold short:mb-4">
            Anmelden
          </h1>
          <LoginForm />
        </div>
      </main>
    </div>
  );
}
