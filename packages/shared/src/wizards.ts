import { PREMIUM_THEMES } from "./templates.js";
import { l } from "./locale.js";
import type { ServiceId } from "./services.js";
import type { StepOption, WizardConfig, WizardStep } from "./wizard.js";

const option = (value: string, uz: string, ru: string, en: string, extra?: Partial<StepOption>): StepOption => ({
  value,
  label: l(uz, ru, en),
  ...extra,
});

const language: WizardStep = {
  id: "language",
  type: "languages",
  title: l("Qaysi tilda yozilsin?", "На каком языке писать?", "Which language should it be written in?"),
  label: l("Til", "Язык", "Language"),
  default: "uz",
};

const topic: WizardStep = {
  id: "topic",
  type: "text",
  title: l("Mavzu nima?", "Какая тема?", "What is the topic?"),
  label: l("Mavzu", "Тема", "Topic"),
  placeholder: l("Masalan: Orol dengizining qurishi", "Например: высыхание Аральского моря", "E.g. the drying of the Aral Sea"),
  minLength: 3,
  maxLength: 200,
};

const text = (id: string, title: [string, string, string], label: [string, string, string], extra?: Partial<WizardStep>): WizardStep => ({
  id,
  type: "text",
  title: l(...title),
  label: l(...label),
  maxLength: 150,
  ...extra,
});

/** Titulga "Tayyorladi:" qatoriga yoziladigan ism. */
const author = text("author", ["Tayyorlovchi (sizning ismingiz)", "Кто подготовил (ваше имя)", "Prepared by (your name)"], ["Tayyorlovchi", "Подготовил", "Prepared by"], {
  optional: true,
  personName: true,
  fromProfile: true,
  ask: l("Ismingiz nima? (titulga yoziladi)", "Как вас зовут? (будет на титуле)", "What is your name? (printed on the title page)"),
  hint: l("Titulga yoziladi. Boʻsh qoldirilsa, bu qator chiqmaydi.", "Печатается на титуле. Если оставить пустым, строки не будет.", "Printed on the title page. Leave empty to omit the line."),
  placeholder: l("Ism va familiya", "Имя и фамилия", "Full name"),
});

const teacher = text("teacher", ["Oʻqituvchi ism-sharifi", "ФИО преподавателя", "Teacher's full name"], ["Oʻqituvchi", "Преподаватель", "Teacher"], {
  optional: true,
  personName: true,
  ask: l(
    "Oʻqituvchi ism-sharifi? (ixtiyoriy, oʻtkazib yuborish mumkin)",
    "ФИО преподавателя? (необязательно, можно пропустить)",
    "Teacher's full name? (optional, you can skip)",
  ),
});

const planSteps: WizardStep[] = [
  {
    id: "planMode",
    type: "choice",
    title: l("Rejani kim tuzadi?", "Кто составит план?", "Who writes the outline?"),
    label: l("Reja", "План", "Outline"),
    default: "ai",
    options: [
      option("ai", "AI tuzsin", "Пусть составит ИИ", "Let AI write it", { hint: l("Mavzuga mos reja avtomatik tuziladi", "План составится по теме автоматически", "Built automatically from the topic") }),
      option("manual", "Oʻzim yozaman", "Напишу сам", "I will write it", { hint: l("Oʻqituvchi bergan reja boʻlsa", "Если план дал преподаватель", "If your teacher gave you one") }),
    ],
  },
  {
    id: "planText",
    type: "textarea",
    title: l("Rejani yozing", "Напишите план", "Write the outline"),
    label: l("Reja matni", "Пункты плана", "Outline text"),
    hint: l("Har bir bandni yangi qatorda yozing", "Каждый пункт с новой строки", "One item per line"),
    showIf: { field: "planMode", equals: "manual" },
    minLength: 5,
    maxLength: 1500,
  },
];

export const essayWizard: WizardConfig = {
  service: "essay",
  steps: [
    {
      id: "type",
      type: "choice",
      title: l("Qanday insho kerak?", "Какое эссе нужно?", "What kind of essay?"),
      label: l("Insho turi", "Тип эссе", "Essay type"),
      options: [
        option("school", "Maktab / OTM", "Школа / вуз", "School / university"),
        option("exam", "IELTS / SAT", "IELTS / SAT", "IELTS / SAT"),
        option("argumentative", "Argumentativ", "Аргументативное", "Argumentative"),
        option("creative", "Ijodiy", "Творческое", "Creative"),
        option("free", "Erkin", "Свободное", "Free form"),
        option("literary", "Adabiy", "Литературное", "Literary"),
      ],
    },
    language,
    { ...topic, suggest: true },
    {
      id: "words",
      type: "slider",
      title: l("Necha soʻz boʻlsin?", "Сколько слов?", "How many words?"),
      label: l("Hajmi", "Объём", "Length"),
      min: 200,
      max: 2000,
      step: 50,
      default: 500,
      unit: l("soʻz", "слов", "words"),
    },
    {
      id: "experience",
      type: "textarea",
      title: l("Shaxsiy tajriba qoʻshamizmi?", "Добавить личный опыт?", "Add a personal experience?"),
      label: l("Shaxsiy tajriba", "Личный опыт", "Personal experience"),
      hint: l("Boshingizdan oʻtgan voqeani qisqa yozing, insho jonliroq chiqadi", "Кратко опишите случай из жизни — эссе станет живее", "A short story from your life makes the essay livelier"),
      optional: true,
      maxLength: 1000,
    },
    author,
    {
      id: "level",
      type: "choice",
      title: l("Til darajasi qanday boʻlsin?", "Какой уровень сложности?", "How advanced should it be?"),
      label: l("Daraja", "Уровень", "Level"),
      default: "medium",
      options: [
        option("easy", "Oson", "Простой", "Easy"),
        option("medium", "Oʻrtacha", "Средний", "Medium"),
        option("hard", "Qiyin", "Сложный", "Hard"),
      ],
    },
    { id: "summary", type: "summary", title: l("Hammasi toʻgʻrimi?", "Всё верно?", "Is everything right?"), label: l("Xulosa", "Итог", "Summary") },
  ],
};

/** Taqdimotda reja: standart "Rejasiz" (reja slaydi yoʻq, tuzilmani AI belgilaydi). */
const presentationPlanSteps: WizardStep[] = [
  {
    ...planSteps[0]!,
    default: "none",
    options: [
      option("ai", "🤖 AI tuzsin", "🤖 Пусть составит ИИ", "🤖 Let AI write it", { hint: l("Mavzuga mos reja tuziladi va reja slaydi qoʻshiladi", "План составится по теме, будет слайд с планом", "An outline is built and added as a slide") }),
      option("manual", "✍️ Oʻzim yozaman", "✍️ Напишу сам", "✍️ I will write it", { hint: l("Oʻqituvchi bergan reja boʻlsa", "Если план дал преподаватель", "If your teacher gave you one") }),
      option("none", "⏭ Rejasiz", "⏭ Без плана", "⏭ No outline", { hint: l("Reja slaydisiz; tuzilmani AI oʻzi belgilaydi", "Без слайда с планом; структуру выберет ИИ", "No outline slide; AI decides the structure") }),
    ],
  },
  planSteps[1]!,
];

export const presentationWizard: WizardConfig = {
  service: "presentation",
  steps: [
    language,
    topic,
    {
      id: "refine",
      type: "choice",
      title: l("AI mavzuni aniqlashtirsinmi?", "Уточнить тему с помощью ИИ?", "Should AI sharpen the topic?"),
      label: l("AI aniqlashtirish", "Уточнение ИИ", "AI refinement"),
      default: "yes",
      refines: "topic",
      options: [option("yes", "Ha, taklif bersin", "Да, предложить", "Yes, suggest one"), option("no", "Yoʻq, shundayligicha", "Нет, оставить как есть", "No, keep it")],
    },
    text("subject", ["Qaysi fan uchun?", "По какому предмету?", "Which subject?"], ["Fan", "Предмет", "Subject"], {
      optional: true,
      placeholder: l("Masalan: Biologiya", "Например: биология", "E.g. Biology"),
    }),
    author,
    teacher,
    ...presentationPlanSteps,
    {
      id: "tier",
      type: "choice",
      title: l("Sifat darajasini tanlang", "Выберите уровень качества", "Choose the quality level"),
      label: l("Daraja", "Тариф", "Tier"),
      default: "standard",
      options: [
        option("standard", "Standart", "Стандарт", "Standard", {
          priceKey: "price.presentation.standard",
          features: [
            l("8 xil dizayn shabloni", "8 шаблонов дизайна", "8 design templates"),
            l("AI matni va rasmlari (har 2–3 slaydga bitta rasm)", "Текст ИИ и фото (одно на 2–3 слайда)", "AI text and photos (one per 2–3 slides)"),
            l("Asosiy slayd turlari: reja, roʻyxat, ikki ustun, raqamlar", "Базовые слайды: план, список, две колонки, цифры", "Core slides: outline, list, two columns, numbers"),
            l("Bonus balans bilan toʻlash mumkin", "Можно оплатить бонусами", "Bonus balance accepted"),
          ],
        }),
        option("premium", "Premium", "Премиум", "Premium", {
          priceKey: "price.presentation.premium",
          features: [
            l(`${PREMIUM_THEMES.length} ta alohida Premium shablon`, `${PREMIUM_THEMES.length} эксклюзивных Premium-шаблонов`, `${PREMIUM_THEMES.length} exclusive Premium templates`),
            l("Yangi slaydlar: vaqt chizigʻi, taqqoslash jadvali, iqtibos, jarayon bosqichlari", "Новые слайды: таймлайн, таблица сравнения, цитата, этапы процесса", "New slides: timeline, comparison table, quote, process steps"),
            l("Deyarli har slaydda rasm", "Фото почти на каждом слайде", "A photo on almost every slide"),
            l("Batafsil matn va ma'ruzachi izohlari", "Подробный текст и заметки докладчика", "Detailed text and speaker notes"),
            l("Faqat asosiy balansdan (bonus ishlamaydi)", "Только с основного баланса (бонусы не действуют)", "Paid balance only (bonus not accepted)"),
          ],
        }),
      ],
    },
    {
      id: "chapters",
      showIf: { field: "planMode", equals: "ai" },
      type: "slider",
      title: l("Nechta bob boʻlsin?", "Сколько разделов?", "How many chapters?"),
      label: l("Boblar soni", "Разделов", "Chapters"),
      min: 2,
      max: 8,
      step: 1,
      default: 4,
      unit: l("bob", "разд.", "chapters"),
    },
    {
      id: "density",
      type: "choice",
      title: l("Slaydlarda matn qancha boʻlsin?", "Сколько текста на слайдах?", "How much text per slide?"),
      label: l("Matn hajmi", "Объём текста", "Text amount"),
      default: "short",
      options: [
        option("veryShort", "Juda qisqa", "Очень кратко", "Very short"),
        option("short", "Qisqa", "Кратко", "Short"),
        option("detailed", "Batafsil", "Подробно", "Detailed"),
        option("veryDetailed", "Juda batafsil", "Очень подробно", "Very detailed"),
      ],
    },
    {
      id: "template",
      type: "templates",
      templates: "presentation",
      title: l("Dizaynni tanlang", "Выберите дизайн", "Pick a design"),
      label: l("Dizayn", "Дизайн", "Design"),
      default: "random",
      showIf: { field: "tier", equals: "standard" },
    },
    {
      id: "premiumTemplate",
      type: "templates",
      templates: "premium",
      title: l("Premium shablonni tanlang", "Выберите Premium-шаблон", "Pick a Premium template"),
      label: l("Premium shablon", "Premium-шаблон", "Premium template"),
      default: "random",
      showIf: { field: "tier", equals: "premium" },
    },
    {
      id: "slides",
      type: "slider",
      title: l("Necha sahifa boʻlsin?", "Сколько слайдов?", "How many slides?"),
      label: l("Sahifalar", "Слайдов", "Slides"),
      min: 8,
      max: 30,
      step: 1,
      default: 12,
      unit: l("sahifa", "слайдов", "slides"),
    },
    { id: "summary", type: "summary", title: l("Hammasi toʻgʻrimi?", "Всё верно?", "Is everything right?"), label: l("Xulosa", "Итог", "Summary") },
  ],
};

const referatSteps: WizardStep[] = [
  language,
  text("institution", ["Oʻquv muassasasi nomi?", "Название учебного заведения?", "Name of your institution?"], ["Muassasa", "Учебное заведение", "Institution"], {
    placeholder: l("Masalan: Toshkent davlat pedagogika universiteti", "Например: Ташкентский педагогический университет", "E.g. Tashkent State Pedagogical University"),
    minLength: 3,
    maxLength: 200,
  }),
  text("ministry", ["Vazirlik qatori", "Строка министерства", "Ministry line"], ["Vazirlik", "Министерство", "Ministry"], {
    hint: l("Titul varagʻining eng yuqorisida turadi. Kerak boʻlmasa oʻchiring.", "Стоит в самом верху титульного листа. Можно удалить.", "Printed at the top of the title page. Clear it if not needed."),
    optional: true,
    maxLength: 200,
    default: "Oʻzbekiston Respublikasi Oliy taʼlim, fan va innovatsiyalar vazirligi",
  }),
  text("subject", ["Qaysi fandan?", "По какому предмету?", "Which subject?"], ["Fan", "Предмет", "Subject"], {
    placeholder: l("Masalan: Ekologiya", "Например: экология", "E.g. Ecology"),
    minLength: 2,
  }),
  { ...topic, suggest: true },
  author,
  teacher,
  text("city", ["Qaysi shahar?", "Какой город?", "Which city?"], ["Shahar", "Город", "City"], { default: "Toshkent", maxLength: 60 }),
  {
    id: "pages",
    type: "slider",
    title: l("Necha bet boʻlsin?", "Сколько страниц?", "How many pages?"),
    label: l("Hajmi", "Объём", "Length"),
    min: 5,
    max: 40,
    step: 1,
    default: 15,
    unit: l("bet", "стр.", "pages"),
  },
  ...planSteps,
  {
    id: "sources",
    type: "file",
    title: l("Manba fayllaringiz bormi?", "Есть файлы-источники?", "Do you have source files?"),
    label: l("Manbalar", "Источники", "Sources"),
    hint: l("PDF, DOCX yoki TXT. 5 tagacha, har biri 20 MB gacha.", "PDF, DOCX или TXT. До 5 файлов по 20 МБ.", "PDF, DOCX or TXT. Up to 5 files, 20 MB each."),
    optional: true,
    maxFiles: 5,
    maxSizeMb: 20,
    accept: [".pdf", ".docx", ".txt"],
  },
  {
    id: "template",
    type: "templates",
    templates: "document",
    title: l("Hujjat shablonini tanlang", "Выберите шаблон документа", "Pick a document template"),
    label: l("Shablon", "Шаблон", "Template"),
    default: "classic",
  },
  { id: "summary", type: "summary", title: l("Hammasi toʻgʻrimi?", "Всё верно?", "Is everything right?"), label: l("Xulosa", "Итог", "Summary") },
];

export const SUMMARY_MAX_MB = 10;
export const SUMMARY_TEXT_MAX = 60_000;

export const summaryWizard: WizardConfig = {
  service: "summary",
  steps: [
    {
      id: "source",
      type: "choice",
      title: l("Konspekt nimadan tuzilsin?", "Из чего составить конспект?", "What should the notes be made from?"),
      label: l("Manba", "Источник", "Source"),
      default: "file",
      options: [
        option("file", "Fayl yuklayman", "Загружу файл", "Upload a file", { hint: l("PDF, DOCX yoki TXT", "PDF, DOCX или TXT", "PDF, DOCX or TXT") }),
        option("text", "Matnni oʻzim tashlayman", "Вставлю текст", "Paste the text"),
      ],
    },
    {
      id: "file",
      type: "file",
      title: l("Faylni yuklang", "Загрузите файл", "Upload the file"),
      label: l("Fayl", "Файл", "File"),
      hint: l("PDF, DOCX yoki TXT, 10 MB gacha. Skanerlangan (rasmli) PDF ishlamaydi.", "PDF, DOCX или TXT, до 10 МБ. Сканированные PDF не подходят.", "PDF, DOCX or TXT, up to 10 MB. Scanned PDFs are not supported."),
      showIf: { field: "source", equals: "file" },
      maxFiles: 1,
      maxSizeMb: SUMMARY_MAX_MB,
      accept: [".pdf", ".docx", ".txt"],
      rejectWarnings: true,
    },
    {
      id: "text",
      type: "textarea",
      title: l("Matnni shu yerga tashlang", "Вставьте текст сюда", "Paste the text here"),
      label: l("Matn", "Текст", "Text"),
      hint: l("Kamida 200 belgi.", "Не менее 200 символов.", "At least 200 characters."),
      showIf: { field: "source", equals: "text" },
      minLength: 200,
      maxLength: SUMMARY_TEXT_MAX,
    },
    {
      id: "size",
      type: "choice",
      title: l("Konspekt qanchalik batafsil boʻlsin?", "Насколько подробным должен быть конспект?", "How detailed should the notes be?"),
      label: l("Hajmi", "Объём", "Length"),
      default: "medium",
      options: [
        option("short", "Qisqa", "Краткий", "Short", { hint: l("Eng muhim fikrlar", "Только самое важное", "Only the key ideas") }),
        option("medium", "Oʻrtacha", "Средний", "Medium", { hint: l("Fikrlar va misollar", "Идеи и примеры", "Ideas and examples") }),
        option("detailed", "Batafsil", "Подробный", "Detailed", { hint: l("Barcha asosiy boʻlimlar", "Все основные разделы", "Every main section") }),
      ],
    },
    {
      id: "language",
      type: "choice",
      title: l("Konspekt qaysi tilda boʻlsin?", "На каком языке конспект?", "Which language for the notes?"),
      label: l("Til", "Язык", "Language"),
      default: "uz",
      options: [option("uz", "Oʻzbekcha", "Узбекский", "Uzbek"), option("ru", "Ruscha", "Русский", "Russian"), option("en", "Inglizcha", "Английский", "English")],
    },
    {
      id: "topic",
      type: "text",
      title: l("Konspekt nomi (ixtiyoriy)", "Название конспекта (необязательно)", "Title of the notes (optional)"),
      label: l("Nomi", "Название", "Title"),
      hint: l("Boʻsh qoldirsangiz, AI oʻzi qoʻyadi.", "Если оставить пустым, название придумает ИИ.", "Leave empty and AI will title it."),
      optional: true,
      maxLength: 150,
    },
    { id: "summary", type: "summary", title: l("Hammasi toʻgʻrimi?", "Всё верно?", "Is everything right?"), label: l("Xulosa", "Итог", "Summary") },
  ],
};

export const WIZARDS: Partial<Record<ServiceId, WizardConfig>> = {
  essay: essayWizard,
  presentation: presentationWizard,
  referat: { service: "referat", steps: referatSteps },
  independent: { service: "independent", steps: referatSteps },
  summary: summaryWizard,
};

export const findWizard = (service: string): WizardConfig | undefined => WIZARDS[service as ServiceId];
