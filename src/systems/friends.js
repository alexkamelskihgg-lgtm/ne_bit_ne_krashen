import voices from "../data/voices.json" with { type: "json" };
import encounters from "../data/encounters.json" with { type: "json" };
import { cars, vehicles, active } from "./rotation.js";
import friends from "../data/friends.json" with { type: "json" };
import { now, stamp, pay, asking, car } from "./garage.js";
import { fact } from "./inspection.js";
export function flag(s, id) {
  if (!s.flags.includes(id)) s.flags.push(id);
}
export function send(s, who, text, link) {
  const c = (s.chats[who] ??= {
    node: "friend",
    history: [],
    pending: [],
    order: 0,
    unread: 0,
    attitude: 0,
  });
  c.history.push({ ...stamp(s), text, out: false, ...(link ? { link } : {}) });
  c.order = ++s.serial;
  c.unread++;
}
export function ready(s, w) {
  if (s.away?.[w] === s.day) return false;
  if (w === "dima") return s.day % 2 === 1 && s.minute >= 900;
  if (w === "dan") return s.minute <= 1050;
  return true;
}
function done(s, w, text) {
  const q = s.quests[w];
  if (q.status === "done") return;
  q.status = "done";
  flag(s, q.id + ":done");
  s.reputation = Math.min(100, s.reputation + (friends[w].reward || 0));
  send(s, w, text);
  if (Object.keys(friends).every((id) => s.quests[id]?.status === "done"))
    flag(s, "party");
}
export function updateFriends(s, type, id, value) {
  if (s.intro || s.ending) return;
  if (type === "order" && value.method === "printed") {
    s.print.stage = "used";
    done(s, "igor", "Село с первого раза? Фантастика. Сохраню модель.");
  }
  socialEvents(s, type, id, value);
  if (type === "load") {
    if (Object.keys(s.owned).length) flag(s, "firstCar");
    if (s.trades.some((t) => t.profit > 0)) flag(s, "firstProfit");
  }
  if (
    s.print &&
    s.print.stage !== "used" &&
    (s.owned[s.print.id].sold ||
      !s.owned[s.print.id].issues.some((i) => i.decorative))
  ) {
    delete s.print;
    send(
      s,
      "igor",
      "Накладка уже не нужна? Оставлю как образец. Пиши, если понадобится другая.",
    );
  }
  for (const [w, d] of Object.entries(friends)) {
    const q = s.quests[w];
    if (
      !q &&
      s.day >= d.day &&
      (!d.latest || s.day <= d.latest) &&
      (!d.below || s.cash < d.below) &&
      (!d.requiresPurchase || Object.keys(s.owned).length)
    ) {
      s.quests[w] = { id: d.id, status: "available", step: 0 };
      send(s, w, d.line);
    }
    if (
      d.latest &&
      s.day > d.latest &&
      !s.loan &&
      ["available", "active"].includes(q?.status)
    ) {
      q.status = "failed";
      send(s, w, "До конца месяца меньше недели, раздачу пропустим.");
    }
    if (q?.status === "active" && q.deadline && q.deadline < s.day) {
      q.status = "failed";
      send(s, w, "уже не надо все поменялось опять");
    }
  }
  if (type === "buy") {
    if (!s.flags.includes("firstCar")) {
      flag(s, "firstCar");
      send(
        s,
        "katya",
        "Ну как первая покупка? " +
          car(id).model +
          " радует? Скинь фотку, пока не продал!",
      );
    }
    if (s.cash < 70000)
      send(
        s,
        "katya",
        "Ого, почти всё в одной машине. Давай хоть на непредвиденное оставим?",
      );
    if (s.loan && !s.loan.id && !s.loan.paid) {
      s.loan.id = id;
      send(s, "vov", "Играем на " + car(id).model + ". Фиксирую раздачу.");
    }
  }
  if (type === "sell") {
    const sale = s.trades.at(-1),
      l = s.loan;
    if (l?.id === sale.id && !l.settled) {
      l.settled = true;
      const share = Math.floor(Math.max(0, sale.profit) * l.rate);
      if (share) pay(s, "share", -share, sale.id, "Доля инвестора");
      sale.expenses.other += share;
      sale.expenses.total += share;
      sale.profit -= share;
      s.owned[sale.id].sold = sale;
      send(
        s,
        "vov",
        share
          ? "Моя доля " + share + " ₽. Хороший банк!"
          : "Минус делить не будем. Доля нулевая.",
      );
      if (l.paid) done(s, "vov", "Расчёт закрыт. Хорошая игра.");
    }
    if (sale.profit < 0)
      send(
        s,
        "katya",
        "Жаль, что вышло в минус. Давай сегодня просто погуляем?",
      );
    if (sale.profit > 0 && !s.flags.includes("firstProfit")) {
      flag(s, "firstProfit");
      send(
        s,
        "katya",
        "Первая прибыль! Теперь ты официально человек, который терпеть не может перекупов и сам перекуп ❤️",
      );
    }
  }
  const l = s.loan;
  if (l && !l.paid && !l.late && s.day > l.due) {
    l.late = true;
    s.reputation = Math.max(0, s.reputation - 2);
    send(s, "vov", "Срок вышел. Давай без блефа. Нужна отсрочка?");
  }
  if (s.print && s.print.stage === "printing" && s.print.due <= now(s)) {
    s.print.stage = "ready";
    send(s, "igor", "Готово! Кромки зачистил, забирай.");
  }
  if (type === "order" && value.method === "dima") {
    if (car(id).domestic && !s.flags.includes("culture")) {
      flag(s, "culture");
      send(
        s,
        "dima",
        "Культурное обогащение. В Питер переехал, а в субботу опять отечественный автопром под окнами разбираю.",
      );
    }
    const lines = [
      "Ключ на десять нашёлся в холодильнике. Не спрашивай.",
      "Остался один болт. Шучу, это от табуретки.",
      "Чай будешь? Только кружка одна, по очереди.",
    ];
    const line = lines[s.manual % lines.length];
    if (s.quests.dima.status === "done") send(s, "dima", line);
    else done(s, "dima", line);
  }
}
export function extras(s, w) {
  const q = s.quests[w],
    a = [];
  if (!Object.hasOwn(friends, w) || s.away?.[w] === s.day) return a;
  const add = (id, text) => a.push({ id: "side-" + id, text });
  if (s.invite?.day === s.day && s.invite.who === w && s.minute <= 1200)
    add("evening", "Залечу на час · 60 мин");
  if (w === "katya" && s.valor === s.day) {
    add("play", "Го, я с вами");
    add("pass", "Не, сегодня без меня");
    add("laterGame", "В другой раз");
  }
  if (
    w === "igor" &&
    s.flags.includes("date") &&
    !s.flags.includes("askedDate")
  )
    add("date", "Погоди, что за 30 февраля?");
  if (!q) return a;
  if (q.status === "available") {
    add(
      "yes",
      {
        alex: "Что за заказ?",
        katya: "Давай помечтаем",
        vov: "Сколько на кону?",
        dima: "Договорились, заеду",
        rus: "Давай прототип",
        igor: "Что можешь напечатать?",
        dan: "Поехали вместе",
        shar: "Скину варианты",
      }[w],
    );
    add("no", "В этот раз без меня");
  }
  if (q.status !== "active" && !(w === "alex" && q.status === "done")) return a;
  switch (w) {
    case "rus":
      if (q.step === 1) add("fix", "Русик, я машины просил");
      else add("upgrade", "Добавишь историю цен и совпадения?");
      break;
    case "katya":
      add("love", "Себе хочу кейкар. Давно мечтаю");
      add("later", "Сначала разберусь с бизнесом");
      break;
    case "shar":
      if (q.step === 2) add("ok", "А что случилось?");
      break;
    case "alex":
      if (s.cash < 200000 && s.diplomas < 3 && s.minute <= 960)
        add("work", "Беру заказ · 5 ч, +20 000 ₽");
      break;
    case "vov":
      if (!s.loan) {
        if (s.day <= 23) add("deal", "Колл · 250 000 ₽, доля 25%, срок 7 дней");
        add("fold", "Пас, спасибо");
      } else if (!s.loan.paid) {
        if (s.cash >= 250000) add("return", "Вернуть 250 000 ₽");
        if (s.loan.late && !s.loan.extended && s.day <= 27)
          add("extend", "Нужны ещё три дня");
      }
      break;
    case "igor":
      if (!s.print && now(s) + 210 <= 30 * 720)
        for (const id of s.garage) {
          const d = s.owned[id].issues.find(
            (i) => i.decorative && s.checks[id].known?.[i.id],
          );
          if (d && s.cash >= 900 && !s.owned[id].ad && !s.owned[id].jobs.length)
            add("print:" + id, car(id).model + " · накладка за 900 ₽, 3 ч");
        }
      if (s.print?.stage === "ready") add("collect", "Забрать накладку");
      break;
  }
  return a;
}
export function sideReply(s, w, choice, advance) {
  const q = s.quests[w],
    key = choice.slice(5),
    say = (t) => send(s, w, t);
  if (["play", "pass", "laterGame"].includes(key)) {
    delete s.valor;
    if (key === "pass") {
      s.refusals = (s.refusals || 0) + 1;
      if (s.refusals >= 5) flag(s, "busy");
    }
    say(
      {
        play: "имба залетай мы ещё в лобби",
        pass: "хорошо хорошо мы с девочками тогда",
        laterGame: "ок напиши как освободишься",
      }[key],
    );
    return true;
  }
  if (key === "date") {
    flag(s, "askedDate");
    say(
      "Не знаю, о чём ты))) Лучше проверь примечания в двух свежих выписках.",
    );
    return true;
  }
  if (key === "no" || key === "fold") {
    q.status = "declined";
    say(
      w === "shar"
        ? "лан мб потом"
        : w === "rus"
          ? "ок братан"
          : w === "vov"
            ? "Базарски, пас так пас."
            : "Окей, без проблем.",
    );
    return true;
  }
  if (key === "yes") {
    q.status = "active";
    q.step = 1;
    if (friends[w].limit) q.deadline = s.day + friends[w].limit;
    say(
      {
        rus: "ща сделаю… оно почему то самокаты парсит. Глянь лог в Друзьях.",
        vov: "250 тысяч на следующую покупку. Через семь дней верни вклад. Четверть чистого плюса заберу при продаже. Минус — без доли.",
        dima: "Выбирай работу в гараже. По нечётным после 15:00, я как раз со смены.",
        dan: "Ща посмотрим вась. Зови с экрана осмотра до шести.",
        igor: "Только декор. Осмотри салон своей машины. Если нужна накладка — 900 ₽ и три часа.",
        shar: "жми предложить шарето в объявлении",
        alex: "Диплом на развес. Пять часов возни, и ты снова при деньгах.",
        katya: "Представь, что завтра можно просто сесть и поехать. На чём?",
      }[w],
    );
    if (w === "shar") say("только денег за меня не вздумай отдавать");
    if (w === "rus") {
      s.parser = 1;
      flag(s, "prototype");
    }
    return true;
  }
  switch (key) {
    case "evening":
      if (!advance(s, 60)) return false;
      delete s.invite;
      say("Спасибо за компанию! Завтра на связи.");
      break;
    case "fix":
      s.parser = 2;
      q.step = 2;
      say("надо было промпт поменять. теперь машины. проверь в Друзьях");
      break;
    case "upgrade":
      s.parser = 3;
      done(
        s,
        w,
        "Запоминаю цены и сверяю известные номера. Совпадение ещё ничего не доказывает.",
      );
      break;
    case "love":
      flag(s, "lovePlans");
      done(
        s,
        w,
        "Владик ну ты знаешь я кейкары не люблю)) себе бери если мечта а вместе давай что-нибудь стильное и побольше",
      );
      break;
    case "later":
      done(s, w, "Без спешки. Давай хотя бы кофе вместе?");
      break;
    case "deal":
      send(
        s,
        "katya",
        "Вдвоём с Вовчиком уже фонд? Только отложи на возврат, ладно?",
      );
      s.loan = { due: s.day + 7, rate: 0.25, principal: 250000 };
      pay(s, "loan", 250000, null, "Вклад Вовчика");
      say("Фишки на столе. Дедлайн — день " + s.loan.due + ".");
      break;
    case "extend":
      s.loan.extended = true;
      s.loan.due = s.day + 3;
      s.loan.late = false;
      say("Ещё три дня. Один раз.");
      break;
    case "return":
      if (!pay(s, "principal", -250000, null, "Возврат вклада")) return false;
      s.loan.paid = true;
      if (s.loan.id && !s.loan.settled)
        say("Тело вернул, жду расчёта по машине.");
      else if (!s.loan.id) {
        q.status = "declined";
        say("Вернул до сделки. Расходимся.");
      } else done(s, w, "Полный расчёт. Красиво сыграно.");
      break;
    case "collect":
      s.print.stage = "collected";
      say("Установить можно в гараже.");
      break;
    case "work":
      if (!advance(s, 300)) return false;
      s.diplomas++;
      pay(s, "income", 20000, null, "Диплом на развес");
      if (q.status === "done") say("Ещё один. С ап дипломс!");
      else done(s, w, "Дипломный легит-чек пройден. Деньги отправил.");
      break;
    case "ok":
      q.step = 4;
      say(
        "я на рестораны и выставки ползарплаты слил а она сказала найдет получше",
      );
      say("короче опять пишет вернемся к черному купе скинь еще раз");
      break;
    default:
      if (key.startsWith("print:")) {
        const id = key.split(":")[1];
        if (!pay(s, "other", -900, id, "Декоративная накладка")) return false;
        s.print = { id, due: now(s) + 180, stage: "printing" };
        say("Размеры подходят, запускаю печать.");
      } else return false;
  }
  return true;
}
export function assistance(s, type, id, advance) {
  if (type === "scooter" && s.parser === 1) {
    flag(s, "scooter");
    return true;
  }
  if (!car(id) || !active(s, car(id))) return false;
  if (type === "dan") {
    if (
      !s.checks[id]?.arrived ||
      !ready(s, "dan") ||
      !["active", "done"].includes(s.quests.dan?.status) ||
      s.checks[id].results.dan ||
      !advance(s, 30)
    )
      return false;
    const text =
      {
        passat: "Сверь пробег по датам. И на прогреве посмотри вентилятор.",
        focus: "Вась, проверь, как схватывает сцепление.",
        sera: "Вась, двери на холоде проверь, штука редкая.",
        rio: "На скорости послушай колёса.",
        mazda3: "Сверь номер прямо на машине.",
        corolla: "Глянь кромки арок, особенно изнутри.",
      }[car(id).base || id] ?? car(id).advice;
    fact(s, id, "dan", "Данич", text, "Предположение");
    if (s.quests.dan.status === "done") send(s, "dan", text);
    else done(s, "dan", text);
    return true;
  }
  if (type === "shar") {
    const q = s.quests.shar;
    if (q?.status !== "active") return false;
    send(s, "shar", "ща гляну", id);
    const coupe =
      car(id).body === "Купе" &&
      car(id).color === "Чёрный" &&
      asking(s, id) <= 850000;
    if (q.step === 1 && coupe) {
      q.step = 2;
      send(s, "shar", "хотя погоди там уже не актуал походу отмена");
    } else if (q.step === 4 && coupe) {
      q.step = 3;
      send(
        s,
        "shar",
        "да это она но теперь нужен седан до 600к нос у купе как мой после перелома",
      );
    } else if (
      q.step === 3 &&
      car(id).body === "Седан" &&
      asking(s, id) <= 600000
    ) {
      q.optional = asking(s, id) < 550000;
      done(s, "shar", "то что надо она правда уже уехала на метро");
    } else
      send(
        s,
        "shar",
        q.step === 2
          ? "погоди пока"
          : q.step === 3
            ? "седан до 600 помнишь"
            : "черное купе до 850к",
      );
    return true;
  }

  return false;
}

export function encounter(s) {
  if (s.day % 2 || s.encounters.some((e) => e.day === s.day)) return;
  const rare = cars.find((c) => c.from && c.base === "sera" && active(s, c));
  const possible = encounters.filter(
    (e) =>
      s.day >= e.day &&
      !s.encounters.some((old) => old.id === e.id) &&
      (!e.rare || rare) &&
      (!e.parser || s.parser) &&
      (!e.low || (s.cash < 200000 && s.diplomas < 3)),
  );
  if (!possible.length) return;
  const e = possible[Math.floor(Math.random() * possible.length)];
  const lot = e.rare ? rare : car("lot" + s.day);
  s.encounters.push({ id: e.id, day: s.day, title: e.title });
  if (e.away) s.away[e.who] = s.day;
  if (e.invite) s.invite = { day: s.day, who: e.who };
  if (e.discount) {
    s.prices[lot.id] = lot.price - e.discount;
    s.market[lot.id].history.push({ day: s.day, price: s.prices[lot.id] });
  }
  send(s, e.who, e.text, e.link || e.discount || e.rare ? lot.id : null);
}
function socialEvents(s, type, id, value) {
  if (type === "nextDay") {
    if (s.day % 4 === 0) {
      s.valor = s.day;
      send(
        s,
        "katya",
        [
          "Владик, го в Валорант? мы с девочками собираемся",
          "го в валорант нам пятого не хватает",
          "Владик ты как на катку в валорант?",
        ][(s.day / 4) % 3],
      );
    }
    if (s.day >= 8 && s.parser >= 2 && !s.mmrDay) {
      s.mmrDay = s.day;
      send(
        s,
        "rus",
        "пацанячий апдейт на сутки. выдал тачкам ммр по приколу, цену не трогал",
      );
    }
    if (s.day === 21 && s.parser === 3)
      send(
        s,
        "rus",
        "братан на фотке в отражении мой волосатый лифчик. цензуру в следующий патч",
      );
    if (
      s.day >= 10 &&
      s.quests.igor?.status !== "declined" &&
      !s.flags.includes("date")
    ) {
      flag(s, "date");
      send(
        s,
        "igor",
        "Так, я посмотрел модель. До 30 февраля принтер свободен.",
      );
    }
  }
  const intent =
    type === "buy"
      ? "buy"
      : type === "sell"
        ? s.trades.at(-1).profit > 0
          ? "profit"
          : s.trades.at(-1).profit < 0
            ? "loss"
            : null
        : type === "order"
          ? "repair"
          : type === "inspect" && value.key === "report"
            ? "report"
            : null;
  if (!intent || s.commentDay === s.day) return;
  const pool = Object.keys(voices).filter(
    (w) =>
      s.chats[w] &&
      s.quests[w]?.status !== "declined" &&
      s.away[w] !== s.day &&
      !(w === "rus" && !s.parser) &&
      !(w === "shar" && s.quests.shar?.status === "active"),
  );
  if (!pool.length) return;
  s.comments ??= {};
  const count = s.comments[intent] ?? 0;
  const w = pool
    .slice(count % pool.length)
    .concat(pool.slice(0, count % pool.length))
    .find((k) => (s.comments[k + intent] ?? 0) < voices[k][intent].length);
  if (!w) return;
  const index = s.comments[w + intent] ?? 0;
  send(s, w, voices[w][intent][index]);
  s.comments[intent] = count + 1;
  s.comments[w + intent] = index + 1;
  s.commentDay = s.day;
}
export function fairDocument(s, who, item) {
  if (
    !car(who) ||
    !item.document ||
    !s.flags.includes("askedDate") ||
    s.flags.includes("fair") ||
    s.flags.includes("ticket:" + who)
  )
    return;
  flag(s, "ticket:" + who);
  const n = s.flags.filter((x) => x.startsWith("ticket:")).length;
  item.document +=
    n === 1
      ? " · Грузовая отметка: декорации для Ярмарки слонов"
      : " · Пункт разгрузки: Сибирь, река Секси";
  if (n === 2) {
    flag(s, "fair");
    send(s, "igor", "Только никому про это не говори)))");
    s.chats.igor.history.at(-1).document =
      "Персональное приглашение • Элитная Ярмарка слонов • Сибирь, река Секси • 30 февраля";
  }
}
