/** Team / catalog / settings parity (branches, help, add-ons, time off, commissions, timesheet, payroll, roles, combos, hours). AZ is the native source; RU falls back to EN. */
export const v7TeamEn = {
  tv: {
    locations: 'Locations', locMain: 'Main location', locBranch: 'Branch', locAdd: 'Add location', locNew: 'New location', locName: 'Name', locNamePh: 'e.g. Downtown branch',
    locAddress: 'Address', locCity: 'City', locCountry: 'Country', locPhone: 'Phone', locEmail: 'Email', locAdded: 'Location added', locNeedName: 'Enter a name', locCompare: 'Last 30 days',
    addonActive: 'Active', addonDesc: 'Description', ptFixed: 'Fixed', ptFrom: 'From', ptRange: 'Range',
    toApprove: 'Approve', toReject: 'Reject request', toApproved: 'Time off approved', toPending: 'Awaiting approval',
    ruleOff: 'inactive', ruleOffBtn: 'Deactivate', ruleEdit: 'Edit rule', payoutBtn: 'Record commission payout', payoutPending: '{{n}} pending commissions will be settled', pmCash: 'Cash', pmBank: 'Bank transfer', pmOther: 'Other', payoutRef: 'Reference number', payoutNote: 'Notes', payoutSaved: 'Payout recorded',
    helpTitle: 'Help', helpSearch: 'Search questions', helpNone: 'Nothing found. You can write to support below.', helpNotFound: 'Did not find an answer?', helpNotFoundText: 'Write to support and we will reply here and by email.',
    helpWrite: 'Write to support', helpWa: 'Write on WhatsApp', helpPriority: 'Priority support - first 100',
    hq1: 'Why is my salon not visible?', ha1: 'A salon shows to clients once it has at least one service, one specialist and working hours. Check that a service is added, a specialist performs it and hours are set. The home screen lists the steps still open. Once all are done the salon appears in search within minutes.',
    hq2: 'How do I add a service and price?', ha2: 'Open Services and tap add. Enter the name, duration and price, then save. You can change the price any time; existing bookings keep their price. Grouping similar services into categories makes choosing easier for clients.',
    hq3: 'Specialists and working hours', ha3: 'Add a specialist in Team and choose which services they perform. Each specialist can have their own hours. Block time for leave or days off so no bookings land there. The salon-wide hours are set separately.',
    hq4: 'How do I share my booking link?', ha4: 'Find your booking link in the More tab under the salon link. Copy it into your Instagram profile link and send the same link on WhatsApp. Clients open it and pick a time themselves, no call needed.',
    hq5: 'Booking notifications', ha5: 'You get a notification for every new booking. Choose which ones are sent in Settings, Notifications. If nothing arrives, check the spam folder and that your email address is correct.',
    hq6: 'How do I cancel or move a booking?', ha6: 'Tap the booking in the calendar. There you can change the time or cancel it. Clients can cancel their own booking too, which frees the slot again. Remember to tell the client about a change.',
    hq7: 'Till and payments', ha7: 'Payment is taken in the salon for now; there is no online card payment. After the service, mark the booking as paid in the Till. Cash and card amounts show separately, which makes closing the day easy.',
    hq8: 'I forgot my password', ha8: 'On the sign-in screen tap Forgot password and enter your email. You will get a link to reset it. If it does not arrive, check spam. When signed in you can also change the password in Settings, Security.',
  },
};
export const v7TeamAz: typeof v7TeamEn = {
  tv: {
    locations: 'Məkanlar', locMain: 'Əsas məkan', locBranch: 'Filial', locAdd: 'Məkan əlavə et', locNew: 'Yeni məkan', locName: 'Ad', locNamePh: 'məs. Mərkəz filialı',
    locAddress: 'Ünvan', locCity: 'Şəhər', locCountry: 'Ölkə', locPhone: 'Telefon', locEmail: 'E-poçt', locAdded: 'Məkan əlavə olundu', locNeedName: 'Ad yazın', locCompare: 'Son 30 gün',
    addonActive: 'Aktiv', addonDesc: 'Təsvir', ptFixed: 'Sabit', ptFrom: 'Başlayaraq', ptRange: 'Aralıq',
    toApprove: 'Təsdiqlə', toReject: 'Sorğunu rədd et', toApproved: 'Məzuniyyət təsdiqləndi', toPending: 'Təsdiq gözləyir',
    ruleOff: 'deaktiv', ruleOffBtn: 'Deaktiv et', ruleEdit: 'Qaydanı dəyiş', payoutBtn: 'Komissiya ödənişi qeyd et', payoutPending: '{{n}} gözləyən komissiya bağlanacaq', pmCash: 'Nağd', pmBank: 'Bank köçürməsi', pmOther: 'Digər', payoutRef: 'İstinad nömrəsi', payoutNote: 'Qeyd', payoutSaved: 'Ödəniş qeyd olundu',
    helpTitle: 'Kömək', helpSearch: 'Suallarda axtar', helpNone: 'Heç nə tapılmadı. Aşağıdan dəstəyə yaza bilərsiniz.', helpNotFound: 'Cavab tapmadınız?', helpNotFoundText: 'Dəstəyə yazın, cavabı burada və e-poçtla alacaqsınız.',
    helpWrite: 'Dəstəyə yazın', helpWa: 'WhatsApp-da yazın', helpPriority: 'Prioritet dəstək · İlk 100',
    hq1: 'Salonum niyə görünmür?', ha1: 'Salon müştərilərə o zaman görünür ki, ən azı bir xidməti, bir ustası və iş saatları olsun. Üç şeyi də yoxlayın: xidmət əlavə olunub, usta həmin xidməti göstərir, iş saatları yazılıb. İcmal səhifəsində hələ tamamlanmayan addımlar göstərilir. Hamısı bitəndən sonra salon bir neçə dəqiqəyə axtarışda çıxır.',
    hq2: 'Xidmət və qiymət necə əlavə olunur?', ha2: 'Xidmətlər səhifəsində «Əlavə et» düyməsinə basın. Adı, müddəti və qiyməti yazın, sonra saxlayın. Qiyməti istənilən vaxt dəyişə bilərsiniz, köhnə rezervlərin qiyməti dəyişmir. Oxşar xidmətləri kateqoriyalara bölsəniz, müştəri daha rahat seçər.',
    hq3: 'Usta və iş saatları', ha3: 'Komanda səhifəsində usta əlavə edin və onun hansı xidmətləri göstərdiyini seçin. Hər ustanın öz iş saatları ola bilər. Məzuniyyət və ya qeyri-iş günü üçün vaxtı bağlayın ki, həmin vaxta rezerv düşməsin. Salonun ümumi iş saatları ayrıca səhifədə yazılır.',
    hq4: 'Rezerv linkimi necə paylaşım?', ha4: 'Rezerv linkinizi «Daha çox» bölməsində, salon linki sətrində tapacaqsınız. Onu kopyalayıb Instagram profilinizin «link» hissəsinə qoyun. WhatsApp-da müştəriyə göndərəndə də eyni linkdən istifadə edin. Müştəri linkə basıb özü vaxt seçir, sizə zəng etmək lazım olmur.',
    hq5: 'Rezerv bildirişləri', ha5: 'Yeni rezerv olanda bildiriş alırsınız. Hansı bildirişlərin gedəcəyini Ayarlar bölməsində, Bildirişlər səhifəsində seçə bilərsiniz. Bildiriş gəlmirsə, əvvəlcə «spam» qovluğuna baxın və e-poçt ünvanınızın düzgün yazıldığını yoxlayın.',
    hq6: 'Rezervi necə ləğv edim və ya vaxtını dəyişim?', ha6: 'Təqvimdə rezervə basın. Açılan pəncərədə vaxtı dəyişə və ya rezervi ləğv edə bilərsiniz. Müştəri öz rezervini də ləğv edə bilər, bu zaman təqvimdə vaxt yenidən boşalır. Müştəriyə dəyişiklik barədə ayrıca xəbər verməyi unutmayın.',
    hq7: 'Kassa və ödəniş', ha7: 'Hələlik ödəniş salonda alınır, onlayn kart ödənişi yoxdur. Xidmət bitəndən sonra Kassa bölməsində rezervi ödənilmiş kimi qeyd edin. Nağd və kartla alınan məbləğ ayrıca görünür, beləcə günün sonunda hesablamaq asan olur.',
    hq8: 'Şifrəmi unutdum', ha8: 'Giriş səhifəsində «Şifrəni unutdum» düyməsinə basın, e-poçtunuzu yazın. Sizə şifrəni yeniləmək üçün link gələcək. Gəlmirsə, spam qovluğuna baxın. Daxil olubsunuzsa, şifrəni Ayarlar, Təhlükəsizlik səhifəsindən də dəyişə bilərsiniz.',
  },
};
