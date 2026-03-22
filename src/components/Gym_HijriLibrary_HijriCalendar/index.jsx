import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FieldValueList, Text } from '@pega/cosmos-react-core';
import PropTypes from 'prop-types';
import styled from 'styled-components';

import StyledGymHijriLibraryHijriCalendarWrapper from './styles';
import {
  datetimedisplayformatter,
  formatExists,
  datetimeFireChangeBlurEvents
} from './date.js';
import { suggestionsHandler } from './suggestions-handler';

// ─── Umm Al-Qura via Browser Intl API ────────────────────────────────────────
// Uses browser's built-in Intl API with islamic-umalqura calendar.
// No hardcoded year data — automatically accurate for any year.

const hijriMonthStartCache = new Map();
const gregorianToHijriCache = new Map();

function gregorianToHijriObj(isoStr) {
  if (!isoStr) return null;
  if (gregorianToHijriCache.has(isoStr)) return gregorianToHijriCache.get(isoStr);
  try {
    const [y, m, d] = isoStr.split('-').map(Number);
    if (!y || !m || !d) return null;
    const date = new Date(y, m - 1, d);
    const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric'
    });
    const parts = formatter.formatToParts(date);
    const result = {};
    parts.forEach(p => {
      if (p.type === 'year') result.year = parseInt(p.value);
      if (p.type === 'month') result.month = parseInt(p.value);
      if (p.type === 'day') result.day = parseInt(p.value);
    });
    if (!result.year || !result.month || !result.day) return null;
    gregorianToHijriCache.set(isoStr, result);
    return result;
  } catch (e) {
    return null;
  }
}

function msToIso(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getHijriMonthStartMs(hYear, hMonth) {
  const key = `${hYear}-${hMonth}`;
  if (hijriMonthStartCache.has(key)) return hijriMonthStartCache.get(key);

  // Approximate start using Hijri epoch (~July 16, 622 CE)
  const HIJRI_EPOCH_MS = new Date(622, 6, 16).getTime();
  const approxMs = HIJRI_EPOCH_MS + ((hYear - 1) * 354.367 + (hMonth - 1) * 29.5) * 86400000;
  const windowMs = 45 * 86400000;

  for (let ms = approxMs - windowMs; ms <= approxMs + windowMs; ms += 86400000) {
    const iso = msToIso(ms);
    const h = gregorianToHijriObj(iso);
    if (h && h.year === hYear && h.month === hMonth && h.day === 1) {
      hijriMonthStartCache.set(key, ms);
      return ms;
    }
  }
  return null;
}

function hijriToIso(hYear, hMonth, hDay) {
  try {
    const monthStartMs = getHijriMonthStartMs(hYear, hMonth);
    if (monthStartMs === null) return '';
    const targetMs = monthStartMs + (hDay - 1) * 86400000;
    return msToIso(targetMs);
  } catch (e) {
    return '';
  }
}

function getDaysInHijriMonth(hYear, hMonth) {
  try {
    const startMs = getHijriMonthStartMs(hYear, hMonth);
    const nextMonth = hMonth === 12 ? 1 : hMonth + 1;
    const nextYear = hMonth === 12 ? hYear + 1 : hYear;
    const endMs = getHijriMonthStartMs(nextYear, nextMonth);
    if (!startMs || !endMs) return 29;
    return Math.round((endMs - startMs) / 86400000);
  } catch (e) {
    return 29;
  }
}

function getFirstWeekdayOfHijriMonth(hYear, hMonth) {
  try {
    const monthStartMs = getHijriMonthStartMs(hYear, hMonth);
    if (!monthStartMs) return 0;
    const d = new Date(monthStartMs);
    return (d.getDay() + 1) % 7; // RTL: Sat=0, Sun=1 ... Fri=6
  } catch (e) {
    return 0;
  }
}

function getTodayHijri() {
  const t = new Date();
  const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const result = gregorianToHijriObj(iso);
  if (!result) return { year: 1447, month: 10, day: 1 };
  return result;
}

function isoToHijriString(isoStr) {
  if (!isoStr) return '';
  const h = gregorianToHijriObj(isoStr);
  if (!h || !h.year || !h.month || !h.day) return '';
  return `${String(h.day).padStart(2, '0')}/${String(h.month).padStart(2, '0')}/${h.year}`;
}

function hijriStringToIso(hijriStr) {
  if (!hijriStr) return '';
  const parts = hijriStr.split('/');
  if (parts.length !== 3) return '';
  const [hd, hm, hy] = parts.map(Number);
  if (!hy || !hm || !hd) return '';
  return hijriToIso(hy, hm, hd);
}

function isValidHijriString(hijriStr) {
  if (!hijriStr) return false;
  const parts = hijriStr.split('/');
  if (parts.length !== 3) return false;
  const [hd, hm, hy] = parts.map(Number);
  if (!hy || !hm || !hd) return false;
  if (hm < 1 || hm > 12) return false;
  if (hd < 1 || hd > getDaysInHijriMonth(hy, hm)) return false;
  return true;
}

// ─── Locale Detection ─────────────────────────────────────────────────────────
function getPegaLocale() {
  try {
    const environmentInfo = PCore.getEnvironmentInfo();
    if (environmentInfo && environmentInfo.getLocale) {
      const locale = environmentInfo.getLocale();
      if (locale) return locale.toLowerCase();
    }
  } catch (e) { /* not in Pega environment */ }
  try {
    return (navigator.language || navigator.userLanguage || 'en').toLowerCase();
  } catch (e) {
    return 'en';
  }
}

function isArabicLocale() {
  return getPegaLocale().startsWith('ar');
}

// ─── Constants ────────────────────────────────────────────────────────────────
const HIJRI_MONTHS_AR = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر',
  'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان',
  'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
];
const WEEKDAYS_AR = ['أحد', 'اثنين', 'ثلاثاء', 'اربعاء', 'خميس', 'جمعة', 'سبت'];
const HIJRI_MONTHS_EN = [
  'Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani',
  'Jumada al-Awwal', 'Jumada al-Thani', 'Rajab', 'Shaban',
  'Ramadan', 'Shawwal', 'Dhu al-Qadah', 'Dhu al-Hijjah'
];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ─── Styled Components ────────────────────────────────────────────────────────
const PickerContainer = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;

  label.hijri-label {
    font-size: 14px;
    font-weight: 500;
    color: #333;
  }

  .input-row {
    display: flex;
    align-items: center;
    border: 1px solid ${({ status }) =>
      status === 'error' ? '#d9534f' :
      status === 'pending' ? '#f0ad4e' : '#ccc'};
    border-radius: 4px;
    background: ${({ disabled, readOnly }) =>
      disabled || readOnly ? '#f5f5f5' : '#fff'};
    overflow: hidden;

    &:focus-within {
      border-color: #00897b;
      box-shadow: 0 0 0 2px rgba(0,137,123,0.2);
    }

    input {
      flex: 1;
      padding: 8px 12px;
      font-size: 14px;
      border: none;
      outline: none;
      background: transparent;
      color: #333;
      cursor: ${({ disabled, readOnly }) =>
        disabled ? 'not-allowed' : readOnly ? 'default' : 'text'};
    }

    .icon-btn {
      background: none;
      border: none;
      border-left: 1px solid #ddd;
      padding: 0 10px;
      height: 36px;
      cursor: pointer;
      font-size: 16px;
      color: #555;
      display: flex;
      align-items: center;

      &:hover {
        background: #e0f2f1;
        color: #00897b;
      }
    }
  }

  .info-text {
    font-size: 12px;
    color: ${({ status }) =>
      status === 'error' ? '#d9534f' : '#666'};
  }
`;

// ─── Calendar Popup Component ─────────────────────────────────────────────────
const HijriCalendarPopup = ({
  selectedIso,
  typedHijri,
  onSelect,
  minYear,
  maxYear,
  position
}) => {
  const todayH = getTodayHijri();
  const isArabic = isArabicLocale();
  const HIJRI_MONTHS = isArabic ? HIJRI_MONTHS_AR : HIJRI_MONTHS_EN;
  const WEEKDAYS = isArabic ? WEEKDAYS_AR : WEEKDAYS_EN;

  const initYear = selectedIso
    ? (gregorianToHijriObj(selectedIso)?.year ?? todayH.year)
    : todayH.year;
  const initMonth = selectedIso
    ? (gregorianToHijriObj(selectedIso)?.month ?? todayH.month)
    : todayH.month;

  const [viewYear, setViewYear] = useState(initYear);
  const [viewMonth, setViewMonth] = useState(initMonth);
  const [showYearScroller, setShowYearScroller] = useState(false);
  const [showMonthScroller, setShowMonthScroller] = useState(false);
  const [tempYear, setTempYear] = useState(initYear);
  const [tempMonth, setTempMonth] = useState(initMonth);
  const [portalEl, setPortalEl] = useState(null);

  const yearDrumRef = useRef(null);
  const monthDrumRef = useRef(null);
  const itemHeight = 36;

  // Mount portal to <html> element — above all Pega modals and overlays
  useEffect(() => {
    const container = document.createElement('div');
    container.setAttribute('id', 'hijri-cal-portal-' + Date.now());
    container.style.cssText = [
      'position:fixed', 'top:0', 'left:0',
      'width:0', 'height:0', 'overflow:visible',
      'z-index:9999999', 'pointer-events:none'
    ].join(';');
    document.documentElement.appendChild(container);
    setPortalEl(container);
    return () => {
      if (container && container.parentNode) {
        container.parentNode.removeChild(container);
      }
    };
  }, []);

  useEffect(() => {
    if (typedHijri && isValidHijriString(typedHijri)) {
      const [hd, hm, hy] = typedHijri.split('/').map(Number);
      if (hy && hm) { setViewYear(hy); setViewMonth(hm); }
    }
  }, [typedHijri]);

  useEffect(() => {
    if (showYearScroller && yearDrumRef.current) {
      const idx = yearOptions.indexOf(tempYear);
      if (idx !== -1) yearDrumRef.current.scrollTop = idx * itemHeight;
    }
  }, [showYearScroller]);

  useEffect(() => {
    if (showMonthScroller && monthDrumRef.current) {
      monthDrumRef.current.scrollTop = (tempMonth - 1) * itemHeight;
    }
  }, [showMonthScroller]);

  const todayStr = `${String(todayH.day).padStart(2, '0')}/${String(todayH.month).padStart(2, '0')}/${todayH.year}`;
  const selectedHijri = (typedHijri && isValidHijriString(typedHijri))
    ? typedHijri
    : isoToHijriString(selectedIso);

  const daysInMonth = getDaysInHijriMonth(viewYear, viewMonth);
  const firstWeekday = getFirstWeekdayOfHijriMonth(viewYear, viewMonth);
  const canGoPrev = !(viewYear === minYear && viewMonth === 1);
  const canGoNext = !(viewYear === maxYear && viewMonth === 12);

  const yearOptions = [];
  for (let y = minYear; y <= maxYear; y++) yearOptions.push(y);

  function handleYearDrumScroll() {
    if (!yearDrumRef.current) return;
    const idx = Math.round(yearDrumRef.current.scrollTop / itemHeight);
    setTempYear(yearOptions[Math.max(0, Math.min(idx, yearOptions.length - 1))]);
  }

  function handleMonthDrumScroll() {
    if (!monthDrumRef.current) return;
    const idx = Math.round(monthDrumRef.current.scrollTop / itemHeight);
    setTempMonth(Math.max(0, Math.min(idx, 11)) + 1);
  }

  function prevMonth() {
    if (!canGoPrev) return;
    if (viewMonth === 1) { setViewYear(y => y - 1); setViewMonth(12); }
    else setViewMonth(m => m - 1);
  }

  function nextMonth() {
    if (!canGoNext) return;
    if (viewMonth === 12) { setViewYear(y => y + 1); setViewMonth(1); }
    else setViewMonth(m => m + 1);
  }

  function handleDayClick(e, day, outOfRange) {
    e.stopPropagation();
    if (outOfRange) return;
    const mm = String(viewMonth).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const hijriStr = `${dd}/${mm}/${viewYear}`;
    const isoStr = hijriToIso(viewYear, viewMonth, day);
    onSelect(isoStr, hijriStr);
  }

  // Build day cells
  const cells = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push(<div key={`e-${i}`} style={{ padding: '8px 2px' }} />);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(viewMonth).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    const hijriStr = `${dd}/${mm}/${viewYear}`;
    const isSelected = hijriStr === selectedHijri;
    const isToday = hijriStr === todayStr;
    const outOfRange = viewYear < minYear || viewYear > maxYear;

    cells.push(
      <div
        key={`d-${d}`}
        onClick={e => handleDayClick(e, d, outOfRange)}
        style={{
          textAlign: 'center', padding: '8px 2px', fontSize: '14px',
          borderRadius: '6px', cursor: outOfRange ? 'not-allowed' : 'pointer',
          color: outOfRange ? '#ccc' : isSelected ? '#fff' : isToday ? '#00897b' : '#333',
          background: isSelected ? '#00897b' : 'transparent',
          border: isToday && !isSelected ? '1.5px solid #00897b' : 'none',
          fontWeight: isSelected ? 700 : isToday ? 600 : 400,
          boxSizing: 'border-box', pointerEvents: 'auto'
        }}
      >
        {d}
      </div>
    );
  }

  // Shared styles
  const drumWrapperStyle = { position: 'relative', height: '200px', overflow: 'hidden' };
  const drumListStyle = {
    height: '100%', overflowY: 'scroll', scrollSnapType: 'y mandatory',
    WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', msOverflowStyle: 'none'
  };
  const drumItemStyle = (isSel) => ({
    height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '14px', fontWeight: isSel ? 700 : 500, color: isSel ? '#fff' : '#aaa',
    cursor: 'pointer', scrollSnapAlign: 'start', padding: '0 8px',
    textAlign: 'center', borderRadius: '6px',
    background: isSel ? '#00897b' : 'transparent',
    boxSizing: 'border-box', pointerEvents: 'auto'
  });
  const drumScrollerStyle = (width, right) => ({
    position: 'absolute', top: '44px', right: `${right}px`, width: `${width}px`,
    zIndex: 10000, background: '#fff', borderRadius: '12px', border: '1px solid #ddd',
    boxShadow: '0 8px 24px rgba(0,0,0,0.15)', overflow: 'hidden',
    direction: 'ltr', pointerEvents: 'auto'
  });
  const navBtnStyle = (active) => ({
    background: 'none', border: '1px solid #ddd', borderRadius: '6px',
    width: '32px', height: '32px', cursor: active ? 'pointer' : 'not-allowed',
    fontSize: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center',
    color: '#555', flexShrink: 0, opacity: active ? 1 : 0.3, pointerEvents: 'auto'
  });

  const popup = (
    <div
      style={{
        position: 'fixed', top: `${position?.top || 0}px`, left: `${position?.left || 0}px`,
        zIndex: 9999999, background: '#fff', border: '1px solid #ddd', borderRadius: '12px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.15)', padding: '16px', width: '320px',
        userSelect: 'none', direction: isArabic ? 'rtl' : 'ltr',
        fontFamily: 'sans-serif', boxSizing: 'border-box', pointerEvents: 'auto'
      }}
      onClick={e => e.stopPropagation()}
    >
      {/* ── Year Drum Scroller ── */}
      {showYearScroller && (
        <div style={drumScrollerStyle(100, 40)}>
          <div style={drumWrapperStyle}>
            <div ref={yearDrumRef} style={drumListStyle} onScroll={handleYearDrumScroll}>
              {yearOptions.map(y => (
                <div key={y} style={drumItemStyle(y === tempYear)}
                  onClick={e => {
                    e.stopPropagation();
                    const idx = yearOptions.indexOf(y);
                    yearDrumRef.current.scrollTo({ top: idx * itemHeight, behavior: 'smooth' });
                    setTempYear(y);
                    setTimeout(() => { setViewYear(y); setShowYearScroller(false); }, 150);
                  }}
                >{y}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Month Drum Scroller ── */}
      {showMonthScroller && (
        <div style={drumScrollerStyle(135, 132)}>
          <div style={drumWrapperStyle}>
            <div ref={monthDrumRef} style={drumListStyle} onScroll={handleMonthDrumScroll}>
              {HIJRI_MONTHS.map((name, idx) => (
                <div key={name} style={drumItemStyle(idx + 1 === tempMonth)}
                  onClick={e => {
                    e.stopPropagation();
                    monthDrumRef.current.scrollTo({ top: idx * itemHeight, behavior: 'smooth' });
                    setTempMonth(idx + 1);
                    setTimeout(() => { setViewMonth(idx + 1); setShowMonthScroller(false); }, 150);
                  }}
                >{name}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Header ── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: '14px', gap: '6px', direction: isArabic ? 'rtl' : 'ltr'
      }}>
        <button type='button' style={navBtnStyle(canGoNext)}
          onClick={e => { e.stopPropagation(); nextMonth(); }}
          disabled={!canGoNext}
        >&#8249;</button>

        <div style={{
          display: 'flex', gap: '6px', flex: 1, justifyContent: 'center',
          alignItems: 'center', direction: 'rtl', position: 'relative'
        }}>
          <button type='button'
            onClick={e => { e.stopPropagation(); setTempYear(viewYear); setShowMonthScroller(false); setShowYearScroller(true); }}
            style={{
              width: '75px', border: '1px solid #00897b', borderRadius: '6px',
              padding: '4px 6px', fontSize: '13px', fontWeight: 700, color: '#00897b',
              background: showYearScroller ? '#e0f2f1' : '#fff', cursor: 'pointer',
              textAlign: 'center', direction: 'ltr', flexShrink: 0, pointerEvents: 'auto'
            }}
          >{viewYear} ▾</button>

          <button type='button'
            onClick={e => { e.stopPropagation(); setTempMonth(viewMonth); setShowYearScroller(false); setShowMonthScroller(true); }}
            style={{
              flex: 1, border: '1px solid #00897b', borderRadius: '6px',
              padding: '4px 8px', fontSize: '13px', fontWeight: 700, color: '#00897b',
              background: showMonthScroller ? '#e0f2f1' : '#fff', cursor: 'pointer',
              textAlign: 'center', direction: 'rtl', pointerEvents: 'auto'
            }}
          >{HIJRI_MONTHS[viewMonth - 1]} ▾</button>
        </div>

        <button type='button' style={navBtnStyle(canGoPrev)}
          onClick={e => { e.stopPropagation(); prevMonth(); }}
          disabled={!canGoPrev}
        >&#8250;</button>
      </div>

      {/* ── Weekdays ── */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)',
        marginBottom: '6px', direction: isArabic ? 'rtl' : 'ltr'
      }}>
        {WEEKDAYS.map(d => (
          <div key={d} style={{
            textAlign: 'center', fontSize: '11px', fontWeight: 600, color: '#888', padding: '4px 0'
          }}>{d}</div>
        ))}
      </div>

      {/* ── Days ── */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)',
        gap: '2px', direction: isArabic ? 'rtl' : 'ltr'
      }}>
        {cells}
      </div>
    </div>
  );

  if (!portalEl) return null;
  return createPortal(popup, portalEl);
};

// ─── Main Component ───────────────────────────────────────────────────────────
const GymHijriLibraryHijriCalendar = props => {
  const {
    getPConnect, value, validatemessage, label, hideLabel, helperText,
    nextYearRange, previousYearRange, testId, showAsFormattedText,
    additionalProps, displayMode, variant, saveHijriDate, hasSuggestions
  } = props;

  let { formatter } = props;
  const pConn = getPConnect();
  const actions = pConn.getActionsApi();
  const propName = pConn?.getStateProps()?.value;

  let { readOnly, required, disabled } = props;
  [readOnly, required, disabled] = [readOnly, required, disabled].map(
    prop => prop === true || (typeof prop === 'string' && prop === 'true')
  );

  const [hijriInput, setHijriInput] = useState(() => {
    if (!value) return '';
    if (saveHijriDate && isValidHijriString(value)) return value;
    return isoToHijriString(value);
  });
  const [status, setStatus] = useState(hasSuggestions ? 'pending' : '');
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarPosition, setCalendarPosition] = useState({ top: 0, left: 0 });

  const containerRef = useRef(null);
  const inputRowRef = useRef(null);
  const isUserSelecting = useRef(false);

  function calculatePosition() {
    if (inputRowRef.current) {
      const rect = inputRowRef.current.getBoundingClientRect();
      setCalendarPosition({ top: rect.bottom + 6, left: rect.left });
    }
  }

  useEffect(() => {
    function handleScroll() { if (showCalendar) calculatePosition(); }
    window.addEventListener('scroll', handleScroll, true);
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, [showCalendar]);

  useEffect(() => {
    function handleOutsideClick(e) {
      const portalEl = document.querySelector('[id^="hijri-cal-portal"]');
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target) &&
        !(portalEl && portalEl.contains(e.target))
      ) {
        setShowCalendar(false);
      }
    }
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (isUserSelecting.current) { isUserSelecting.current = false; return; }
    if (value) {
      const converted = saveHijriDate
        ? (isValidHijriString(value) ? value : isoToHijriString(value))
        : isoToHijriString(value);
      if (converted && converted !== hijriInput) setHijriInput(converted);
    } else {
      setHijriInput('');
    }
  }, [value]);

  useEffect(() => {
    if (validatemessage !== '') setStatus('error');
    if (hasSuggestions) {
      setStatus('pending');
    } else if (!hasSuggestions && status !== 'success') {
      setStatus(validatemessage !== '' ? 'error' : undefined);
    }
  }, [validatemessage, hasSuggestions]);

  const todayH = getTodayHijri();
  const currentHijriYear = todayH.year;
  const maxHijriYear = currentHijriYear + parseInt(nextYearRange || '50', 10);
  const minHijriYear = currentHijriYear - parseInt(previousYearRange || '50', 10);

  const onResolveSuggestionHandler = accepted => {
    suggestionsHandler(accepted, pConn, setStatus);
  };

  function fireEvents(isoDate, errorState, valueToSave) {
    try {
      const saveValue = valueToSave !== undefined ? valueToSave : isoDate;
      if (saveHijriDate && saveValue && saveValue !== isoDate) {
        datetimeFireChangeBlurEvents(errorState, value, isoDate, actions, propName, pConn);
        if (!errorState && saveValue) {
          try {
            pConn.getActionsApi().updateFieldValue(propName, saveValue);
          } catch (err) {
            try { pConn.setValue(propName, saveValue); } catch (e2) { /* safe */ }
          }
        }
      } else {
        datetimeFireChangeBlurEvents(errorState, value, saveValue, actions, propName, pConn);
      }
      const isValueChanged = !(value === undefined && saveValue === '') && value !== saveValue;
      if (hasSuggestions && isValueChanged) pConn.ignoreSuggestion();
    } catch (e) {
      console.warn('fireEvents (safe in Storybook):', e.message);
    }
  }

  function handleCalendarSelect(isoDate, hijriStr) {
    isUserSelecting.current = true;
    setHijriInput(hijriStr);
    setShowCalendar(false);
    setStatus(undefined);
    try { pConn.clearErrorMessages({ property: propName }); } catch (e) { /* safe */ }
    const valueToSave = saveHijriDate ? hijriStr : isoDate;
    fireEvents(isoDate, false, valueToSave);
  }

  function handleChange(e) {
    let typed = e.target.value;
    const prev = hijriInput;
    const digits = typed.replace(/\D/g, '');

    if (typed.length > prev.length) {
      if (digits.length <= 2) typed = digits;
      else if (digits.length <= 4) typed = `${digits.slice(0, 2)}/${digits.slice(2)}`;
      else typed = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
    }

    setHijriInput(typed);
    if (digits.length >= 7) { calculatePosition(); setShowCalendar(true); }

    if (isValidHijriString(typed)) {
      isUserSelecting.current = true;
      const isoDate = hijriStringToIso(typed);
      setStatus(undefined);
      try { pConn.clearErrorMessages({ property: propName }); } catch (e) { /* safe */ }
      fireEvents(isoDate, false, saveHijriDate ? typed : isoDate);
    }
  }

  function handleBlur() {
    setTimeout(() => {
      setShowCalendar(false);
      let isoDate = '';
      let errorState = false;

      if (hijriInput === '') {
        isoDate = '';
      } else if (isValidHijriString(hijriInput)) {
        const [hd, hm, hy] = hijriInput.split('/').map(Number);
        if (hy > maxHijriYear || hy < minHijriYear) {
          errorState = true; setStatus('error');
        } else {
          isoDate = hijriToIso(hy, hm, hd);
        }
      } else {
        errorState = true; setStatus('error');
      }

      fireEvents(isoDate, errorState, saveHijriDate ? hijriInput : isoDate);
    }, 200);
  }

  // ─── Display Modes ──────────────────────────────────────────────────────────
  if (['LABELS_LEFT', 'STACKED_LARGE_VAL', 'DISPLAY_ONLY'].includes(displayMode)) {
    if (pConn && pConn.getConfigProps) {
      const runtimeFormatter = pConn.getConfigProps()?.formatter;
      if (formatter !== runtimeFormatter) formatter = runtimeFormatter;
    }
    if (formatter !== '' && formatExists(formatter)) datetimedisplayformatter(formatter);

    const hijriObj = gregorianToHijriObj(value);
    const monthName = hijriObj
      ? (isArabicLocale() ? HIJRI_MONTHS_AR[hijriObj.month - 1] : HIJRI_MONTHS_EN[hijriObj.month - 1])
      : '';
    const displayComp = (
      <span data-testid={testId}>
        {hijriObj ? `${String(hijriObj.day).padStart(2, '0')} ${monthName} ${hijriObj.year}` : '—'}
      </span>
    );

    switch (displayMode) {
      case 'DISPLAY_ONLY':
        return <StyledGymHijriLibraryHijriCalendarWrapper>{displayComp}</StyledGymHijriLibraryHijriCalendarWrapper>;
      case 'LABELS_LEFT':
        return (
          <StyledGymHijriLibraryHijriCalendarWrapper>
            <FieldValueList
              variant={hideLabel ? 'stacked' : variant}
              data-testid={testId}
              fields={[{ id: '1', name: hideLabel ? '' : label, value: displayComp }]}
            />
          </StyledGymHijriLibraryHijriCalendarWrapper>
        );
      case 'STACKED_LARGE_VAL':
        return (
          <StyledGymHijriLibraryHijriCalendarWrapper>
            <FieldValueList
              variant='stacked'
              data-testid={testId}
              fields={[{ id: '2', name: hideLabel ? '' : label, value: <Text variant='h1' as='span'>{displayComp}</Text> }]}
            />
          </StyledGymHijriLibraryHijriCalendarWrapper>
        );
      default: break;
    }
  }

  // ─── Read Only ──────────────────────────────────────────────────────────────
  if (readOnly && showAsFormattedText) {
    const hijriDisplay = isoToHijriString(value);
    return (
      <StyledGymHijriLibraryHijriCalendarWrapper>
        <div data-testid={testId} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {!hideLabel && <span style={{ fontSize: '14px', fontWeight: '500', color: '#333' }}>{label}</span>}
          <span style={{ fontSize: '14px', color: '#333' }}>{hijriDisplay || '—'}</span>
        </div>
      </StyledGymHijriLibraryHijriCalendarWrapper>
    );
  }

  // ─── Editable Hijri Picker ──────────────────────────────────────────────────
  return (
    <StyledGymHijriLibraryHijriCalendarWrapper>
      <PickerContainer ref={containerRef} status={status} disabled={disabled} readOnly={readOnly}>
        {!hideLabel && (
          <label className='hijri-label' htmlFor={testId}>
            {label}
            {required && <span style={{ color: 'red', marginLeft: 2 }}>*</span>}
          </label>
        )}

        <div className='input-row' ref={inputRowRef}>
          <input
            id={testId} data-testid={testId} type='text'
            placeholder='DD/MM/YYYY' value={hijriInput}
            disabled={disabled} readOnly={readOnly} required={required}
            onChange={handleChange} onBlur={handleBlur} onFocus={actions?.onFocus}
            aria-label={label} aria-invalid={status === 'error'} aria-required={required}
            {...additionalProps}
          />
          {!disabled && !readOnly && (
            <button className='icon-btn' type='button' aria-label='Open Hijri calendar'
              onClick={e => { e.stopPropagation(); calculatePosition(); setShowCalendar(prev => !prev); }}
            >📅</button>
          )}
        </div>

        {showCalendar && (
          <HijriCalendarPopup
            selectedIso={value} typedHijri={hijriInput}
            onSelect={handleCalendarSelect}
            minYear={minHijriYear} maxYear={maxHijriYear}
            position={calendarPosition}
          />
        )}

        {(validatemessage || helperText) && (
          <span className='info-text'>{validatemessage || helperText}</span>
        )}
      </PickerContainer>
    </StyledGymHijriLibraryHijriCalendarWrapper>
  );
};

// ─── Default Props ────────────────────────────────────────────────────────────
GymHijriLibraryHijriCalendar.defaultProps = {
  value: undefined, validatemessage: '', helperText: '',
  hideLabel: false, saveHijriDate: true, disabled: false,
  readOnly: false, required: false, showWeekNumber: false,
  nextYearRange: '50', previousYearRange: '50', testId: null,
  showAsFormattedText: false, additionalProps: {}, displayMode: null,
  variant: 'inline', formatter: 'defaultDate', hasSuggestions: false
};

// ─── Prop Types ───────────────────────────────────────────────────────────────
GymHijriLibraryHijriCalendar.propTypes = {
  value: PropTypes.string,
  label: PropTypes.string.isRequired,
  hideLabel: PropTypes.bool,
  getPConnect: PropTypes.func.isRequired,
  validatemessage: PropTypes.string,
  helperText: PropTypes.string,
  disabled: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
  readOnly: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
  required: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
  showWeekNumber: PropTypes.bool,
  nextYearRange: PropTypes.string,
  previousYearRange: PropTypes.string,
  testId: PropTypes.string,
  showAsFormattedText: PropTypes.bool,
  additionalProps: PropTypes.objectOf(PropTypes.any),
  displayMode: PropTypes.string,
  variant: PropTypes.string,
  formatter: PropTypes.string,
  saveHijriDate: PropTypes.bool,
  hasSuggestions: PropTypes.bool
};

export default GymHijriLibraryHijriCalendar;