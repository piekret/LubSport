import { describe, expect, it } from "vitest";
import { cancelledByResidentMail, cancelledBySchoolMail, paidOrderMail } from "./mail-content";

const locks = ["Brama", "Zaplecze sanitarne"];

describe("paidOrderMail", () => {
  it("jeden termin: PIN w temacie, godziny i zamki w treści", () => {
    const m = paidOrderMail({
      facilityName: "Orlik przy Husarskiej",
      locks,
      items: [{ date: "2026-12-15", from: "19:00", to: "20:00", pin: "338848" }],
    });
    expect(m.subject).toBe("Opłacono: Orlik przy Husarskiej, kod 338 848");
    expect(m.text).toContain("wtorek, 15 grudnia, 19:00–20:00: 338 848");
    expect(m.text).toContain("Kod otwiera: Brama, Zaplecze sanitarne.");
    expect(m.html).toContain("338 848");
    expect(m.html).toContain("Zaplecze sanitarne");
  });

  it("kilka terminów: każdy z własnym PIN-em", () => {
    const m = paidOrderMail({
      facilityName: "Orlik 2",
      locks,
      items: [
        { date: "2026-12-11", from: "17:00", to: "20:00", pin: "111222" },
        { date: "2026-12-12", from: "10:00", to: "11:00", pin: "333444" },
      ],
    });
    expect(m.subject).toBe("Opłacono: Orlik 2, kody wejścia");
    expect(m.text).toContain("piątek, 11 grudnia, 17:00–20:00: 111 222");
    expect(m.text).toContain("sobota, 12 grudnia, 10:00–11:00: 333 444");
  });

  it("ucieka znaki HTML w nazwach z bazy", () => {
    const m = paidOrderMail({
      facilityName: "<b>Hala</b>",
      locks: ["Wej&ście"],
      items: [{ date: "2026-12-15", from: "19:00", to: "20:00", pin: "123456" }],
    });
    expect(m.html).toContain("&lt;b&gt;Hala&lt;/b&gt;");
    expect(m.html).toContain("Wej&amp;ście");
    expect(m.html).not.toContain("<b>Hala</b>");
  });
});

describe("cancelledBySchoolMail", () => {
  it("temat z wyzwania, powód i termin w treści, bez PIN-u", () => {
    const m = cancelledBySchoolMail({
      facilityName: "Orlik przy Husarskiej",
      reason: "Mecz szkolny",
      items: [{ date: "2026-12-15", from: "19:00", to: "20:00", refund: 80 }],
    });
    expect(m.subject).toBe("Szkoła zajęła termin, rezerwacja odwołana");
    expect(m.text).toContain("(Mecz szkolny)");
    expect(m.text).toContain("wtorek, 15 grudnia, 19:00–20:00 (zwrot 80 zł)");
    expect(m.text).toContain("Zwracamy całe 80 zł.");
    expect(m.html).toContain("Zwracamy całe 80 zł.");
    expect(m.text).toContain("unieważniony");
    expect(m.html).toContain("Mecz szkolny");
  });

  it("kilka odwołanych terminów w jednym mailu", () => {
    const m = cancelledBySchoolMail({
      facilityName: "Orlik",
      reason: "Festyn <szkolny>",
      items: [
        { date: "2026-12-19", from: "10:00", to: "11:00", refund: 80 },
        { date: "2026-12-19", from: "12:00", to: "14:00", refund: 160 },
      ],
    });
    expect(m.subject).toBe("Szkoła zajęła terminy, rezerwacje odwołane");
    expect(m.text).toContain("12:00–14:00 (zwrot 160 zł)");
    expect(m.text).toContain("Zwracamy całe 240 zł.");
    expect(m.html).toContain("Festyn &lt;szkolny&gt;");
    expect(m.html.match(/<li>/g)).toHaveLength(2);
  });
});

describe("cancelledByResidentMail", () => {
  const item = { date: "2026-12-15", from: "19:00", to: "20:00" };

  it("pełny zwrot bez opłaty", () => {
    const m = cancelledByResidentMail({ facilityName: "Orlik 2", item, price: 100, refund: 100 });
    expect(m.subject).toBe("Odwołano: Orlik 2, wtorek, 15 grudnia, 19:00–20:00");
    expect(m.text).toContain("Zwracamy całe 100 zł.");
    expect(m.text).not.toContain("opłata");
  });

  it("późne odwołanie: kwota zwrotu i opłata", () => {
    const m = cancelledByResidentMail({ facilityName: "Orlik 2", item, price: 100, refund: 59 });
    expect(m.text).toContain("Zwracamy 59 zł z 100 zł (opłata za późne odwołanie: 41 zł).");
    expect(m.html).toContain("59 zł");
  });

  it("escapuje nazwę obiektu w HTML", () => {
    const m = cancelledByResidentMail({ facilityName: "<b>X</b>", item, price: 10, refund: 10 });
    expect(m.html).not.toContain("<b>X</b>");
  });
});
