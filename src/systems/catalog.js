import references from "../data/references.json" with { type: "json" };
import scenarios from "../data/scenarios.json" with { type: "json" };
import faults from "../data/faults.json" with { type: "json" };
import people from "../data/people.json" with { type: "json" };
const clean = "После ремонта замечаний нет.";
function technical(c, fault, market) {
  const [category, description, zone, symptom, drive, base] = faults[fault];
  const hot = fault === "cool",
    coil = fault === "coil",
    paint = fault === "paint";
  const load = ["rack", "bearing", "taxi"].includes(fault);
  const cost = Math.round((base * (0.62 + market / 1400000)) / 100) * 100;
  const id = c.id,
    vin = "ИГРА-АВТО-" + c.npc;
  const visual = {
    engine: "Видимых течей нет.",
    front: "Фары целые, зазоры ровные.",
    left: "Левая сторона без вздутий.",
    right: "Правая сторона без видимых повреждений.",
    rear: "Фонари целые.",
    cabin: "На руле следы эксплуатации.",
    trunk: "Под ковриком сухо.",
    wheels: "Шины изношены равномерно.",
    docs: "Номер читается.",
  };
  if (!hot && !coil && fault !== "clutch") visual[zone] = symptom;
  const issue = {
    id: id + "-1",
    description,
    category,
    cost,
    severity:
      hot || coil || fault === "clutch"
        ? "Серьёзный дефект"
        : fault === "seat"
          ? "Естественный износ"
          : "Незначительный дефект",
    methods: [
      "service",
      ...(load
        ? ["suspension"]
        : hot || coil || fault === "clutch"
          ? []
          : [zone]),
    ],
    after: {
      [zone]: clean,
      drive: clean,
      ...(load ? { suspension: clean } : {}),
      ...(hot || coil ? { scan: true } : {}),
    },
  };
  const actualMileage = c.mileage + (fault === "taxi" ? 113000 : 0);
  const temp = hot
    ? [83, 90, 99, 106, 113]
    : [81, 85, 89, 93, 86 + (c.npc % 5)];
  const scan = {
    temp,
    rpm: coil
      ? [940, 680, 1130, 710, 980]
      : [1130, 980, 860, 810, 760 + (c.npc % 90)],
    volts: [14.2, 14.1, 14, 13.9, 14],
    fan: hot ? "Не включился" : "Цикл завершён",
    codes: hot
      ? ["P0480 · цепь вентилятора"]
      : coil
        ? ["P0302 · пропуски во втором цилиндре"]
        : [],
    conditional: hot,
    condition: hot ? "После прогрева на стоянке" : "Измерение на холостом ходу",
  };
  const accident = paint ? "2020 · повреждение правой двери" : null;
  const service = [
    "Замена масла",
    "Проверка тормозов",
    "Замена фильтров",
    "Замена охлаждающей жидкости",
  ][c.npc % 4];
  const mm = 90 + (c.npc % 42);
  const vehicle = {
    vin,
    given: vin,
    actualMileage,
    actualOwners: c.owners,
    crash: accident,
    repair: paint ? "Окраска правой двери" : "Кузовных работ в архиве нет",
    service,
    market,
    kei: !!c.kei,
    rare: c.kei || market > 1000000,
    refuses: false,
    issues: fault === "clean" ? [] : [issue],
    visual,
    drive,
    scan,
    paint: [mm, mm + 5, paint ? 362 : mm + 8, mm - 4],
    suspension: load ? symptom : "Люфтов при проверке нет.",
    demand: market > 1000000 ? 0.98 : 1.04,
  };
  const ref = references[id];
  for (const [key, note] of Object.entries(ref?.details ?? {})) {
    if (key === "drive") vehicle.drive += " " + note;
    else visual[key] += " " + note;
  }
  if (ref?.electrical) {
    const { volts, code, condition } = ref.electrical;
    Object.assign(scan, { volts, codes: [code], condition });
    issue.methods.push("scan");
    issue.after.scan = true;
  }
  const registrations = Array.from(
    { length: c.owners },
    (_, i) => c.year + Math.floor(((2024 - c.year) * i) / (c.owners - 1)),
  );
  const report = {
    registrations,
    owners: c.owners,
    mileage: {
      "04.2019": Math.round(actualMileage * 0.54),
      "09.2023": Math.round(actualMileage * 0.81),
      10.2026: actualMileage - 2500,
    },
    accident,
    restrictions: "Не зарегистрированы",
    wanted: "Нет сведений о розыске",
    service: "10.2026 · " + service,
    listing: fault === "taxi" ? "Архив корпоративного парка" : null,
  };
  return { vehicle, report };
}
function dialogue(c, v, tech, fault, nodes) {
  const { id, owners, mileage, price } = c;
  const menu = id + ".start";
  const options = [];
  nodes[menu] = {
    who: id,
    messages: [
      references[id]?.intro ??
        people.sellers[c.npc % 10] + " " + c.model + " в продаже.",
    ],
    options,
  };
  function ask(key, text, message, when, effects) {
    const next = id + "." + key;
    options.push({ id: key, text, next, when, effects });
    nodes[next] = { who: id, messages: [message], menu };
  }
  ask("tech", "Что по технике?", tech);
  ask(
    "owners",
    "Сколько записей в ПТС?",
    "Владельцев по выписке: " + owners + ". Последняя регистрация в 2024 году.",
  );
  ask(
    "miles",
    "Что с пробегом?",
    mileage / 1000 +
      " тысяч на приборке." +
      (fault === "taxi" ? " Саму панель меняли." : " Сверяйте с историей ТО."),
  );
  ask(
    "crash",
    "По кузову были ДТП?",
    v.crash
      ? "Правая дверь, делали после притирки в 2020 году."
      : "При мне без аварий.",
  );
  ask("vin", "Скинете номер для отчёта?", {
    text: "Для проверки: " + v.vin,
    finding: "number",
  });
  ask("papers3", "Можно выписку из ЭПТС?", {
    text: "Держите, личные данные закрыл{|а}.",
    document:
      "ЭПТС · " +
      v.vin +
      " · " +
      c.brand +
      " " +
      c.model +
      " · " +
      c.year +
      " · владельцев: " +
      owners,
    finding: "number",
  });
  ask("visit", "Когда можно посмотреть?", {
    text: "Сегодня у дома в Петербурге. Подъезжайте.",
    finding: "appointment",
    link: id,
  });
  const offer = price - 1000 * (10 + (c.npc % 6));
  ask(
    "deal",
    "Торг возможен?",
    (c.npc % 2 ? "При осмотре могу уступить до " : "Мой минимум сейчас ") +
      offer +
      " ₽.",
    { answer: id + ":tech", notAnswer: id + ":estimate" },
    { price: offer },
  );
  ask(
    "estimate",
    "Учтём смету ремонта в цене?",
    "Хорошо, тогда " + (offer - 5000) + " ₽.",
    { flag: "estimate:" + id },
    { price: offer - 5000 },
  );
  const ref = references[id];
  if (ref) {
    const [opening, follow] = ref.dialogue;
    const when = ref.requires
      ? { evidence: id + ":" + ref.requires }
      : { answer: id + ":tech" };
    ask("detail", ...opening, when);
    ask("follow", ...follow, { answer: id + ":detail" });
  }
  if (fault === "taxi")
    ask(
      "rollback",
      "В отчёте пробег больше. Почему?",
      "Старая приборка умерла ещё в парке, новую не настраивали.",
      { evidence: id + ":rollback" },
    );
}
export function populate({ cars, vehicles, reports, nodes }) {
  for (const { car, fault, market, tech } of scenarios) {
    const c = { ...car, advice: faults[fault][6] };
    const { vehicle, report } = technical(c, fault, market);
    cars.push(c);
    vehicles[c.id] = vehicle;
    reports[vehicle.vin] = report;
    dialogue(c, vehicle, tech, fault, nodes);
  }
}
