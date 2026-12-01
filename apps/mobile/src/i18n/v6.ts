/** Granular permission matrix (roles by module, search, templates, sensitive badges, 403 message). AZ is the native source. */
export const v6En = {
  gp: {
    search: 'Search permissions', noMatch: 'No permission matches your search', sensitive: 'Sensitive', ownerOnly: 'Owner only', ownerOnlyHint: 'Only the owner can hold this permission',
    selectAll: 'Select all', clearAll: 'Clear all', total: '{{x}} of {{y}} permissions', template: 'Start from a template', templateEmpty: 'Empty role',
    resetTemplate: 'Reset to template', resetAsk: 'Replace this role\'s permissions with the {{n}} template?', resetDone: 'Template applied. Press Save to keep it.',
    forbidden: 'Your role does not include «{{p}}»', forbiddenGeneric: 'Your role does not allow this action',
  },
};
export const v6Az: typeof v6En = {
  gp: {
    search: 'İcazə axtar', noMatch: 'Axtarışa uyğun icazə yoxdur', sensitive: 'Həssas', ownerOnly: 'Yalnız sahib', ownerOnlyHint: 'Bu icazə yalnız sahibə məxsusdur',
    selectAll: 'Hamısını seç', clearAll: 'Hamısını təmizlə', total: '{{x}} / {{y}} icazə', template: 'Şablondan başla', templateEmpty: 'Boş rol',
    resetTemplate: 'Şablona qaytar', resetAsk: 'Bu rolun icazələri «{{n}}» şablonu ilə əvəz edilsin?', resetDone: 'Şablon tətbiq olundu. Saxlamaq üçün «Yadda saxla» düyməsinə basın.',
    forbidden: 'Rolunuzda «{{p}}» icazəsi yoxdur', forbiddenGeneric: 'Rolunuzda bu əməliyyata icazə yoxdur',
  },
};
export const v6Ru: typeof v6En = {
  gp: {
    search: 'Найти право', noMatch: 'Ничего не найдено', sensitive: 'Важно', ownerOnly: 'Только владелец', ownerOnlyHint: 'Это право есть только у владельца',
    selectAll: 'Выбрать все', clearAll: 'Снять все', total: '{{x}} из {{y}} прав', template: 'Начать с шаблона', templateEmpty: 'Пустая роль',
    resetTemplate: 'Сбросить к шаблону', resetAsk: 'Заменить права этой роли правами шаблона «{{n}}»?', resetDone: 'Шаблон применён. Нажмите «Сохранить».',
    forbidden: 'В вашей роли нет права «{{p}}»', forbiddenGeneric: 'В вашей роли нет права на это действие',
  },
};
