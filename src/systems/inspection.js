import { pay } from "./garage.js";
import vehicles from "../data/vehicles.json" with { type: "json" };
import reports from "../data/reports.json" with { type: "json" };
import cars from "../data/cars.json" with { type: "json" };
import balance from "../data/balance.json" with { type: "json" };
import game from "../data/game.json" with { type: "json" };

export const zones = {
  front: "Передняя часть",
  engine: "Двигатель",
  left: "Левая сторона",
  right: "Правая сторона",
  cabin: "Салон",
  trunk: "Багажник",
  rear: "Задняя часть",
  wheels: "Колёса и подвеска",
  docs: "Документы и маркировки",
};
export const tools = {
  suspension: "Проверка подвески",
  paint: "Толщиномер",
  docs: zones.docs,
  start: "Запуск двигателя",
  scan: "Электроника · SlayScan",
  drive: "Тест-драйв",
  service: "Диагностика в сервисе",
};
function flag(s, name) {
  if (!s.flags.includes(name)) s.flags.push(name);
}
const confirmed = "Факт";
export function file(s, id) {
  return (
    s.checks[id] ?? { numbers: [], results: {}, notes: [], arrived: false }
  );
}
function record(s, id) {
  return (s.checks[id] ??= file(s, id));
}
export function fact(
  s,
  id,
  key,
  source,
  text,
  certainty = confirmed,
  related = [],
) {
  const f = record(s, id);
  if (f.results[key]) return;
  const uid = id + ":" + key;
  f.results[key] = {
    id: uid,
    car: id,
    source,
    type: key,
    text,
    certainty,
    related,
    day: s.day,
    minute: s.minute,
  };
  s.evidence.push(uid);
}
function identify(s, id, code) {
  const f = record(s, id);
  if (!f.numbers.includes(code)) f.numbers.push(code);
  if (f.numbers.length > 1) flag(s, "mismatch");
  if (f.numbers.length > 1)
    fact(
      s,
      id,
      "mismatch",
      "Сверка номеров",
      "Маркировка отличается от номера в переписке.",
      confirmed,
      ["number", "docs"],
    );
}
export function receive(s, id, m) {
  const v = vehicles[id];
  if (!Object.hasOwn(vehicles, id)) return;
  if (m.document)
    fact(
      s,
      id,
      "attachment-" + s.chats[id].history.length,
      "Документ из чата",
      m.document,
    );
  if (m.finding === "number") identify(s, id, v.given || v.vin);
  if (m.finding)
    fact(
      s,
      id,
      m.finding,
      "Переписка",
      m.text + (m.document ? " · " + m.document : ""),
    );
}
export function quote(s, id, key, code) {
  const v = vehicles[id],
    f = file(s, id);
  let minutes = 0,
    cost = 0,
    error = "";
  if (!Object.hasOwn(vehicles, id) || s.intro || s.ending)
    return { error: "Действие недоступно" };
  if (s.owned[id]?.sold || s.owned[id]?.jobs.length)
    return { error: "Машина недоступна" };
  if (key === "report") {
    if (!f.numbers.includes(code) || !Object.hasOwn(reports, code))
      error = "Нужен полный идентификатор";
    else if (s.reports[code]) error = "Уже оплачено";
    ({ minutes, cost } = balance.report);
  } else if (key === "travel") {
    if (!f.results.appointment || f.arrived || s.owned[id])
      error = "Согласуйте встречу в чате";
    minutes = balance.travel[cars.find((c) => c.id === id).city];
  } else {
    if (
      !f.arrived ||
      (!Object.hasOwn(tools, key) && !Object.hasOwn(zones, key))
    )
      error = "Сначала приезжайте на осмотр";
    if (key === "service") {
      ({ minutes, cost } = balance.service);
    } else
      minutes = Object.hasOwn(balance, key) ? balance[key] : balance.visual;
  }
  if (Object.hasOwn(f.results, key)) error = "Результат сохранён";
  if (!error && s.cash < cost) error = "Недостаточно денег";
  const tooLate = !error && s.minute + minutes > game.end;
  if (tooLate) error = "Не хватит времени до 21:00";
  return {
    minutes,
    cost,
    error,
    tomorrow: tooLate && s.day < game.days,
  };
}

function history(s, id, code, c) {
  const r = reports[code];
  s.reports[code] = structuredClone(r);
  const source = "небит.Отчёт · " + code;
  fact(
    s,
    id,
    "report-" + code,
    source,
    r.owners +
      " в истории регистраций. " +
      (r.accident || "ДТП в базе не найдены."),
  );
  if (r.accident)
    fact(s, id, "crash", source, r.accident, confirmed, ["Объявление", code]);
  const peak = Math.max(...Object.values(r.mileage));
  if (peak > c.mileage)
    fact(
      s,
      id,
      "rollback",
      source,
      "В истории " + peak + " км, в объявлении " + c.mileage + " км.",
      confirmed,
      [code, "Объявление"],
    );
  if (r.owners !== c.owners)
    fact(
      s,
      id,
      "owners-" + code,
      source,
      "В отчёте владельцев: " + r.owners + ", заявлено: " + c.owners,
      confirmed,
      [code, "Объявление"],
    );
  fact(
    s,
    id,
    "legal-" + code,
    source,
    "Ограничения: " + r.restrictions + " · " + r.wanted,
  );
}

export function documents(c) {
  const v = vehicles[c.id];
  return [
    [
      "ЭПТС",
      v.vin,
      c.brand +
        " " +
        c.model +
        " · " +
        c.year +
        " г. · Владельцев: " +
        v.actualOwners,
    ],
    [
      "СТС",
      v.vin,
      "Учёт с " + reports[v.vin].registrations.at(-1) + " г. · " + c.body,
    ],
    [
      "Заказ-наряд",
      v.vin,
      "10.2026 · " +
        v.service +
        " · " +
        Object.values(reports[v.vin].mileage).at(-1) +
        " км",
    ],
    ["Акт ремонта", v.vin, v.repair],
  ];
}

export function inspect(s, id, { key, code }, advance) {
  if (!Object.hasOwn(vehicles, id) || s.ending || s.intro || s.owned[id]?.sold)
    return false;
  const f = file(s, id);
  if (key === "note") {
    if (!Object.hasOwn(f.results, code)) return false;
    if (f.notes.includes(code)) f.notes = f.notes.filter((n) => n !== code);
    else f.notes.push(code);
    return true;
  }
  if (key === "leave") {
    if (!f.arrived) return false;
    if (s.owned[id]) return true;
    f.arrived = false;
    return true;
  }
  const { error, cost, minutes } = quote(s, id, key, code);
  if (error) return false;
  const base = vehicles[id],
    after = s.owned[id]?.after || {};
  const v = {
    ...base,
    visual: { ...base.visual, ...after },
    drive: after.drive ?? base.drive,
    suspension: after.suspension ?? base.suspension,
    scan: after.scan
      ? {
          ...base.scan,
          temp: [83, 87, 89, 91, 89],
          fan: "Включение в штатном режиме",
          codes: [],
          conditional: false,
          condition: "Контроль после ремонта",
          rpm: [980, 890, 840, 810, 800],
        }
      : base.scan,
  };
  const c = cars.find((a) => a.id === id);
  if (key === "service" && v.refuses && !s.owned[id]) {
    flag(s, "serviceRefused:" + id);
    fact(
      s,
      id,
      key,
      tools[key],
      "Продавец не согласился ехать в сервис. Деньги и время не списаны. Причина отказа неизвестна.",
    );
    return true;
  }
  if (
    cost &&
    !pay(
      s,
      key,
      -cost,
      id,
      key === "report" ? "небит.Отчёт · " + code : "Диагностика",
    )
  )
    return false;
  if (minutes && !advance(s, minutes)) return false;
  if (key === "travel") {
    f.arrived = true;
    return true;
  }
  if (key === "report") {
    history(s, id, code, c);
    return true;
  }
  const title = tools[key] || zones[key];
  const issues = (s.owned[id]?.issues ?? v.issues).filter((d) =>
    d.methods.includes(key),
  );
  let text = v.visual[key],
    certainty = confirmed;
  switch (key) {
    case "suspension":
      text = v.suspension;
      break;
    case "docs":
      identify(s, id, v.vin);
      text = "Маркировка кузова: " + v.vin;
      f.papers = documents(c);
      f.papers.forEach(([name, vin, info], i) =>
        fact(s, id, "paper" + i, name, vin + " · " + info),
      );
      break;
    case "paint":
      text = [
        "Капот",
        "Левая дверь",
        "Правая дверь",
        c.body === "Седан" ? "Крышка багажника" : "Заднее крыло",
      ]
        .map((part, i) => part + " — " + v.paint[i] + " мкм")
        .join(" · ");
      if (Math.max(...v.paint) > 200)
        fact(
          s,
          id,
          "repaint",
          title,
          "Возможна повторная окраска. Причина неизвестна.",
          "Предположение",
          ["paint"],
        );
      break;
    case "drive":
      text = v.drive;
      certainty = "Косвенный признак";
      break;
    case "start":
      text = v.scan.codes.some((c) => c.startsWith("P0302"))
        ? "Обороты плавают, мотор вздрагивает."
        : "Запуск с первого раза, холостой ход ровный.";
      break;
    case "scan":
      f.scan = structuredClone(v.scan);
      if (v.scan.conditional) flag(s, "conditional");
      for (const code of v.scan.codes) {
        const fault = code.split(" ")[0];
        if (!s.scanFaults.includes(fault)) s.scanFaults.push(fault);
      }
      text =
        (v.scan.codes.join(" · ") || "Активных ошибок нет") +
        " · " +
        v.scan.temp.at(-1) +
        " °C · Вентилятор: " +
        v.scan.fan;
      break;
    case "service":
      text =
        "Предварительная смета: " +
        issues.reduce((n, d) => n + d.cost, 0) +
        " ₽";
      break;
    default:
      if (issues.length) text = issues[0].severity + ". " + text;
      else if (key === "cabin" || key === "engine" || key === "wheels") {
        certainty = "Косвенный признак";
      }
  }
  fact(s, id, key, title, text, certainty);
  if (key === "service") {
    if (issues.length) flag(s, "estimate:" + id);
  }
  for (const d of issues) {
    if (d.contradicts) flag(s, "contradiction");
    f.known ??= {};
    f.known[d.id] = {
      description: d.description,
      severity: d.severity,
      cost: key === "service" ? d.cost : (f.known[d.id]?.cost ?? null),
    };
    if (!s.defects.includes(d.id)) s.defects.push(d.id);
    if (key === "service")
      fact(
        s,
        id,
        d.id,
        title,
        d.description + " · " + d.severity + " · " + d.cost + " ₽",
      );
  }
  return true;
}
