// Dane testowe (docs/KROK_PO_KROKU.md, Faza 2, zadanie D).
// Uruchamiane przez `npx prisma db seed` i `npm run reset-demo`.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { generatePin, toDate } from "../src/lib/codes";
import { demoCancelSlots, demoDate, nextSaturdayAfter } from "../src/lib/demo";
import { seedStaff } from "./staff";

const db = new PrismaClient();

const secret = () => randomBytes(16).toString("hex");

// Współrzędne: przybliżone punkty w dzielnicach Lublina (mapa w aplikacji mobilnej).
const facilities = [
  { id: "basen-1", name: "Basen", type: "basen", school: "Szkoła Podstawowa A", pricePerHour: 25, district: "LSM", lat: 51.2392, lng: 22.5312 },
  { id: "orlik-husarska", name: "Orlik przy Husarskiej", type: "orlik", school: "Szkoła Podstawowa B", pricePerHour: 80, district: "Czechów", lat: 51.2671, lng: 22.5468 },
  { id: "orlik-2", name: "Orlik 2", type: "orlik", school: "Szkoła Podstawowa C", pricePerHour: 80, district: "Felin", lat: 51.2297, lng: 22.6236 },
  { id: "sala-1", name: "Sala gimnastyczna 1", type: "sala", school: "Szkoła Podstawowa D", pricePerHour: 100, district: "Śródmieście", lat: 51.2478, lng: 22.5634 },
  { id: "sala-2", name: "Sala gimnastyczna 2", type: "sala", school: "Szkoła Podstawowa E", pricePerHour: 100, district: "Kalinowszczyzna", lat: 51.2569, lng: 22.5941 },
];

// Ścieżki dostępu: jeden PIN otwiera wszystkie zamki swojego obiektu.
const lockNames: Record<string, string[]> = {
  orlik: ["Brama", "Zaplecze sanitarne"],
  sala: ["Wejście", "Szatnia", "Sala"],
  basen: ["Kołowrót", "Szafka"],
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/\s+/g, "-");

// Stały PIN trenera, żeby był znany na demo (wpiszcie go do README).
const COACH_PIN = "246810";
// Ten sam klub co konto trener@lubsport.test (DEMO_ACCOUNTS w src/lib/roles.ts).
const COACH_CLUB = "KS Siatkarz";

async function main() {
  // Najpierw data demo: zła wartość DEMO_DATE przerywa seed, zanim cokolwiek skasujemy.
  const demoDay = demoDate(process.env.DEMO_DATE, new Date());

  await db.alert.deleteMany();
  await db.event.deleteMany();
  await db.series.deleteMany();
  await db.reservation.deleteMany();
  await db.schoolBlock.deleteMany();
  await db.lock.deleteMany();
  await db.facility.deleteMany();

  for (const f of facilities) {
    await db.facility.create({ data: { ...f, secret: secret() } });

    for (const name of lockNames[f.type]) {
      const id = `${f.id}-${slug(name)}`;
      // Bateria orlik-2-brama = 35, żeby na demo zejść suwakiem do 18% (S7).
      await db.lock.create({ data: { id, name, facilityId: f.id, battery: id === "orlik-2-brama" ? 35 : 100 } });
    }

    // Lekcje: pn–pt 08:00–15:00 dla wszystkich obiektów.
    for (let wd = 1; wd <= 5; wd++) {
      await db.schoolBlock.create({ data: { facilityId: f.id, weekday: wd, from: "08:00", to: "15:00", reason: "Lekcje" } });
    }
  }

  // SKS: środa 15:00–16:30 na sala-1.
  await db.schoolBlock.create({ data: { facilityId: "sala-1", weekday: 3, from: "15:00", to: "16:30", reason: "SKS" } });

  // Seria klubowa: KS Siatkarz, wt i czw 18:00–19:30 (S4).
  await db.series.create({
    data: {
      facilityId: "sala-1",
      clubName: COACH_CLUB,
      weekdays: "2,4",
      from: "18:00",
      to: "19:30",
      validFrom: "2026-09-01",
      validTo: "2027-01-31",
      pin: COACH_PIN,
    },
  });

  // Kilka zakończonych rezerwacji z ostatnich dni (do panelu operatora).
  const past = [
    { facilityId: "orlik-husarska", daysAgo: 1, from: "18:00", to: "19:00", userName: "Anna" },
    { facilityId: "orlik-husarska", daysAgo: 2, from: "19:00", to: "21:00", userName: "Piotr" },
    { facilityId: "basen-1", daysAgo: 1, from: "17:00", to: "18:00", userName: "Kasia" },
    { facilityId: "sala-2", daysAgo: 3, from: "20:00", to: "21:00", userName: "Tomek" },
  ];
  for (const r of past) {
    const f = await db.facility.findUniqueOrThrow({ where: { id: r.facilityId } });
    const day = new Date();
    day.setDate(day.getDate() - r.daysAgo);
    const date = toDate(day);
    const hours = Number(r.to.slice(0, 2)) - Number(r.from.slice(0, 2));
    await db.reservation.create({
      data: {
        facilityId: f.id,
        userName: r.userName,
        date,
        from: r.from,
        to: r.to,
        price: f.pricePerHour * hours,
        status: "ZAKONCZONA",
        expiresAt: day,
        pin: generatePin(f.secret, f.id, date, r.from, r.to, "jednorazowy"),
      },
    });
  }

  // Demo (S1, S3): Anna ma opłacony Orlik w dzień demo i jedną rezerwację odwołaną przez szkołę.
  // 19:00–20:00, bo w to okno trafia gotowe ustawienie zegara kłódki „Wtorek 19:05”.
  const orlik = await db.facility.findUniqueOrThrow({ where: { id: "orlik-husarska" } });
  const ticket = { date: demoDay, from: "19:00", to: "20:00" };
  const annaPin = generatePin(orlik.secret, orlik.id, ticket.date, ticket.from, ticket.to, "jednorazowy");
  await db.reservation.create({
    data: { facilityId: orlik.id, userName: "Anna", ...ticket, price: orlik.pricePerHour, status: "OPLACONA", expiresAt: new Date(), pin: annaPin },
  });

  // Najbliższa sobota po dniu demo: festyn szkolny na Orliku. Dyrektor dodał go już po opłaconej rezerwacji Anny,
  // więc ta jest ANULOWANA, a jej PIN trafia do kłódki na listę unieważnionych.
  const saturday = nextSaturdayAfter(demoDay);
  await db.schoolBlock.create({ data: { facilityId: orlik.id, date: saturday, from: "10:00", to: "14:00", reason: "Festyn szkolny" } });
  const cancelled = { date: saturday, from: "11:00", to: "12:00" };
  await db.reservation.create({
    data: {
      facilityId: orlik.id,
      userName: "Anna",
      ...cancelled,
      price: orlik.pricePerHour,
      status: "ANULOWANA",
      expiresAt: new Date(),
      pin: generatePin(orlik.secret, orlik.id, cancelled.date, cancelled.from, cancelled.to, "jednorazowy"),
      // Szkoła odwołuje zawsze z pełnym zwrotem.
      cancelledBy: "SZKOLA",
      cancelledAt: new Date(),
      refund: orlik.pricePerHour,
    },
  });

  // Demo odwołania ze zwrotem: jutro rano zwrot częściowy, pojutrze pełny (daty z demoCancelSlots).
  const toCancel = demoCancelSlots(demoDay);
  for (const slot of [toCancel.partial, toCancel.full]) {
    await db.reservation.create({
      data: {
        facilityId: orlik.id,
        userName: "Anna",
        ...slot,
        price: orlik.pricePerHour,
        status: "OPLACONA",
        expiresAt: new Date(),
        pin: generatePin(orlik.secret, orlik.id, slot.date, slot.from, slot.to, "jednorazowy"),
      },
    });
  }

  // Konta paneli i konto Anny (plan B): upsert, żeby seed nie kasował kont mieszkańców z aplikacji.
  // Hasło zawsze od nowa (DEMO_PASSWORD). Przypina też rezerwacje demo Anny do jej konta (/moje).
  await seedStaff(db);

  const [nF, nL, nB] = await Promise.all([db.facility.count(), db.lock.count(), db.schoolBlock.count()]);
  console.log(`Seed OK: ${nF} obiektów, ${nL} zamków, ${nB} blokad, PIN trenera KS Siatkarz: ${COACH_PIN}`);
  console.log(`Demo ${demoDay}: Anna, ${orlik.name} ${ticket.from}–${ticket.to}, PIN ${annaPin}`);
  console.log(
    `Do odwołania: ${toCancel.partial.date} ${toCancel.partial.from} (zwrot częściowy), ${toCancel.full.date} ${toCancel.full.from} (zwrot pełny)`,
  );
  console.log(`Festyn szkolny ${saturday} 10:00–14:00 odwołał rezerwację Anny ${cancelled.from}–${cancelled.to}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
