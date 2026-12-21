// Prüft supabase/schema.sql gegen die laufende lokale Umgebung:
// Login, Standard-Lagerorte, Row Level Security und die wichtigsten Regeln.
//
//   tools/local-supabase/start.sh
//   node tools/local-supabase/check.mjs
//
// Legt zwei Test-Konten an und löscht sie am Ende wieder.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const envFile =
  process.env.LOCAL_SUPABASE_ENV ??
  `${process.env.LOCAL_SUPABASE_HOME ?? `${process.env.HOME}/.cache/maurice-wein-depot/local-supabase`}/env`;
const env = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split("\n")
    .filter((line) => line.includes("="))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = env.LOCAL_SUPABASE_SERVICE_KEY;

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const newClient = (key = publishableKey) => createClient(url, key, options);

let failed = 0;
function check(label, ok, detail = "") {
  if (ok) {
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${label}${detail ? ` → ${detail}` : ""}`);
  }
}
const describe = (error) => (error ? `${error.code ?? ""} ${error.message ?? ""}`.trim() : "kein Fehler");

const admin = newClient(serviceKey);
const stamp = Date.now();
const password = "Test-Passwort-123";
const accounts = [];

async function createAccount(name) {
  const email = `${name}-${stamp}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`Konto ${email} konnte nicht angelegt werden: ${describe(error)}`);
  accounts.push(data.user.id);
  const client = newClient();
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw new Error(`Login ${email} fehlgeschlagen: ${describe(login.error)}`);
  return { id: data.user.id, email, client };
}

const wine = (overrides = {}) => ({
  name: "Testwein",
  color: "rot",
  glass: "cabernet_merlot",
  glass_source: "standard",
  ...overrides,
});

try {
  console.log("Anmeldung");
  {
    const anon = newClient();
    const signUp = await anon.auth.signUp({ email: `fremd-${stamp}@example.test`, password });
    check("Registrierung ist deaktiviert", Boolean(signUp.error) && !signUp.data.user, describe(signUp.error));
  }
  const a = await createAccount("a");
  const b = await createAccount("b");
  check("Login mit E-Mail und Passwort", true);
  {
    const wrong = await newClient().auth.signInWithPassword({ email: a.email, password: "falsch" });
    check("Falsches Passwort wird abgelehnt", wrong.error?.code === "invalid_credentials", describe(wrong.error));
  }

  console.log("Standard-Lagerorte");
  {
    const before = await a.client.from("locations").select("id");
    check("Vor dem ersten Aufruf gibt es keine Lagerorte", before.data?.length === 0, describe(before.error));
    const first = await a.client.rpc("ensure_default_locations");
    check(
      "Erster Aufruf legt Uetikon und Bern an",
      first.data?.map((row) => row.name).join(",") === "Uetikon,Bern",
      describe(first.error),
    );
    const [second, third] = await Promise.all([
      a.client.rpc("ensure_default_locations"),
      a.client.rpc("ensure_default_locations"),
    ]);
    check("Weitere Aufrufe legen nichts doppelt an", second.data?.length === 2 && third.data?.length === 2);
    const duplicate = await a.client.from("locations").insert({ name: "  uetikon " });
    check("Gleicher Name ein zweites Mal wird abgelehnt", duplicate.error?.code === "23505", describe(duplicate.error));
  }

  console.log("Row Level Security");
  const { data: aLocations } = await a.client.from("locations").select("*").order("sort_order");
  {
    const foreign = await b.client.from("locations").select("*");
    check("B sieht die Lagerorte von A nicht", foreign.data?.length === 0, describe(foreign.error));
    await b.client.rpc("ensure_default_locations");
    const own = await b.client.from("locations").select("user_id");
    check("B bekommt eigene Lagerorte", own.data?.length === 2 && own.data.every((row) => row.user_id === b.id));
    const forged = await b.client.from("locations").insert({ name: "Fremd", user_id: a.id });
    check("B kann keine Zeile für A anlegen", forged.error?.code === "42501", describe(forged.error));
    const hijack = await b.client.from("locations").update({ name: "Gekapert" }).eq("id", aLocations[0].id).select();
    check("B kann Zeilen von A nicht ändern", hijack.data?.length === 0, describe(hijack.error));
    const remove = await b.client.from("locations").delete().eq("id", aLocations[0].id).select();
    check("B kann Zeilen von A nicht löschen", remove.data?.length === 0, describe(remove.error));
  }

  console.log("Weine und Bestand");
  const created = await a.client.from("wines").insert(wine({ name: "Château Test", vintage: 2019 })).select().single();
  check("Wein anlegen (user_id wird automatisch gesetzt)", created.data?.user_id === a.id, describe(created.error));
  const wineId = created.data.id;
  {
    const stock = await a.client.from("stock").insert([
      { wine_id: wineId, location_id: aLocations[0].id, bottle_count: 4, location_detail: "Keller, Regal 2" },
      { wine_id: wineId, location_id: aLocations[1].id, bottle_count: 2 },
    ]);
    check("Bestand an zwei Orten", !stock.error, describe(stock.error));
    const twice = await a.client.from("stock").insert({ wine_id: wineId, location_id: aLocations[0].id, bottle_count: 1 });
    check("Pro Wein und Ort nur eine Bestandszeile", twice.error?.code === "23505", describe(twice.error));
    const negative = await a.client.from("stock").update({ bottle_count: -1 }).eq("wine_id", wineId).eq("location_id", aLocations[0].id);
    check("Bestand kann nicht negativ werden", negative.error?.code === "23514", describe(negative.error));
    const { data: ownPlaces } = await b.client.from("locations").select("id");
    const foreignWine = await b.client.from("stock").insert({ wine_id: wineId, location_id: ownPlaces[0].id, bottle_count: 1 });
    check("B kann keinen Bestand für einen Wein von A anlegen", foreignWine.error?.code === "23503", describe(foreignWine.error));
    const occupied = await a.client.from("locations").delete().eq("id", aLocations[0].id);
    check("Lagerort mit Bestand lässt sich nicht löschen", occupied.error?.code === "23503", describe(occupied.error));
    const embedded = await a.client.from("wines").select("name, stock(bottle_count, locations(name))").eq("id", wineId).single();
    check(
      "Wein lässt sich mit Bestand und Ortsnamen laden",
      embedded.data?.stock?.length === 2 && embedded.data.stock.every((row) => row.locations?.name),
      describe(embedded.error),
    );
    const noColor = await a.client.from("wines").insert({ name: "Ohne Farbe", glass: "riesling", glass_source: "standard" });
    check("Wein ohne Farbe wird abgelehnt", noColor.error?.code === "23502", describe(noColor.error));
    const badRating = await a.client.from("wines").insert(wine({ rating: 6 }));
    check("Bewertung ausserhalb 1–5 wird abgelehnt", badRating.error?.code === "23514", describe(badRating.error));
    const before = created.data.updated_at;
    await new Promise((resolve) => setTimeout(resolve, 20));
    const updated = await a.client.from("wines").update({ notes: "geändert" }).eq("id", wineId).select().single();
    check("updated_at wird beim Ändern gesetzt", updated.data?.updated_at > before, describe(updated.error));
  }

  console.log("Wein samt Bestand anlegen und ändern (Funktionen)");
  const { data: bLocations } = await b.client.from("locations").select("id").order("sort_order");
  const countWines = async (name) =>
    (await admin.from("wines").select("*", { count: "exact", head: true }).eq("name", name)).count;
  const stockOf = async (id) => {
    const { data } = await a.client.from("stock").select("location_id, bottle_count, location_detail").eq("wine_id", id);
    return Object.fromEntries((data ?? []).map((row) => [row.location_id, row]));
  };
  let cellarWineId;
  {
    const made = await a.client.rpc("create_wine", {
      p_wine: wine({
        name: "Funktion Anlegen",
        producer: "Weingut Test",
        vintage: 2020,
        grapes: ["Merlot", "Cabernet Franc"],
        purchase_price: 24.5,
        info_food: ["Risotto"],
        info_source: "ki",
        // Beides darf nicht wirken: Der Wein gehört immer dem Aufrufer.
        id: "00000000-0000-4000-8000-000000000001",
        user_id: b.id,
      }),
      p_stock: [
        { location_id: aLocations[0].id, bottle_count: 6, location_detail: "  Regal 2  " },
        { location_id: aLocations[1].id, bottle_count: 0 },
      ],
    });
    cellarWineId = made.data;
    const row = await a.client.from("wines").select("*").eq("id", cellarWineId ?? "").maybeSingle();
    const stock = cellarWineId ? await stockOf(cellarWineId) : {};
    check(
      "create_wine legt Wein und Bestand zusammen an",
      typeof cellarWineId === "string" &&
        row.data?.user_id === a.id &&
        cellarWineId !== "00000000-0000-4000-8000-000000000001" &&
        row.data.grapes.join("|") === "Merlot|Cabernet Franc" &&
        Number(row.data.purchase_price) === 24.5 &&
        row.data.info_food.join() === "Risotto" &&
        stock[aLocations[0].id]?.bottle_count === 6 &&
        stock[aLocations[0].id]?.location_detail === "Regal 2" &&
        stock[aLocations[1].id]?.bottle_count === 0,
      describe(made.error ?? row.error),
    );

    const badPlace = await a.client.rpc("create_wine", {
      p_wine: wine({ name: "Funktion Halb" }),
      p_stock: [{ location_id: "00000000-0000-4000-8000-000000000002", bottle_count: 1 }],
    });
    check(
      "create_wine mit unbekanntem Lagerort: Fehler, und es bleibt kein halber Wein zurück",
      badPlace.error?.code === "23503" && (await countWines("Funktion Halb")) === 0,
      describe(badPlace.error),
    );
    const foreignPlace = await a.client.rpc("create_wine", {
      p_wine: wine({ name: "Funktion Fremd" }),
      p_stock: [{ location_id: bLocations[0].id, bottle_count: 1 }],
    });
    check(
      "create_wine mit dem Lagerort eines anderen Kontos wird abgelehnt",
      foreignPlace.error?.code === "23503" && (await countWines("Funktion Fremd")) === 0,
      describe(foreignPlace.error),
    );
    const twice = await a.client.rpc("create_wine", {
      p_wine: wine({ name: "Funktion Doppelt" }),
      p_stock: [
        { location_id: aLocations[0].id, bottle_count: 1 },
        { location_id: aLocations[0].id, bottle_count: 2 },
      ],
    });
    check(
      "create_wine mit zweimal demselben Lagerort wird abgelehnt",
      twice.error?.code === "23505" && (await countWines("Funktion Doppelt")) === 0,
      describe(twice.error),
    );
    const noColor = await a.client.rpc("create_wine", {
      p_wine: { name: "Funktion Farblos", glass: "riesling", glass_source: "standard" },
      p_stock: [],
    });
    check("create_wine ohne Farbe wird abgelehnt", noColor.error?.code === "23502", describe(noColor.error));
  }
  {
    await a.client.from("wines").update({ label_photo_path: `${a.id}/foto.jpg`, info_description: "Bleibt stehen" }).eq("id", cellarWineId);
    const changed = await a.client.rpc("update_wine", {
      p_wine_id: cellarWineId,
      p_wine: wine({ name: "Funktion Geändert", color: "weiss", glass: "riesling", glass_source: "manuell", grapes: ["Riesling"] }),
      p_stock: [
        // Anzahl nicht anfassen, nur den Vermerk ändern
        { location_id: aLocations[0].id, bottle_count: null, location_detail: "Regal 3" },
        { location_id: aLocations[1].id, bottle_count: 2, location_detail: "" },
      ],
    });
    const row = await a.client.from("wines").select("*").eq("id", cellarWineId).single();
    const stock = await stockOf(cellarWineId);
    check(
      "update_wine ändert Angaben und Bestand; Foto und Wein-Info bleiben",
      changed.data === true &&
        row.data?.name === "Funktion Geändert" &&
        row.data.color === "weiss" &&
        row.data.producer === null &&
        row.data.glass_source === "manuell" &&
        row.data.label_photo_path === `${a.id}/foto.jpg` &&
        row.data.info_description === "Bleibt stehen" &&
        stock[aLocations[0].id]?.bottle_count === 6 &&
        stock[aLocations[0].id]?.location_detail === "Regal 3" &&
        stock[aLocations[1].id]?.bottle_count === 2 &&
        stock[aLocations[1].id]?.location_detail === null,
      describe(changed.error ?? row.error),
    );
    const foreign = await b.client.rpc("update_wine", {
      p_wine_id: cellarWineId,
      p_wine: wine({ name: "Gekapert" }),
      p_stock: [],
    });
    const still = await a.client.from("wines").select("name").eq("id", cellarWineId).single();
    check(
      "update_wine: B kann den Wein von A nicht ändern",
      foreign.data === false && still.data?.name === "Funktion Geändert",
      describe(foreign.error),
    );
  }

  console.log("Bestand ändern und verschieben (Funktionen)");
  {
    const [first, second] = [aLocations[0].id, aLocations[1].id];
    const minus = await a.client.rpc("adjust_stock", { p_wine_id: cellarWineId, p_location_id: first, p_delta: -1 });
    const plus = await a.client.rpc("adjust_stock", { p_wine_id: cellarWineId, p_location_id: first, p_delta: 2 });
    check("adjust_stock zählt herunter und herauf und meldet die neue Anzahl", minus.data === 5 && plus.data === 7, describe(minus.error ?? plus.error));

    const tooMany = await a.client.rpc("adjust_stock", { p_wine_id: cellarWineId, p_location_id: second, p_delta: -3 });
    check(
      "adjust_stock unter null: nichts ändert sich, Antwort ist leer",
      tooMany.data === null && !tooMany.error && (await stockOf(cellarWineId))[second].bottle_count === 2,
      describe(tooMany.error),
    );
    const zero = await a.client.rpc("adjust_stock", { p_wine_id: cellarWineId, p_location_id: first, p_delta: 0 });
    check("adjust_stock mit 0 wird abgelehnt", zero.error?.code === "22023", describe(zero.error));

    // Sieben Flaschen, zehn Entnahmen gleichzeitig: genau sieben dürfen gelingen.
    const taps = await Promise.all(
      Array.from({ length: 10 }, () =>
        a.client.rpc("adjust_stock", { p_wine_id: cellarWineId, p_location_id: first, p_delta: -1 }),
      ),
    );
    const worked = taps.filter((tap) => typeof tap.data === "number").length;
    check(
      "adjust_stock: gleichzeitiges Entnehmen verliert keine Buchung",
      worked === 7 && taps.every((tap) => !tap.error) && (await stockOf(cellarWineId))[first].bottle_count === 0,
      `${worked} von 10 gelungen`,
    );

    const fresh = await a.client.rpc("create_wine", { p_wine: wine({ name: "Funktion Ohne Bestand" }), p_stock: [] });
    const firstBottle = await a.client.rpc("adjust_stock", { p_wine_id: fresh.data, p_location_id: second, p_delta: 3 });
    const nothingThere = await a.client.rpc("adjust_stock", { p_wine_id: fresh.data, p_location_id: first, p_delta: -1 });
    check(
      "adjust_stock legt die Bestandszeile an, wenn der Wein an dem Ort noch nie lag",
      firstBottle.data === 3 && nothingThere.data === null && !nothingThere.error,
      describe(firstBottle.error ?? nothingThere.error),
    );

    const theft = await b.client.rpc("adjust_stock", { p_wine_id: cellarWineId, p_location_id: second, p_delta: -1 });
    const gift = await b.client.rpc("adjust_stock", { p_wine_id: cellarWineId, p_location_id: bLocations[0].id, p_delta: 1 });
    check(
      "adjust_stock: B kann den Bestand von A weder senken noch erhöhen",
      theft.data === null && gift.error?.code === "23503" && (await stockOf(cellarWineId))[second].bottle_count === 2,
      describe(theft.error ?? gift.error),
    );

    const moved = await a.client.rpc("move_stock", { p_wine_id: cellarWineId, p_from: second, p_to: first, p_count: 2 });
    let stock = await stockOf(cellarWineId);
    check(
      "move_stock verschiebt Flaschen von einem Ort zum anderen",
      moved.data === true && stock[first].bottle_count === 2 && stock[second].bottle_count === 0,
      describe(moved.error),
    );
    const short = await a.client.rpc("move_stock", { p_wine_id: cellarWineId, p_from: second, p_to: first, p_count: 1 });
    check("move_stock ohne genug Flaschen: nichts ändert sich", short.data === false && !short.error, describe(short.error));
    const same = await a.client.rpc("move_stock", { p_wine_id: cellarWineId, p_from: first, p_to: first, p_count: 1 });
    check("move_stock an denselben Ort wird abgelehnt", same.error?.code === "22023", describe(same.error));
    const nowhere = await a.client.rpc("move_stock", {
      p_wine_id: cellarWineId,
      p_from: first,
      p_to: "00000000-0000-4000-8000-000000000003",
      p_count: 1,
    });
    stock = await stockOf(cellarWineId);
    check(
      "move_stock an einen unbekannten Ort: Fehler, und am Ausgangsort fehlt nichts",
      nowhere.error?.code === "23503" && stock[first].bottle_count === 2,
      describe(nowhere.error),
    );

    const removed = await a.client.from("wines").delete().eq("id", fresh.data).select("id");
    const orphans = await admin.from("stock").select("*", { count: "exact", head: true }).eq("wine_id", fresh.data);
    check("Wein löschen nimmt seinen Bestand mit", removed.data?.length === 1 && orphans.count === 0, describe(removed.error));
  }

  console.log("Merkliste und Glas-Regeln");
  {
    const wish = await a.client.from("wishlist").insert({ name: "Nur ein Name" }).select().single();
    check(
      "Merklisten-Eintrag nur mit Namen",
      wish.data?.color === null && wish.data?.glass === null && Boolean(wish.data?.seen_on),
      describe(wish.error),
    );
    const rule = { key_type: "grape", key: "petite arvine", label: "Petite Arvine", color: "weiss", glass: "riesling", source: "manuell" };
    const first = await a.client.from("glass_rules").insert(rule);
    const again = await a.client.from("glass_rules").insert(rule);
    const otherColor = await a.client.from("glass_rules").insert({ ...rule, color: "rot" });
    check("Glas-Regel pro Schlüssel und Farbe nur einmal", !first.error && again.error?.code === "23505" && !otherColor.error, describe(again.error));
    const sweet = await a.client.from("glass_rules").insert({ ...rule, sweet: true }).select().single();
    const sweetAgain = await a.client.from("glass_rules").insert({ ...rule, sweet: true });
    check(
      "Glas-Regel getrennt nach trocken und süss",
      sweet.data?.sweet === true && sweetAgain.error?.code === "23505",
      describe(sweet.error ?? sweetAgain.error),
    );
    // So speichert die App «Für alle … merken» (app/(app)/wein/actions.ts): Wer dieselbe
    // Regel noch einmal merkt, ersetzt das Glas, statt eine zweite Zeile anzulegen.
    const sameKey = "user_id,key_type,key,color,sparkling,sweet";
    const changed = await a.client.from("glass_rules").upsert({ ...rule, glass: "chardonnay" }, { onConflict: sameKey });
    const rows = await a.client
      .from("glass_rules")
      .select("glass")
      .match({ key_type: rule.key_type, key: rule.key, color: rule.color, sparkling: false, sweet: false });
    check(
      "Dieselbe Regel noch einmal merken ersetzt das Glas (keine zweite Zeile)",
      !changed.error && rows.data?.length === 1 && rows.data[0].glass === "chardonnay",
      describe(changed.error ?? rows.error),
    );
  }

  console.log("Hilfstabellen");
  {
    const usageWrite = await a.client.from("ai_usage").insert({ day: "2026-01-01", call_count: 0 });
    check("ai_usage ist aus der App nicht beschreibbar", usageWrite.error?.code === "42501", describe(usageWrite.error));
    const usageRead = await a.client.from("ai_usage").select("*");
    check("ai_usage ist lesbar", !usageRead.error && usageRead.data.length === 0, describe(usageRead.error));
    const keepaliveRead = await a.client.from("keepalive").select("*");
    check("keepalive ist nicht direkt lesbar", keepaliveRead.error?.code === "42501", describe(keepaliveRead.error));
  }

  console.log("Ohne Login");
  {
    const anon = newClient();
    for (const table of ["locations", "wines", "stock", "wishlist", "glass_rules", "ai_usage", "keepalive"]) {
      const read = await anon.from(table).select("*");
      check(`${table}: kein Zugriff`, read.error?.code === "42501", describe(read.error));
    }
    const rpc = await anon.rpc("ensure_default_locations");
    check("ensure_default_locations: kein Zugriff", rpc.error?.code === "42501", describe(rpc.error));
    const nobody = "00000000-0000-4000-8000-000000000004";
    for (const [name, args] of [
      ["create_wine", { p_wine: wine(), p_stock: [] }],
      ["update_wine", { p_wine_id: nobody, p_wine: wine(), p_stock: [] }],
      ["adjust_stock", { p_wine_id: nobody, p_location_id: nobody, p_delta: 1 }],
      ["move_stock", { p_wine_id: nobody, p_from: nobody, p_to: cellarWineId, p_count: 1 }],
    ]) {
      const call = await anon.rpc(name, args);
      check(`${name}: kein Zugriff`, call.error?.code === "42501", describe(call.error));
    }
    const ping = await anon.rpc("keepalive_ping");
    check("keepalive_ping funktioniert ohne Login", !ping.error && !Number.isNaN(Date.parse(ping.data)), describe(ping.error));
  }

  console.log("Konto löschen");
  {
    const removed = await admin.auth.admin.deleteUser(a.id);
    check("Konto mit Weinen und Bestand lässt sich löschen", !removed.error, describe(removed.error));
    if (!removed.error) accounts.splice(accounts.indexOf(a.id), 1);
    const leftovers = await Promise.all(
      ["locations", "wines", "stock", "wishlist", "glass_rules"].map((table) =>
        admin.from(table).select("*", { count: "exact", head: true }).eq("user_id", a.id),
      ),
    );
    check("Alle Daten des Kontos sind mit gelöscht", leftovers.every((result) => result.count === 0));
    const others = await b.client.from("locations").select("id");
    check("Daten anderer Konten bleiben erhalten", others.data?.length === 2, describe(others.error));
  }
} finally {
  for (const id of accounts) {
    await admin.auth.admin.deleteUser(id);
  }
}

console.log(failed === 0 ? "\nAlles in Ordnung." : `\n${failed} Prüfung(en) fehlgeschlagen.`);
process.exit(failed === 0 ? 0 : 1);
