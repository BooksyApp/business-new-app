/** Strings moved out of hard-coded screen text in the i18n audit (2026-12-01). */
export const fxEn = {
  fx: {
    crashTitle: 'Something went wrong', crashBody: 'Take a screenshot of this screen and send it to us.',
    visitNotToday: 'A visit can only be paid on its own day.',
    analytics: 'Analytics', website: 'Website', moveUp: 'Move up', moveDown: 'Move down', phone: 'Phone', me: 'You',
    srcWeb: 'Website', srcManual: 'Added by the salon',
    st: { OPEN: 'Open', IN_PROGRESS: 'In progress', WAITING: 'Waiting', RESOLVED: 'Resolved', CLOSED: 'Closed', PENDING: 'Pending', ACTIVE: 'Active', PAUSED: 'Paused', ENDED: 'Ended', CANCELLED: 'Cancelled', ISSUED: 'Issued', PAID: 'Paid', VOID: 'Void', DRAFT: 'Draft', SCHEDULED: 'Scheduled', SENDING: 'Sending', SENT: 'Sent', FAILED: 'Failed' },
    uploadFailed: 'Upload failed ({{e}})', network: 'network error', timeout: 'timed out',
    importExample: 'Name;Phone;E-mail\nLeyla;+994501112233;leyla@mail.az',
  },
};
export const fxAz: typeof fxEn = {
  fx: {
    crashTitle: 'Xəta baş verdi', crashBody: 'Ekranın şəklini çəkib bizə göndərin.',
    visitNotToday: 'Ziyarət yalnız öz günündə ödənilə bilər.',
    analytics: 'Analitika', website: 'Veb sayt', moveUp: 'Yuxarı', moveDown: 'Aşağı', phone: 'Telefon', me: 'Siz',
    srcWeb: 'Veb sayt', srcManual: 'Salon əlavə edib',
    st: { OPEN: 'Açıq', IN_PROGRESS: 'İcrada', WAITING: 'Gözləyir', RESOLVED: 'Həll olunub', CLOSED: 'Bağlanıb', PENDING: 'Gözləyir', ACTIVE: 'Aktiv', PAUSED: 'Dayandırılıb', ENDED: 'Bitib', CANCELLED: 'Ləğv olunub', ISSUED: 'Verilib', PAID: 'Ödənilib', VOID: 'Ləğv edilib', DRAFT: 'Qaralama', SCHEDULED: 'Planlaşdırılıb', SENDING: 'Göndərilir', SENT: 'Göndərilib', FAILED: 'Alınmadı' },
    uploadFailed: 'Yükləmə alınmadı ({{e}})', network: 'şəbəkə xətası', timeout: 'vaxt bitdi',
    importExample: 'Ad;Telefon;E-poçt\nLeyla;+994501112233;leyla@mail.az',
  },
};
export const fxRu: typeof fxEn = {
  fx: {
    crashTitle: 'Что-то пошло не так', crashBody: 'Сделайте снимок экрана и отправьте его нам.',
    visitNotToday: 'Визит можно оплатить только в день визита.',
    analytics: 'Аналитика', website: 'Сайт', moveUp: 'Выше', moveDown: 'Ниже', phone: 'Телефон', me: 'Вы',
    srcWeb: 'Сайт', srcManual: 'Добавлено салоном',
    st: { OPEN: 'Открыто', IN_PROGRESS: 'В работе', WAITING: 'Ожидает', RESOLVED: 'Решено', CLOSED: 'Закрыто', PENDING: 'Ожидает', ACTIVE: 'Активно', PAUSED: 'На паузе', ENDED: 'Завершено', CANCELLED: 'Отменено', ISSUED: 'Выставлен', PAID: 'Оплачен', VOID: 'Аннулирован', DRAFT: 'Черновик', SCHEDULED: 'Запланировано', SENDING: 'Отправляется', SENT: 'Отправлено', FAILED: 'Ошибка' },
    uploadFailed: 'Не удалось загрузить ({{e}})', network: 'ошибка сети', timeout: 'время ожидания истекло',
    importExample: 'Имя;Телефон;E-mail\nЛейла;+994501112233;leyla@mail.az',
  },
};

/** A server status code in the app language; unknown codes stay as sent. */
export function statusLabel(t: (k: never) => string, code: string | null | undefined): string {
  if (!code) return '';
  const v = t(`fx.st.${code}` as never);
  return v === `fx.st.${code}` ? code : v;
}
