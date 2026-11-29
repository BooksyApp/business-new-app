/** Team / catalog / settings parity (branches, help, add-ons, time off, commissions, timesheet, payroll, roles, combos, hours). AZ is the native source; RU falls back to EN. */
export const v7TeamEn = {
  tv: {
    locations: 'Locations', locMain: 'Main location', locBranch: 'Branch', locAdd: 'Add location', locNew: 'New location', locName: 'Name', locNamePh: 'e.g. Downtown branch',
    locAddress: 'Address', locCity: 'City', locCountry: 'Country', locPhone: 'Phone', locEmail: 'Email', locAdded: 'Location added', locNeedName: 'Enter a name', locCompare: 'Last 30 days',
  },
};
export const v7TeamAz: typeof v7TeamEn = {
  tv: {
    locations: 'Məkanlar', locMain: 'Əsas məkan', locBranch: 'Filial', locAdd: 'Məkan əlavə et', locNew: 'Yeni məkan', locName: 'Ad', locNamePh: 'məs. Mərkəz filialı',
    locAddress: 'Ünvan', locCity: 'Şəhər', locCountry: 'Ölkə', locPhone: 'Telefon', locEmail: 'E-poçt', locAdded: 'Məkan əlavə olundu', locNeedName: 'Ad yazın', locCompare: 'Son 30 gün',
  },
};
