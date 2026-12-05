const uz = {
  newChat: "Yangi suhbat",
  history: "Suhbatlar",
  welcome: "Nima tayyorlab beray? Oʻz soʻzingiz bilan yozing yoki xizmatni tanlang.",
  placeholder: "Xabar yozing…",
  send: "Yuborish",
  next: "Tanlash",
  default: "Standartini qoldirish",
  confirm: "Tasdiqlash",
  cancel: "Bekor qilish",
  openJob: "Ishni ochish",
  delete: "Suhbatni oʻchirish",
  samples: ["Biologiyadan referat", "Fizikadan 10 sahifalik taqdimot"],
};

export type AssistantStrings = typeof uz;

const ru: AssistantStrings = {
  newChat: "Новый чат",
  history: "Чаты",
  welcome: "Что подготовить? Напишите своими словами или выберите услугу.",
  placeholder: "Напишите сообщение…",
  send: "Отправить",
  next: "Выбрать",
  default: "Оставить по умолчанию",
  confirm: "Подтвердить",
  cancel: "Отменить",
  openJob: "Открыть работу",
  delete: "Удалить чат",
  samples: ["Реферат по биологии", "Презентация по физике на 10 слайдов"],
};

const en: AssistantStrings = {
  newChat: "New chat",
  history: "Chats",
  welcome: "What shall I make? Tell me in your own words or pick a service.",
  placeholder: "Write a message…",
  send: "Send",
  next: "Choose",
  default: "Keep the default",
  confirm: "Confirm",
  cancel: "Cancel",
  openJob: "Open the work",
  delete: "Delete chat",
  samples: ["A biology report", "A 10 slide physics presentation"],
};

export const assistant = { uz, ru, en };
