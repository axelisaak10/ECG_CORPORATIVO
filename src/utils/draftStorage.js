/**
 * Utility functions for local auto-save & draft management across admin forms.
 */

const STORAGE_PREFIX = 'ecg_draft_';

/**
 * Saves a draft with current timestamp to localStorage
 * @param {string} key - Specific draft identifier (e.g. 'puesta_tierra', 'prueba_aislamiento')
 * @param {object} data - Form state object
 */
export const saveDraft = (key, data) => {
  if (!key || !data) return;
  try {
    const payload = {
      savedAt: new Date().toISOString(),
      data
    };
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(payload));
  } catch (err) {
    console.warn('Failed to save draft to localStorage:', err);
  }
};

/**
 * Gets saved draft object if available
 * @param {string} key - Specific draft identifier
 * @returns {{ savedAt: string, data: object } | null}
 */
export const getDraft = (key) => {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.warn('Failed to read draft from localStorage:', err);
    return null;
  }
};

/**
 * Removes a saved draft from localStorage
 * @param {string} key - Specific draft identifier
 */
export const clearDraft = (key) => {
  if (!key) return;
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch (err) {
    console.warn('Failed to clear draft from localStorage:', err);
  }
};

/**
 * Formats an ISO string or Date into readable local date and time
 * @param {string | Date} dateInput 
 * @returns {string}
 */
export const formatDraftTime = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
};
