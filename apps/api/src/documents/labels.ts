/**
 * Doimiy slayd yozuvlari hujjat tilida. Bu roʻyxatda yoʻq tillarda sarlavhalarni
 * AI beradi, "Tayyorladi" kabi yozuvlar esa umuman qoʻyilmaydi.
 */
export interface DeckLabels {
  agenda: string;
  conclusion: string;
  thanks: string;
  preparedBy: string;
  acceptedBy: string;
}

const row = (agenda: string, conclusion: string, thanks: string, preparedBy: string, acceptedBy: string): DeckLabels => ({
  agenda,
  conclusion,
  thanks,
  preparedBy,
  acceptedBy,
});

export const DECK_LABELS: Record<string, DeckLabels> = {
  uz: row("Reja", "Xulosa", "Eʼtiboringiz uchun rahmat!", "Tayyorladi", "Qabul qildi"),
  "uz-new": row("Reja", "Xulosa", "Eʼtiboringiz uçun rahmat!", "Tayyorladi", "Qabul qildi"),
  "uz-cyrl": row("Режа", "Хулоса", "Эътиборингиз учун раҳмат!", "Тайёрлади", "Қабул қилди"),
  ru: row("План", "Заключение", "Спасибо за внимание!", "Подготовил(а)", "Принял(а)"),
  en: row("Outline", "Conclusion", "Thank you for your attention!", "Prepared by", "Reviewed by"),
  kaa: row("Reje", "Juwmaq", "Itibarıńız ushın raxmet!", "Tayarlaǵan", "Qabıl etken"),
  tg: row("Нақша", "Хулоса", "Ташаккур барои диққататон!", "Омода кард", "Қабул кард"),
  kk: row("Жоспар", "Қорытынды", "Назарларыңызға рақмет!", "Дайындаған", "Қабылдаған"),
  ky: row("План", "Корутунду", "Көңүл бурганыңыздар үчүн рахмат!", "Даярдаган", "Кабыл алган"),
  tk: row("Meýilnama", "Netije", "Üns bereniňiz üçin sag boluň!", "Taýýarlan", "Kabul eden"),
  tr: row("Plan", "Sonuç", "Dinlediğiniz için teşekkürler!", "Hazırlayan", "Değerlendiren"),
  az: row("Plan", "Nəticə", "Diqqətiniz üçün təşəkkür edirəm!", "Hazırladı", "Qəbul etdi"),
  de: row("Gliederung", "Fazit", "Vielen Dank für Ihre Aufmerksamkeit!", "Erstellt von", "Geprüft von"),
  fr: row("Plan", "Conclusion", "Merci de votre attention !", "Préparé par", "Vérifié par"),
  es: row("Índice", "Conclusión", "¡Gracias por su atención!", "Preparado por", "Revisado por"),
  ar: row("المحتويات", "الخاتمة", "شكراً لحسن استماعكم!", "إعداد", "مراجعة"),
  zh: row("目录", "总结", "感谢聆听！", "制作人", "审阅人"),
  ja: row("目次", "まとめ", "ご清聴ありがとうございました！", "作成者", "確認者"),
  ko: row("목차", "결론", "경청해 주셔서 감사합니다!", "작성자", "검토자"),
};
