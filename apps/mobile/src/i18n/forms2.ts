/** Service + combo editors v2 (salon-hub structure: main details, more details, team, settings, for the client). AZ is the native source; RU falls back to EN. */
export const forms2En = {
  fm: {
    newTitle: 'New service', editTitle: 'Edit service', newSub: 'Clients can book it online', editSub: 'Changes show on booqi right away',
    navMain: 'Main', navTeam: 'Team', navSettings: 'Settings', navClient: 'For client',
    secMain: 'Main details', secMainHint: 'Name, duration and price are enough to start.', secMore: 'More details', secTeam: 'Team', secTeamHint: 'Who performs this service',
    secSettings: 'Settings', secClient: 'For the client',
    name: 'Service name', namePh: 'e.g. Women’s haircut', duration: 'Duration', price: 'Price', priceType: 'Price type',
    pFixed: 'Fixed', pFrom: 'From', pRange: 'Range', pFree: 'Free', priceMin: 'From', priceMax: 'To', freeNote: 'Shown to clients as free.',
    category: 'Category', noCategory: 'No category', catSearch: 'Search or type a new one', catCreate: 'Create “{{name}}”', catEmpty: 'No categories yet. Type a name to create one.',
    description: 'Description', descPh: 'What the client gets, in a sentence or two', color: 'Calendar colour', type: 'Service type',
    errName: 'Enter a name', errDur: 'Pick a duration (up to 12 h)', errPrice: 'Enter a price', errPriceMax: 'The top price cannot be below the bottom one', errPriceMaxMissing: 'Enter the top price of the range', errFix: 'Fix the highlighted fields',
    all: 'Everyone', selected: '{{n}} of {{m}} selected', nobody: 'Nobody yet. Pick who performs it.', ownPrice: 'Own price and time', ownHint: 'Leave empty to use the service price.', ownSet: 'Own: {{v}}',
    online: 'Online booking', onlineHint: 'Clients can find and book it on booqi', interval: 'Booking step', intervalHint: 'How often start times are offered', intervalSalon: 'Salon setting',
    group: 'Group class', groupHint: 'Several clients book the same session', groupMax: 'Max participants',
    mobile: 'At the client’s place', virtual: 'Online (video) appointment',
    advanced: 'Advanced settings', advancedHint: 'Buffers, processing, parallel clients, tax, deposit', bufBefore: 'Buffer before', cleanup: 'Cleanup after', cleanupPct: 'Cleanup as % of duration',
    procDuring: 'Processing (during)', procAfter: 'Processing (after)', parallel: 'Clients at once', tax: 'Tax', deposit: 'Deposit', depositHint: 'Part paid when booking, %',
    resource: 'Resource', availability: 'On sale', availFrom: 'From (YYYY-MM-DD)', availTo: 'To (YYYY-MM-DD)',
    message: 'Message after booking', messagePh: 'e.g. Please come with clean hair', questions: 'Questions for the client', addQuestion: 'Add a question', question: 'Question', required: 'Required',
    preview: 'Clients see it like this', book: 'Book', min: 'min', h: 'h', hours: 'Hours', minutes: 'Minutes', done: 'Done', none: 'Not set',
    save: 'Save', saveNext: 'Save & add another', cancel: 'Cancel', search: 'Search',
    comboNew: 'New combo', comboEdit: 'Edit combo', comboSub: 'Several services booked as one visit', comboName: 'Combo name', comboNamePh: 'e.g. Bridal package',
    secServices: 'Services', secServicesHint: 'Add services in the order they are done', addService: 'Add service', noSteps: 'Add at least one service', noMore: 'No more services to add',
    seq: 'One after another', seqHint: 'Each service starts when the previous one ends', par: 'At the same time', parHint: 'Services run in parallel with different specialists',
    wait: 'Wait {{n}} min', addWait: 'Add wait', together: 'Same time', anyone: 'Any specialist', specialist: 'Specialist',
    pricing: 'Price', priceSum: 'Sum of services', priceSumHint: 'Updates when services change', priceOwn: 'Own price', priceOwnHint: 'A discount or a package price', ownAmount: 'Combo price', save2: 'Saves {{v}}',
    total: 'Total', start: 'Start', extras: 'More', party: 'Max people', moveUp: 'Move up', moveDown: 'Move down', remove: 'Remove',
  },
};

export const forms2Az: typeof forms2En = {
  fm: {
    newTitle: 'Yeni xidmət', editTitle: 'Xidmətə düzəliş', newSub: 'Müştərilər onlayn yazıla biləcək', editSub: 'Dəyişikliklər booqi-də dərhal görünür',
    navMain: 'Əsas', navTeam: 'Komanda', navSettings: 'Ayarlar', navClient: 'Müştəri',
    secMain: 'Əsas məlumat', secMainHint: 'Başlamaq üçün ad, müddət və qiymət bəsdir.', secMore: 'Əlavə məlumat', secTeam: 'Komanda', secTeamHint: 'Bu xidməti kim edir',
    secSettings: 'Ayarlar', secClient: 'Müştəri üçün',
    name: 'Xidmətin adı', namePh: 'Məs. Qadın saç kəsimi', duration: 'Müddət', price: 'Qiymət', priceType: 'Qiymət növü',
    pFixed: 'Sabit', pFrom: 'Ən azı', pRange: 'Aralıq', pFree: 'Pulsuz', priceMin: 'Minimum', priceMax: 'Maksimum', freeNote: 'Müştəriyə pulsuz kimi görünəcək.',
    category: 'Kateqoriya', noCategory: 'Kateqoriyasız', catSearch: 'Axtarın və ya yenisini yazın', catCreate: '“{{name}}” yarat', catEmpty: 'Hələ kateqoriya yoxdur. Ad yazıb yaradın.',
    description: 'Təsvir', descPh: 'Müştəri nə alacaq, bir-iki cümlə', color: 'Təqvim rəngi', type: 'Xidmət növü',
    errName: 'Adı yazın', errDur: 'Müddəti seçin (12 saata qədər)', errPrice: 'Qiyməti yazın', errPriceMax: 'Maksimum minimumdan az ola bilməz', errPriceMaxMissing: 'Aralığın maksimum qiymətini yazın', errFix: 'Qırmızı xanalara baxın',
    all: 'Hamısı', selected: '{{m}} nəfərdən {{n}} seçilib', nobody: 'Hələ heç kim seçilməyib. Bu xidməti kim edir?', ownPrice: 'Fərdi qiymət və vaxt', ownHint: 'Boş qalsa, xidmətin öz qiyməti götürülür.', ownSet: 'Fərdi: {{v}}',
    online: 'Onlayn rezerv', onlineHint: 'Müştərilər booqi-də tapıb yazıla bilər', interval: 'Rezerv addımı', intervalHint: 'Başlama saatları hansı aralıqla təklif olunsun', intervalSalon: 'Salonun ayarı',
    group: 'Qrup dərsi', groupHint: 'Bir seansa bir neçə müştəri yazılır', groupMax: 'Maks. iştirakçı',
    mobile: 'Müştərinin yanında (səyyar)', virtual: 'Onlayn (video) görüş',
    advanced: 'Ətraflı ayarlar', advancedHint: 'Fasilə, emal vaxtı, paralel müştəri, vergi, depozit', bufBefore: 'Əvvəl fasilə', cleanup: 'Sonra təmizlik', cleanupPct: 'Təmizlik müddətin faizi kimi',
    procDuring: 'Emal (arada)', procAfter: 'Emal (sonda)', parallel: 'Eyni anda müştəri', tax: 'Vergi', deposit: 'Depozit', depositHint: 'Rezerv zamanı ödənən hissə, %',
    resource: 'Resurs', availability: 'Satış dövrü', availFrom: 'Başlama (İİİİ-AA-GG)', availTo: 'Bitmə (İİİİ-AA-GG)',
    message: 'Rezervdən sonra mesaj', messagePh: 'Məs. Saçınızı yuyub gəlin', questions: 'Müştəriyə suallar', addQuestion: 'Sual əlavə et', question: 'Sual', required: 'Məcburi',
    preview: 'Müştəri belə görəcək', book: 'Yazıl', min: 'dəq', h: 'saat', hours: 'Saat', minutes: 'Dəqiqə', done: 'Hazır', none: 'Yoxdur',
    save: 'Yadda saxla', saveNext: 'Saxla və yenisini yarat', cancel: 'Ləğv et', search: 'Axtar',
    comboNew: 'Yeni combo', comboEdit: 'Comboya düzəliş', comboSub: 'Bir neçə xidmət bir ziyarət kimi', comboName: 'Combonun adı', comboNamePh: 'Məs. Gəlin paketi',
    secServices: 'Xidmətlər', secServicesHint: 'Xidmətləri görüləcəyi ardıcıllıqla əlavə edin', addService: 'Xidmət əlavə et', noSteps: 'Ən azı bir xidmət əlavə edin', noMore: 'Əlavə ediləsi xidmət qalmayıb',
    seq: 'Ardıcıl', seqHint: 'Hər xidmət əvvəlki bitəndə başlayır', par: 'Eyni vaxtda', parHint: 'Xidmətlər fərqli ustalarla paralel gedir',
    wait: '{{n}} dəq fasilə', addWait: 'Fasilə əlavə et', together: 'Eyni vaxtda', anyone: 'İstənilən usta', specialist: 'Usta',
    pricing: 'Qiymət', priceSum: 'Xidmətlərin cəmi', priceSumHint: 'Xidmətlər dəyişəndə özü yenilənir', priceOwn: 'Öz qiyməti', priceOwnHint: 'Endirim və ya paket qiyməti', ownAmount: 'Combo qiyməti', save2: '{{v}} qənaət',
    total: 'Cəmi', start: 'Başlanğıc', extras: 'Əlavə', party: 'Maks. nəfər', moveUp: 'Yuxarı', moveDown: 'Aşağı', remove: 'Sil',
  },
};

/** Russian: only the price-related editor strings so far; the rest falls back to English per key. */
export const forms2Ru = {
  fm: {
    priceType: 'Тип цены', price: 'Цена', pFixed: 'Фиксированная', pFrom: 'От', pRange: 'Диапазон', pFree: 'Бесплатно', priceMin: 'Минимум', priceMax: 'Максимум', freeNote: 'Клиенты видят «Бесплатно».',
    errPrice: 'Укажите цену', errPriceMax: 'Максимум не может быть ниже минимума', errPriceMaxMissing: 'Укажите максимальную цену диапазона',
  },
};
