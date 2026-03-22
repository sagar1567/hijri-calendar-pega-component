import GymHijriLibraryHijriCalendar from './index';

export default {
  title: 'GymHijriLibraryHijriCalendar',
  component: GymHijriLibraryHijriCalendar,
};

const mockPConnect = () => ({
  getActionsApi: () => ({
    onFocus: () => {},
    fireChangeBlurEvents: () => {},
    updateFieldValue: () => {},
  }),
  getStateProps: () => ({ value: 'pyWorkPage.DateField' }),
  getConfigProps: () => ({ formatter: 'defaultDate' }),
  clearErrorMessages: () => {},
  ignoreSuggestion: () => {},
  acceptSuggestion: () => {},
  getValidationApi: () => ({
    validate: () => {},
    resetValidation: () => {},
  }),
  setValue: () => {},
  getComponentName: () => 'HijriCalendar',
  getContextName: () => '',
});

export const BaseGymHijriLibraryHijriCalendar = {
  args: {
    getPConnect: mockPConnect,
    label: 'Hijri Date',
    value: '',
    validatemessage: '',
    helperText: 'Enter date in Hijri format',
    hideLabel: false,
    disabled: false,
    readOnly: false,
    required: false,
    showWeekNumber: false,
    nextYearRange: '50',
    previousYearRange: '50',
    testId: 'hijri-date-input',
    showAsFormattedText: false,
    additionalProps: {},
    displayMode: null,
    variant: 'inline',
    formatter: 'defaultDate',
    saveHijriDate: false,
    hasSuggestions: false,
  },
};

export const SaveHijriDate = {
  args: {
    ...BaseGymHijriLibraryHijriCalendar.args,
    saveHijriDate: true,
  },
};

export const WithValue = {
  args: {
    ...BaseGymHijriLibraryHijriCalendar.args,
    value: '2024-03-15',
  },
};

export const Disabled = {
  args: {
    ...BaseGymHijriLibraryHijriCalendar.args,
    disabled: true,
  },
};

export const ReadOnly = {
  args: {
    ...BaseGymHijriLibraryHijriCalendar.args,
    readOnly: true,
    value: '2024-03-15',
  },
};

export const WithError = {
  args: {
    ...BaseGymHijriLibraryHijriCalendar.args,
    validatemessage: 'Invalid Hijri date',
  },
};

export const DisplayOnly = {
  args: {
    ...BaseGymHijriLibraryHijriCalendar.args,
    displayMode: 'DISPLAY_ONLY',
    value: '2024-03-15',
  },
};

export const LabelsLeft = {
  args: {
    ...BaseGymHijriLibraryHijriCalendar.args,
    displayMode: 'LABELS_LEFT',
    value: '2024-03-15',
  },
};