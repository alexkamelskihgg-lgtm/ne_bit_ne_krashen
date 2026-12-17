import game from "../data/game.json" with { type: "json" };
const key = "nebit.campaign";
export function initial() {
  return {
    schemaVersion: 1,
    cash: game.cash,
    minute: game.start,
    day: 1,
    reputation: game.reputation,
    capacity: game.capacity,
    garage: [],
    favorites: [],
  };
}
export function valid(s) {
  const between = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
  return (
    s?.schemaVersion === 1 &&
    between(s.cash, 0, Number.MAX_SAFE_INTEGER) &&
    between(s.minute, game.start, game.end) &&
    between(s.day, 1, game.days) &&
    between(s.reputation, 0, 100) &&
    between(s.capacity, 1, 100) &&
    Array.isArray(s.garage) &&
    s.garage.length <= s.capacity &&
    Array.isArray(s.favorites) &&
    s.favorites.every((id) => typeof id === "string")
  );
}
export function createStore(warn) {
  let state = initial();
  function save(next) {
    state = next;
    try {
      localStorage.setItem(key, JSON.stringify(state));
      warn("");
    } catch {
      warn(
        "Не удалось сохранить игру. Прогресс доступен только до перезагрузки.",
      );
    }
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) save(state);
    else {
      const data = JSON.parse(raw);
      if (!valid(data)) throw Error();
      state = data;
    }
  } catch {
    warn(
      "Сохранение недоступно или несовместимо. Загружены начальные параметры.",
    );
  }
  return {
    get state() {
      return state;
    },
    reset() {
      save(initial());
    },
    toggle(id) {
      const ids = state.favorites;
      save({
        ...state,
        favorites: ids.includes(id)
          ? ids.filter((i) => i !== id)
          : [...ids, id],
      });
    },
  };
}
