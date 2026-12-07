/** Hujjat yozilishi mumkin boʻlgan tillar. Oʻzbekchaning uch yozuvi birinchi. */
export interface ContentLanguage {
  code: string;
  /** Tilning oʻz nomi */
  native: string;
  /** Inglizcha nomi: AI koʻrsatmasi va qidiruv uchun */
  english: string;
}

const row = (code: string, native: string, english: string): ContentLanguage => ({ code, native, english });

export const CONTENT_LANGUAGES: readonly ContentLanguage[] = [
  row("uz", "Oʻzbekcha (lotin)", "Uzbek (Latin script)"),
  row("uz-new", "Ōzbekça (yangi alifbo)", "Uzbek (new Latin alphabet with Ō, Ḡ, Ş, Ç)"),
  row("uz-cyrl", "Ўзбекча (кирилл)", "Uzbek (Cyrillic script)"),
  row("ru", "Русский", "Russian"),
  row("en", "English", "English"),
  row("kaa", "Qaraqalpaqsha", "Karakalpak"),
  row("tg", "Тоҷикӣ", "Tajik"),
  row("kk", "Қазақша", "Kazakh"),
  row("ky", "Кыргызча", "Kyrgyz"),
  row("tk", "Türkmençe", "Turkmen"),
  row("tr", "Türkçe", "Turkish"),
  row("az", "Azərbaycanca", "Azerbaijani"),
  row("tt", "Татарча", "Tatar"),
  row("ba", "Башҡортса", "Bashkir"),
  row("ug", "ئۇيغۇرچە", "Uyghur"),
  row("af", "Afrikaans", "Afrikaans"),
  row("sq", "Shqip", "Albanian"),
  row("am", "አማርኛ", "Amharic"),
  row("ar", "العربية", "Arabic"),
  row("hy", "Հայերեն", "Armenian"),
  row("be", "Беларуская", "Belarusian"),
  row("bn", "বাংলা", "Bengali"),
  row("bs", "Bosanski", "Bosnian"),
  row("bg", "Български", "Bulgarian"),
  row("my", "မြန်မာ", "Burmese"),
  row("ca", "Català", "Catalan"),
  row("zh", "中文（简体）", "Chinese (Simplified)"),
  row("zh-Hant", "中文（繁體）", "Chinese (Traditional)"),
  row("hr", "Hrvatski", "Croatian"),
  row("cs", "Čeština", "Czech"),
  row("da", "Dansk", "Danish"),
  row("nl", "Nederlands", "Dutch"),
  row("et", "Eesti", "Estonian"),
  row("fil", "Filipino", "Filipino"),
  row("fi", "Suomi", "Finnish"),
  row("fr", "Français", "French"),
  row("gl", "Galego", "Galician"),
  row("ka", "ქართული", "Georgian"),
  row("de", "Deutsch", "German"),
  row("el", "Ελληνικά", "Greek"),
  row("gu", "ગુજરાતી", "Gujarati"),
  row("ha", "Hausa", "Hausa"),
  row("he", "עברית", "Hebrew"),
  row("hi", "हिन्दी", "Hindi"),
  row("hu", "Magyar", "Hungarian"),
  row("is", "Íslenska", "Icelandic"),
  row("id", "Bahasa Indonesia", "Indonesian"),
  row("ga", "Gaeilge", "Irish"),
  row("it", "Italiano", "Italian"),
  row("ja", "日本語", "Japanese"),
  row("jv", "Basa Jawa", "Javanese"),
  row("kn", "ಕನ್ನಡ", "Kannada"),
  row("km", "ខ្មែរ", "Khmer"),
  row("ko", "한국어", "Korean"),
  row("ku", "Kurdî", "Kurdish"),
  row("lo", "ລາວ", "Lao"),
  row("lv", "Latviešu", "Latvian"),
  row("lt", "Lietuvių", "Lithuanian"),
  row("mk", "Македонски", "Macedonian"),
  row("ms", "Bahasa Melayu", "Malay"),
  row("ml", "മലയാളം", "Malayalam"),
  row("mr", "मराठी", "Marathi"),
  row("mn", "Монгол", "Mongolian"),
  row("ne", "नेपाली", "Nepali"),
  row("no", "Norsk", "Norwegian"),
  row("ps", "پښتو", "Pashto"),
  row("fa", "فارسی", "Persian"),
  row("pl", "Polski", "Polish"),
  row("pt", "Português", "Portuguese"),
  row("pa", "ਪੰਜਾਬੀ", "Punjabi"),
  row("ro", "Română", "Romanian"),
  row("sr", "Српски", "Serbian"),
  row("si", "සිංහල", "Sinhala"),
  row("sk", "Slovenčina", "Slovak"),
  row("sl", "Slovenščina", "Slovenian"),
  row("so", "Soomaali", "Somali"),
  row("es", "Español", "Spanish"),
  row("sw", "Kiswahili", "Swahili"),
  row("sv", "Svenska", "Swedish"),
  row("ta", "தமிழ்", "Tamil"),
  row("te", "తెలుగు", "Telugu"),
  row("th", "ไทย", "Thai"),
  row("uk", "Українська", "Ukrainian"),
  row("ur", "اردو", "Urdu"),
  row("vi", "Tiếng Việt", "Vietnamese"),
  row("cy", "Cymraeg", "Welsh"),
  row("yo", "Yorùbá", "Yoruba"),
  row("zu", "isiZulu", "Zulu"),
];

export const findLanguage = (code: string) => CONTENT_LANGUAGES.find((x) => x.code === code);

/** Til lotin yozuvida yoziladimi (nomidan aniqlanadi: kirill, arab, xitoy va boshqa yozuvlar emas). */
export const usesLatinScript = (code: string): boolean => {
  const lang = CONTENT_LANGUAGES.find((l) => l.code === code);
  return Boolean(lang) && !/[Ѐ-ӿ֐-ۿ܀-෿฀-႟ᄀ-ᇿሀ-᎟぀-鿿가-힯]/.test(lang!.native);
};
