/** Hujjatning oʻzgarmas yozuvlari. Boshqa tillarda ularni AI mundarija bilan birga qaytaradi. */
export interface FixedLabels {
  referat: string;
  independent: string;
  subjectLine: (subject: string) => string;
  topic: string;
  preparedBy: string;
  acceptedBy: string;
  contents: string;
  introduction: string;
  conclusion: string;
  references: string;
}

const uz: FixedLabels = {
  referat: "Referat",
  independent: "Mustaqil ish",
  subjectLine: (s) => `«${s}» fanidan`,
  topic: "Mavzu",
  preparedBy: "Tayyorladi",
  acceptedBy: "Qabul qildi",
  contents: "Mundarija",
  introduction: "Kirish",
  conclusion: "Xulosa",
  references: "Foydalanilgan adabiyotlar",
};

export const FIXED_LABELS: Record<string, FixedLabels> = {
  uz,
  "uz-new": uz,
  "uz-cyrl": {
    referat: "Реферат",
    independent: "Мустақил иш",
    subjectLine: (s) => `«${s}» фанидан`,
    topic: "Мавзу",
    preparedBy: "Тайёрлади",
    acceptedBy: "Қабул қилди",
    contents: "Мундарижа",
    introduction: "Кириш",
    conclusion: "Хулоса",
    references: "Фойдаланилган адабиётлар",
  },
  ru: {
    referat: "Реферат",
    independent: "Самостоятельная работа",
    subjectLine: (s) => `по предмету «${s}»`,
    topic: "Тема",
    preparedBy: "Выполнил(а)",
    acceptedBy: "Принял(а)",
    contents: "Содержание",
    introduction: "Введение",
    conclusion: "Заключение",
    references: "Список литературы",
  },
  en: {
    referat: "Report",
    independent: "Independent study",
    subjectLine: (s) => `Subject: ${s}`,
    topic: "Topic",
    preparedBy: "Prepared by",
    acceptedBy: "Reviewed by",
    contents: "Contents",
    introduction: "Introduction",
    conclusion: "Conclusion",
    references: "References",
  },
};
